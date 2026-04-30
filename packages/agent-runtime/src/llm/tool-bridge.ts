import type { ToolDescriptor } from '../types.js'

export interface OpenAiFunctionTool {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

/**
 * OpenAI function names must match `^[a-zA-Z0-9_-]+$`. Conductor tool names
 * use dotted namespacing (`datadog.query`). The bridge maps both ways.
 */
export class ToolBridge {
  private byOpenAiName = new Map<string, ToolDescriptor>()
  private byConductorName = new Map<string, string>()

  constructor(tools: readonly ToolDescriptor[]) {
    for (const t of tools) {
      const openaiName = toOpenAiName(t.name)
      if (this.byOpenAiName.has(openaiName)) {
        throw new Error(
          `tool name collision after sanitization: "${t.name}" → "${openaiName}" (already used by another tool)`,
        )
      }
      this.byOpenAiName.set(openaiName, t)
      this.byConductorName.set(t.name, openaiName)
    }
  }

  toOpenAiTools(): OpenAiFunctionTool[] {
    return [...this.byOpenAiName.entries()].map(([openaiName, t]) => ({
      type: 'function' as const,
      function: {
        name: openaiName,
        description: t.description,
        parameters: ensureParametersObject(t.inputSchema),
      },
    }))
  }

  /** Resolve OpenAI's returned function name back to the Conductor descriptor. */
  resolve(openaiName: string): ToolDescriptor | undefined {
    return this.byOpenAiName.get(openaiName)
  }

  /** OpenAI-side name for a Conductor tool name. Useful in tests/asserts. */
  openAiNameFor(conductorName: string): string | undefined {
    return this.byConductorName.get(conductorName)
  }
}

export function toOpenAiName(conductorName: string): string {
  // Replace dots and any non-permitted character with underscores; collapse runs.
  return conductorName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/_+/g, '_').slice(0, 64)
}

function ensureParametersObject(schema: Record<string, unknown>): Record<string, unknown> {
  // OpenAI's function tools expect a JSON-Schema object at minimum
  // `{type: 'object', properties: {...}}`. If the caller hands us a non-object
  // schema (e.g. just `{}`), wrap it.
  if (schema && typeof schema === 'object' && schema['type'] === 'object') {
    return schema
  }
  return { type: 'object', properties: {} }
}
