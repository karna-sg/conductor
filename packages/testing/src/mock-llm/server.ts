import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'

export interface LlmSseEvent {
  event: string
  data: Record<string, unknown>
}

export interface MockLlmFixture {
  /** Ordered list of SSE events streamed back on every request. */
  events: readonly LlmSseEvent[]
}

export interface MockLlmConfig {
  fixture: MockLlmFixture
  /** Listen port; default 0 (random). */
  port?: number
  /** Delay between streamed events, in ms; default 0. */
  eventDelayMs?: number
}

export interface RecordedRequest {
  body: unknown
  timestamp: number
}

/**
 * Anthropic-compatible subset. Streams a fixed fixture transcript back on
 * every POST /v1/messages, regardless of request shape. Enough to exercise
 * agent-runtime's streaming + tool-call parsing in tests.
 */
export class MockLlmServer {
  private server: Server | null = null
  private port = 0
  private readonly requests: RecordedRequest[] = []

  constructor(private readonly config: MockLlmConfig) {}

  get listeningPort(): number {
    return this.port
  }

  get recordedRequests(): readonly RecordedRequest[] {
    return this.requests
  }

  get recordedRequestCount(): number {
    return this.requests.length
  }

  async start(): Promise<number> {
    this.server = createServer((req, res) => {
      void this.handle(req, res)
    })
    await new Promise<void>((resolve, reject) => {
      const server = this.server
      if (!server) {
        reject(new Error('server not initialized'))
        return
      }
      server.once('error', reject)
      server.listen(this.config.port ?? 0, () => {
        const addr = server.address()
        if (typeof addr === 'object' && addr) {
          this.port = addr.port
        }
        resolve()
      })
    })
    return this.port
  }

  async stop(): Promise<void> {
    const server = this.server
    if (!server) return
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    )
    this.server = null
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== 'POST' || req.url !== '/v1/messages') {
      res.statusCode = 404
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'not found' }))
      return
    }

    const body = await readBody(req)
    this.requests.push({ body, timestamp: Date.now() })

    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.statusCode = 200

    for (const evt of this.config.fixture.events) {
      res.write(`event: ${evt.event}\ndata: ${JSON.stringify(evt.data)}\n\n`)
      if (this.config.eventDelayMs) {
        await sleep(this.config.eventDelayMs)
      }
    }
    res.end()
  }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(chunk as Buffer)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? JSON.parse(raw) : {}
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
