import OpenAI from 'openai'
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions'
import type { OpenAiFunctionTool } from './tool-bridge.js'
import type { StageEvent } from '../types.js'

export interface OpenAiSessionOpts {
  apiKey: string
  model: string
  systemPrompt: string
  tools: readonly OpenAiFunctionTool[]
  /** Optional override for the OpenAI base URL (defaults to https://api.openai.com/v1). */
  baseURL?: string
}

export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
  rawArguments: string
}

export interface RoundResult {
  /** All events to yield for this round (assistant_text, tool_use). */
  events: StageEvent[]
  /** Concatenated text for the assistant message. */
  text: string
  /** Tool calls the model wants to make this round. */
  toolCalls: ToolCall[]
  /** Cumulative usage for this round. */
  usage: { inputTokens: number; outputTokens: number }
  /** Final stop reason from OpenAI (`stop`, `tool_calls`, `length`, …). */
  finishReason: string | null
}

/**
 * Wraps OpenAI's streaming chat-completions API for a single stage run.
 * One {@link OpenAiSession} encapsulates immutable session-level params
 * (apiKey, model, system prompt, tool definitions). Each `streamOnce` call
 * is a single LLM round (turn).
 */
export class OpenAiSession {
  private client: OpenAI

  constructor(private readonly opts: OpenAiSessionOpts) {
    if (!opts.apiKey) {
      throw new Error('OpenAiSession: apiKey is required (set OPENAI_API_KEY)')
    }
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      ...(opts.baseURL ? { baseURL: opts.baseURL } : {}),
    })
  }

  async streamOnce(history: readonly ChatCompletionMessageParam[]): Promise<RoundResult> {
    const messages: ChatCompletionMessageParam[] = [
      { role: 'system', content: this.opts.systemPrompt },
      ...history,
    ]

    const stream = await this.client.chat.completions.create({
      model: this.opts.model,
      messages,
      ...(this.opts.tools.length > 0
        ? { tools: this.opts.tools as unknown as OpenAI.Chat.ChatCompletionTool[], tool_choice: 'auto' as const }
        : {}),
      stream: true,
      stream_options: { include_usage: true },
    })

    const events: StageEvent[] = []
    let text = ''
    let finishReason: string | null = null
    let usage = { inputTokens: 0, outputTokens: 0 }
    const toolByIndex = new Map<number, { id: string; name: string; argsAccum: string }>()

    for await (const chunk of stream) {
      const choice = chunk.choices?.[0]
      if (chunk.usage) {
        usage = {
          inputTokens: chunk.usage.prompt_tokens ?? 0,
          outputTokens: chunk.usage.completion_tokens ?? 0,
        }
      }
      if (!choice) continue
      if (choice.finish_reason) finishReason = choice.finish_reason

      const delta = choice.delta
      if (!delta) continue

      if (typeof delta.content === 'string' && delta.content.length > 0) {
        text += delta.content
        events.push({ kind: 'assistant_text', text: delta.content })
      }

      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          const idx = tc.index ?? 0
          const cur =
            toolByIndex.get(idx) ?? { id: '', name: '', argsAccum: '' }
          if (tc.id) cur.id = tc.id
          if (tc.function?.name) cur.name = tc.function.name
          if (tc.function?.arguments) cur.argsAccum += tc.function.arguments
          toolByIndex.set(idx, cur)
        }
      }
    }

    const toolCalls: ToolCall[] = []
    for (const cur of toolByIndex.values()) {
      if (!cur.id || !cur.name) continue
      let input: Record<string, unknown> = {}
      try {
        input = cur.argsAccum ? (JSON.parse(cur.argsAccum) as Record<string, unknown>) : {}
      } catch {
        // Model returned malformed JSON — pass an empty input and let the
        // tool surface the error in its response.
      }
      toolCalls.push({ id: cur.id, name: cur.name, input, rawArguments: cur.argsAccum })
      events.push({ kind: 'tool_use', toolName: cur.name, input, toolUseId: cur.id })
    }

    return { events, text, toolCalls, usage, finishReason }
  }
}
