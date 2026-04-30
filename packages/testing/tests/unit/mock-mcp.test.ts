import { describe, expect, it } from 'vitest'
import { MockMcpServer } from '../../src/index.js'

function buildServer() {
  return new MockMcpServer({
    name: 'test',
    tools: [
      {
        name: 'add',
        description: 'Adds numbers',
        inputSchema: { type: 'object' },
        handler: (input) => {
          const { a, b } = input as { a: number; b: number }
          return { sum: a + b }
        },
      },
      {
        name: 'fail',
        description: 'Always throws',
        inputSchema: { type: 'object' },
        handler: () => {
          throw new Error('boom')
        },
      },
    ],
  })
}

describe('MockMcpServer', () => {
  it('responds to initialize', async () => {
    const server = buildServer()
    const resp = await server.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' })
    expect(resp?.result).toMatchObject({
      serverInfo: { name: 'test' },
    })
  })

  it('returns null for notifications/initialized', async () => {
    const server = buildServer()
    const resp = await server.handleMessage({
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    })
    expect(resp).toBeNull()
  })

  it('lists registered tools', async () => {
    const server = buildServer()
    const resp = await server.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    const result = resp?.result as { tools: Array<{ name: string }> }
    expect(result.tools.map((t) => t.name)).toEqual(['add', 'fail'])
  })

  it('invokes a tool and records the call', async () => {
    const server = buildServer()
    const resp = await server.handleMessage({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'add', arguments: { a: 2, b: 3 } },
    })
    const result = resp?.result as { content: Array<{ text: string }> }
    expect(JSON.parse(result.content[0]!.text)).toEqual({ sum: 5 })
    expect(server.recordedCalls).toHaveLength(1)
    expect(server.recordedCalls[0]?.name).toBe('add')
  })

  it('surfaces tool handler errors as JSON-RPC -32000', async () => {
    const server = buildServer()
    const resp = await server.handleMessage({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'fail', arguments: {} },
    })
    expect(resp?.error?.code).toBe(-32000)
    expect(resp?.error?.message).toBe('boom')
  })

  it('returns -32601 for unknown tools', async () => {
    const server = buildServer()
    const resp = await server.handleMessage({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'ghost', arguments: {} },
    })
    expect(resp?.error?.code).toBe(-32601)
  })

  it('returns -32601 for unknown methods', async () => {
    const server = buildServer()
    const resp = await server.handleMessage({ jsonrpc: '2.0', id: 6, method: 'bogus' })
    expect(resp?.error?.code).toBe(-32601)
  })
})
