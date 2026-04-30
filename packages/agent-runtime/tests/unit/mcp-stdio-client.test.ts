import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { McpClientPool, McpStdioClient } from '../../src/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const conductorRoot = resolve(here, '../../../..')
const mockMcpBin = resolve(conductorRoot, 'packages/testing/dist/mock-mcp/bin.js')
const exampleFixture = resolve(conductorRoot, 'packages/testing/fixtures/example-mcp.json')

describe('McpStdioClient (against conductor-mock-mcp)', () => {
  let client: McpStdioClient

  beforeEach(() => {
    client = new McpStdioClient('node', [mockMcpBin, exampleFixture], {})
  })

  afterEach(async () => {
    await client.disconnect()
  })

  it('initializes and lists tools', async () => {
    await client.connect()
    const tools = await client.listTools()
    expect(tools.length).toBeGreaterThan(0)
    expect(tools.find((t) => t.name === 'echo')).toBeDefined()
  })

  it('calls a tool that matches a rule and returns the canned result', async () => {
    await client.connect()
    const result = (await client.callTool('echo', { message: 'ping' })) as {
      content: Array<{ text: string }>
    }
    expect(result.content[0]?.text).toBe('pong')
  })

  it('falls back to defaultResult when no rule matches', async () => {
    await client.connect()
    const result = (await client.callTool('echo', { message: 'something else' })) as {
      content: Array<{ text: string }>
    }
    const parsed = JSON.parse(result.content[0]?.text ?? '{}')
    expect(parsed.echoed).toBe('unrecognized input')
  })

  it('surfaces tool handler errors', async () => {
    await client.connect()
    await expect(client.callTool('fail', {})).rejects.toThrow(/intentional test failure/)
  })
})

describe('McpClientPool', () => {
  it('reuses connections for the same (command, args)', async () => {
    const pool = new McpClientPool()
    try {
      const a = await pool.ensureConnected('node', [mockMcpBin, exampleFixture], {})
      const b = await pool.ensureConnected('node', [mockMcpBin, exampleFixture], {})
      expect(a).toBe(b)
    } finally {
      await pool.closeAll()
    }
  })

  it('closeAll disconnects every client', async () => {
    const pool = new McpClientPool()
    await pool.ensureConnected('node', [mockMcpBin, exampleFixture], {})
    await pool.closeAll()
    expect(() => pool.get('node', [mockMcpBin, exampleFixture])).toThrow(/no MCP client/)
  })
})
