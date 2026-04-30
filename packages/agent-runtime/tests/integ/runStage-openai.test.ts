import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { runStage, type StageEvent, type StageOptions, type ToolDescriptor } from '../../src/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const conductorRoot = resolve(here, '../../../..')
const mockMcpBin = resolve(conductorRoot, 'packages/testing/dist/mock-mcp/bin.js')
const exampleFixture = resolve(conductorRoot, 'packages/testing/fixtures/example-mcp.json')

const hasKey = !!process.env['OPENAI_API_KEY']

const echoTool: ToolDescriptor = {
  name: 'echo',
  description: 'Echo a canned reply for the given message ("ping" → "pong"; "hello" → "world").',
  inputSchema: {
    type: 'object',
    properties: { message: { type: 'string' } },
    required: ['message'],
  },
  transport: {
    kind: 'mcp-stdio',
    command: 'node',
    args: [mockMcpBin, exampleFixture],
  },
}

function baseOptions(over: Partial<StageOptions> = {}): StageOptions {
  return {
    runId: 'integ-run',
    stageId: 'integ-stage',
    profile: {
      id: 'tester',
      systemPrompt:
        'You are a test agent. When asked to echo a word, call the `echo` tool with `{message: <the word>}`. After receiving the tool result, reply with just the canned echo content. Do not add commentary.',
      defaultModel: 'haiku',
    },
    tools: [echoTool],
    memory: {
      read: async () => [],
      write: async () => {
        /* noop */
      },
    },
    cwd: process.cwd(),
    workflowInputs: { message: 'ping' },
    ...over,
  }
}

describe.skipIf(!hasKey)('runStage (real OpenAI + mock MCP)', () => {
  it('completes a single tool round-trip', async () => {
    const events: StageEvent[] = []
    const gen = runStage(baseOptions())
    let next = await gen.next()
    while (!next.done) {
      events.push(next.value)
      next = await gen.next()
    }
    const result = next.value

    expect(result.status).toBe('succeeded')
    expect(result.usage?.inputTokens ?? 0).toBeGreaterThan(0)
    expect(result.usage?.outputTokens ?? 0).toBeGreaterThan(0)

    const toolUses = events.filter((e) => e.kind === 'tool_use')
    const toolResults = events.filter((e) => e.kind === 'tool_result')
    expect(toolUses.length).toBeGreaterThan(0)
    expect(toolResults.length).toBeGreaterThan(0)
    // The model received the canned 'pong' result and should reflect it back.
    expect((result.text ?? '').toLowerCase()).toContain('pong')
  })

  it('returns succeeded with no tool calls when none are needed', async () => {
    const events: StageEvent[] = []
    const gen = runStage(
      baseOptions({
        profile: {
          id: 'no-tool',
          systemPrompt: 'Reply with the single word OK.',
          defaultModel: 'haiku',
        },
        tools: [],
      }),
    )
    let next = await gen.next()
    while (!next.done) {
      events.push(next.value)
      next = await gen.next()
    }
    const result = next.value
    expect(result.status).toBe('succeeded')
    expect(events.filter((e) => e.kind === 'tool_use')).toHaveLength(0)
    expect((result.text ?? '').toUpperCase()).toContain('OK')
  })
})

describe.skipIf(hasKey)('runStage integ (skipped — no OPENAI_API_KEY)', () => {
  it.skip('skipped because OPENAI_API_KEY is not set', () => {})
})
