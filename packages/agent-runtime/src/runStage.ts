import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions'
import { OpenAiSession } from './llm/openai-session.js'
import { buildInitialUserMessage, buildSystemPrompt } from './llm/system-prompt.js'
import { ToolBridge } from './llm/tool-bridge.js'
import { McpClientPool } from './mcp/stdio-client.js'
import type { ModelChoice, StageEvent, StageOptions, StageResult, ToolDescriptor } from './types.js'

const DEFAULT_MAX_TOOL_ROUNDS = 30

/**
 * Run a single workflow stage to completion against the OpenAI chat-completions
 * streaming API, dispatching tool calls to MCP servers along the way.
 *
 * Yields one {@link StageEvent} per LLM delta, tool call, and tool result.
 * Returns a terminal {@link StageResult} when the model emits a non-tool-call
 * finish or the safety cap kicks in.
 */
export async function* runStage(
  options: StageOptions,
): AsyncGenerator<StageEvent, StageResult> {
  const apiKey = process.env['OPENAI_API_KEY']
  if (!apiKey) {
    throw new MissingApiKeyError(
      'OPENAI_API_KEY is not set. Add it to .env.local (and pass --env-file=.env.local to node) or export it.',
    )
  }

  const model = resolveModel(options.model ?? options.profile.defaultModel)
  const maxRounds = readEnvInt('CONDUCTOR_STAGE_MAX_TOOL_ROUNDS', DEFAULT_MAX_TOOL_ROUNDS)

  const memoryEntries = await options.memory.read([])

  const systemPrompt = buildSystemPrompt({
    profile: options.profile,
    ...(options.workflowInputs ? { workflowInputs: options.workflowInputs } : {}),
    ...(options.upstreamOutputs ? { upstreamOutputs: options.upstreamOutputs } : {}),
    memory: memoryEntries,
  })

  const initialUser = buildInitialUserMessage({
    ...(options.workflowInputs ? { workflowInputs: options.workflowInputs } : {}),
    ...(options.upstreamOutputs ? { upstreamOutputs: options.upstreamOutputs } : {}),
  })

  const bridge = new ToolBridge(options.tools)
  const pool = new McpClientPool()
  await prewarmMcp(options.tools, pool)

  const session = new OpenAiSession({
    apiKey,
    model,
    systemPrompt,
    tools: bridge.toOpenAiTools(),
  })

  const history: ChatCompletionMessageParam[] = [{ role: 'user', content: initialUser }]
  let totalUsage = { inputTokens: 0, outputTokens: 0 }
  let finalText = ''

  try {
    for (let round = 0; round < maxRounds; round++) {
      if (options.abortSignal?.aborted) {
        return {
          status: 'cancelled',
          ...(finalText ? { text: finalText } : {}),
          usage: totalUsage,
        }
      }

      const result = await session.streamOnce(history)
      for (const evt of result.events) yield evt
      totalUsage = sumUsage(totalUsage, result.usage)
      finalText = result.text || finalText

      if (result.toolCalls.length === 0) {
        return {
          status: 'succeeded',
          ...(result.text ? { text: result.text } : {}),
          usage: totalUsage,
        }
      }

      // Append the assistant message that requested tool calls.
      history.push({
        role: 'assistant',
        content: result.text || null,
        tool_calls: result.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function' as const,
          function: { name: tc.name, arguments: tc.rawArguments || '{}' },
        })),
      })

      for (const call of result.toolCalls) {
        const tool = bridge.resolve(call.name)
        const { output, isError } = await invokeTool(tool, call.input, pool)
        yield { kind: 'tool_result', toolUseId: call.id, output, isError }
        history.push({
          role: 'tool',
          tool_call_id: call.id,
          content: typeof output === 'string' ? output : JSON.stringify(output),
        })
      }
    }

    yield {
      kind: 'stage_error',
      error: { name: 'MaxToolRoundsExceeded', message: `exceeded ${maxRounds} tool rounds` },
    }
    return {
      status: 'failed',
      ...(finalText ? { text: finalText } : {}),
      usage: totalUsage,
    }
  } finally {
    await pool.closeAll()
  }
}

async function invokeTool(
  tool: ToolDescriptor | undefined,
  input: Record<string, unknown>,
  pool: McpClientPool,
): Promise<{ output: unknown; isError: boolean }> {
  if (!tool) {
    return { output: { error: 'tool not found' }, isError: true }
  }
  try {
    if (tool.transport.kind === 'mcp-stdio') {
      const client = pool.get(tool.transport.command, tool.transport.args ?? [])
      const result = await client.callTool(tool.name, input)
      return { output: result, isError: false }
    }
    return {
      output: { error: `unsupported transport: ${tool.transport.kind}` },
      isError: true,
    }
  } catch (err) {
    return { output: { error: (err as Error).message }, isError: true }
  }
}

async function prewarmMcp(
  tools: readonly ToolDescriptor[],
  pool: McpClientPool,
): Promise<void> {
  const seen = new Set<string>()
  for (const t of tools) {
    if (t.transport.kind !== 'mcp-stdio') continue
    const key = `${t.transport.command}\u0000${(t.transport.args ?? []).join('\u0000')}`
    if (seen.has(key)) continue
    seen.add(key)
    await pool.ensureConnected(
      t.transport.command,
      t.transport.args ?? [],
      t.transport.env ?? {},
    )
  }
}

function resolveModel(choice: ModelChoice | undefined): string {
  switch (choice) {
    case 'opus':
      return process.env['CONDUCTOR_MODEL_OPUS'] ?? 'gpt-4o'
    case 'sonnet':
      return process.env['CONDUCTOR_MODEL_SONNET'] ?? 'gpt-4o'
    case 'haiku':
      return process.env['CONDUCTOR_MODEL_HAIKU'] ?? 'gpt-4o-mini'
    default:
      return process.env['CONDUCTOR_MODEL_SONNET'] ?? 'gpt-4o'
  }
}

function readEnvInt(name: string, fallback: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const n = parseInt(raw, 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function sumUsage(
  a: { inputTokens: number; outputTokens: number },
  b: { inputTokens: number; outputTokens: number },
): { inputTokens: number; outputTokens: number } {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
  }
}

/** Thrown by `runStage` when `OPENAI_API_KEY` is missing. */
export class MissingApiKeyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MissingApiKeyError'
  }
}

/**
 * Backwards-compat: the stub used to throw `UnimplementedError`. Some
 * downstream tests still import this — keep the symbol exported.
 */
export class UnimplementedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnimplementedError'
  }
}
