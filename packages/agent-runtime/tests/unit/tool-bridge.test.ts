import { describe, expect, it } from 'vitest'
import { ToolBridge, toOpenAiName, type ToolDescriptor } from '../../src/index.js'

function tool(name: string, schema: Record<string, unknown> = { type: 'object' }): ToolDescriptor {
  return {
    name,
    description: `desc of ${name}`,
    inputSchema: schema,
    transport: { kind: 'mcp-stdio', command: 'mock', args: [] },
  }
}

describe('toOpenAiName', () => {
  it('replaces dots with underscores', () => {
    expect(toOpenAiName('datadog.query')).toBe('datadog_query')
  })

  it('replaces other punctuation', () => {
    expect(toOpenAiName('kubectl.rollout/restart')).toBe('kubectl_rollout_restart')
  })

  it('passes alphanumerics and underscores through', () => {
    expect(toOpenAiName('valid_name123')).toBe('valid_name123')
  })

  it('truncates to 64 chars', () => {
    const long = 'a'.repeat(100)
    expect(toOpenAiName(long).length).toBeLessThanOrEqual(64)
  })

  it('collapses runs of replacement characters', () => {
    expect(toOpenAiName('a..b...c')).toBe('a_b_c')
  })
})

describe('ToolBridge', () => {
  it('emits OpenAI tool definitions for every conductor tool', () => {
    const bridge = new ToolBridge([tool('datadog.query'), tool('sentry.search')])
    const out = bridge.toOpenAiTools()
    expect(out).toHaveLength(2)
    expect(out[0]?.function.name).toBe('datadog_query')
    expect(out[1]?.function.name).toBe('sentry_search')
  })

  it('resolves OpenAI name back to the descriptor', () => {
    const t = tool('datadog.query')
    const bridge = new ToolBridge([t])
    expect(bridge.resolve('datadog_query')?.name).toBe('datadog.query')
    expect(bridge.resolve('unknown')).toBeUndefined()
  })

  it('round-trips conductor names', () => {
    const bridge = new ToolBridge([tool('foo.bar.baz')])
    expect(bridge.openAiNameFor('foo.bar.baz')).toBe('foo_bar_baz')
  })

  it('throws on collisions after sanitization', () => {
    expect(() => new ToolBridge([tool('a.b'), tool('a/b')])).toThrow(/collision/)
  })

  it('wraps non-object inputSchemas to satisfy OpenAI', () => {
    const bridge = new ToolBridge([tool('x', {})])
    const out = bridge.toOpenAiTools()
    expect(out[0]?.function.parameters).toEqual({ type: 'object', properties: {} })
  })

  it('passes through valid object inputSchemas', () => {
    const schema = { type: 'object', properties: { msg: { type: 'string' } } }
    const bridge = new ToolBridge([tool('x', schema)])
    expect(bridge.toOpenAiTools()[0]?.function.parameters).toEqual(schema)
  })
})
