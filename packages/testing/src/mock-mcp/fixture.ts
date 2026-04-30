import { readFile } from 'node:fs/promises'
import type { MockMcpConfig } from './server.js'

export interface FixtureRule {
  /**
   * Partial object to match against tool input. A rule matches when every
   * listed key's JSON-stringified value equals the corresponding input value.
   * An empty or omitted match matches every input.
   */
  match?: Record<string, unknown>
  /** Value returned to the caller when this rule wins. */
  result?: unknown
  /** If present, the tool throws an error with this message instead. */
  errorMessage?: string
}

export interface FixtureTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  rules: readonly FixtureRule[]
  /** Fallback response when no rule matches. If omitted, the tool throws. */
  defaultResult?: unknown
}

export interface Fixture {
  name: string
  version?: string
  tools: readonly FixtureTool[]
}

export async function loadMcpFixture(path: string): Promise<MockMcpConfig> {
  const raw = await readFile(path, 'utf8')
  const fixture = JSON.parse(raw) as Fixture
  return {
    name: fixture.name,
    ...(fixture.version !== undefined ? { version: fixture.version } : {}),
    tools: fixture.tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      handler: (input) => resolveInput(t, input),
    })),
  }
}

function resolveInput(tool: FixtureTool, input: unknown): unknown {
  const inputObj = (input ?? {}) as Record<string, unknown>
  for (const rule of tool.rules) {
    if (ruleMatches(rule, inputObj)) {
      if (rule.errorMessage) {
        throw new Error(rule.errorMessage)
      }
      return rule.result
    }
  }
  if (tool.defaultResult !== undefined) {
    return tool.defaultResult
  }
  throw new Error(`no fixture rule matched input for tool "${tool.name}"`)
}

function ruleMatches(rule: FixtureRule, input: Record<string, unknown>): boolean {
  if (!rule.match) return true
  for (const [key, expected] of Object.entries(rule.match)) {
    if (JSON.stringify(input[key]) !== JSON.stringify(expected)) {
      return false
    }
  }
  return true
}
