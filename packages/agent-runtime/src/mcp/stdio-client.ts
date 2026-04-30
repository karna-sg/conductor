import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface, type Interface } from 'node:readline'

interface PendingRequest {
  resolve: (result: unknown) => void
  reject: (err: Error) => void
}

const PROTOCOL_VERSION = '2024-11-05'

/**
 * Minimal MCP stdio client. Speaks newline-delimited JSON-RPC 2.0 over the
 * subprocess's stdio. Sufficient for v1 — covers the full lifecycle (initialize
 * → tools/call → notifications/initialized → graceful disconnect) against any
 * standards-compliant MCP server, including the `mock-mcp` shipped in
 * `@conductor/testing`.
 */
export class McpStdioClient {
  private proc: ChildProcess | null = null
  private rl: Interface | null = null
  private pending = new Map<number, PendingRequest>()
  private nextId = 1
  private initialized = false

  constructor(
    private readonly command: string,
    private readonly args: readonly string[],
    private readonly env: Record<string, string>,
  ) {}

  async connect(): Promise<void> {
    if (this.initialized) return

    this.proc = spawn(this.command, [...this.args], {
      env: { ...process.env, ...this.env },
      stdio: ['pipe', 'pipe', 'inherit'],
    })

    if (!this.proc.stdout) throw new Error(`spawn ${this.command}: no stdout`)
    this.rl = createInterface({ input: this.proc.stdout, crlfDelay: Infinity })

    this.rl.on('line', (line) => {
      if (!line.trim()) return
      let msg: { id?: number; result?: unknown; error?: { message: string } }
      try {
        msg = JSON.parse(line)
      } catch {
        return
      }
      if (typeof msg.id !== 'number') return
      const p = this.pending.get(msg.id)
      if (!p) return
      this.pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error.message))
      else p.resolve(msg.result)
    })

    this.proc.on('exit', (code) => {
      const err = new Error(`mcp server exited (code=${code ?? 'null'})`)
      for (const p of this.pending.values()) p.reject(err)
      this.pending.clear()
      this.initialized = false
    })

    await this.request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'conductor-agent-runtime', version: '0.0.1' },
    })
    this.notify('notifications/initialized', {})
    this.initialized = true
  }

  async listTools(): Promise<readonly { name: string; description: string; inputSchema: Record<string, unknown> }[]> {
    if (!this.initialized) await this.connect()
    const result = (await this.request('tools/list', {})) as {
      tools?: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>
    }
    return result.tools ?? []
  }

  async callTool(name: string, args: unknown): Promise<unknown> {
    if (!this.initialized) await this.connect()
    return this.request('tools/call', { name, arguments: args ?? {} })
  }

  async disconnect(): Promise<void> {
    if (this.proc) {
      try {
        this.proc.kill('SIGTERM')
      } catch {
        /* ignore */
      }
      await new Promise<void>((resolve) => {
        if (!this.proc) return resolve()
        const t = setTimeout(() => resolve(), 1000)
        this.proc.once('exit', () => {
          clearTimeout(t)
          resolve()
        })
      })
      this.proc = null
    }
    this.rl?.close()
    this.rl = null
    this.pending.clear()
    this.initialized = false
  }

  private request(method: string, params: unknown): Promise<unknown> {
    const id = this.nextId++
    return new Promise<unknown>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      try {
        this.send({ jsonrpc: '2.0', id, method, params })
      } catch (err) {
        this.pending.delete(id)
        reject(err as Error)
      }
    })
  }

  private notify(method: string, params: unknown): void {
    this.send({ jsonrpc: '2.0', method, params })
  }

  private send(msg: unknown): void {
    if (!this.proc?.stdin) throw new Error('mcp client not connected')
    this.proc.stdin.write(JSON.stringify(msg) + '\n')
  }
}

/** Pooled MCP clients keyed by `(command, args)`. */
export class McpClientPool {
  private clients = new Map<string, McpStdioClient>()

  private key(command: string, args: readonly string[]): string {
    return `${command}\u0000${args.join('\u0000')}`
  }

  async ensureConnected(
    command: string,
    args: readonly string[],
    env: Record<string, string>,
  ): Promise<McpStdioClient> {
    const k = this.key(command, args)
    let c = this.clients.get(k)
    if (!c) {
      c = new McpStdioClient(command, args, env)
      await c.connect()
      this.clients.set(k, c)
    }
    return c
  }

  get(command: string, args: readonly string[]): McpStdioClient {
    const c = this.clients.get(this.key(command, args))
    if (!c) throw new Error(`no MCP client for ${command} ${args.join(' ')}`)
    return c
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.clients.values()].map((c) => c.disconnect()))
    this.clients.clear()
  }
}
