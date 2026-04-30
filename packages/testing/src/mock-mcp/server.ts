import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'

const PROTOCOL_VERSION = '2024-11-05'

export interface MockTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  handler: (input: unknown) => unknown | Promise<unknown>
}

export interface MockMcpConfig {
  name: string
  version?: string
  tools: readonly MockTool[]
}

export interface McpRequest {
  jsonrpc: '2.0'
  id?: number | string
  method: string
  params?: Record<string, unknown>
}

export interface McpResponse {
  jsonrpc: '2.0'
  id: number | string
  result?: unknown
  error?: { code: number; message: string; data?: unknown }
}

export interface RecordedCall {
  name: string
  input: unknown
  output: unknown
  timestamp: number
}

/**
 * An in-process MCP server. Backs both unit tests (via {@link handleMessage})
 * and real MCP clients that spawn a stdio subprocess (via {@link runStdio}).
 */
export class MockMcpServer {
  private readonly calls: RecordedCall[] = []

  constructor(private readonly config: MockMcpConfig) {}

  get recordedCalls(): readonly RecordedCall[] {
    return this.calls
  }

  async handleMessage(message: McpRequest): Promise<McpResponse | null> {
    if (message.jsonrpc !== '2.0') {
      return this.err(message.id ?? 0, -32600, 'Invalid Request')
    }

    switch (message.method) {
      case 'initialize':
        return this.ok(message.id ?? 0, {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: {
            name: this.config.name,
            version: this.config.version ?? '0.0.1',
          },
        })

      case 'notifications/initialized':
        return null

      case 'tools/list':
        return this.ok(message.id ?? 0, {
          tools: this.config.tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        })

      case 'tools/call': {
        const params = (message.params ?? {}) as { name?: string; arguments?: unknown }
        const tool = this.config.tools.find((t) => t.name === params.name)
        if (!tool) {
          return this.err(message.id ?? 0, -32601, `Tool not found: ${String(params.name)}`)
        }
        try {
          const output = await tool.handler(params.arguments ?? {})
          this.calls.push({
            name: tool.name,
            input: params.arguments,
            output,
            timestamp: Date.now(),
          })
          return this.ok(message.id ?? 0, {
            content: [
              {
                type: 'text',
                text: typeof output === 'string' ? output : JSON.stringify(output),
              },
            ],
            isError: false,
          })
        } catch (err) {
          const message_ = err instanceof Error ? err.message : String(err)
          return this.err((message.id ?? 0) as number | string, -32000, message_)
        }
      }

      default:
        return this.err(message.id ?? 0, -32601, `Method not found: ${message.method}`)
    }
  }

  /**
   * Drive the server over newline-delimited JSON on stdio.
   * Yields control only when the input stream ends.
   */
  async runStdio(
    input: Readable = process.stdin,
    output: Writable = process.stdout,
  ): Promise<void> {
    const rl = createInterface({ input, crlfDelay: Infinity })
    for await (const line of rl) {
      if (!line.trim()) continue
      let msg: McpRequest
      try {
        msg = JSON.parse(line) as McpRequest
      } catch {
        const resp = this.err(0, -32700, 'Parse error')
        output.write(JSON.stringify(resp) + '\n')
        continue
      }
      const resp = await this.handleMessage(msg)
      if (resp) {
        output.write(JSON.stringify(resp) + '\n')
      }
    }
  }

  private ok(id: number | string, result: unknown): McpResponse {
    return { jsonrpc: '2.0', id, result }
  }

  private err(id: number | string, code: number, message: string): McpResponse {
    return { jsonrpc: '2.0', id, error: { code, message } }
  }
}
