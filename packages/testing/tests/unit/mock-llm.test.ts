import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MockLlmServer } from '../../src/index.js'

describe('MockLlmServer', () => {
  let server: MockLlmServer
  let port = 0

  beforeEach(async () => {
    server = new MockLlmServer({
      fixture: {
        events: [
          { event: 'message_start', data: { type: 'message_start' } },
          { event: 'content_block_start', data: { index: 0 } },
          { event: 'content_block_delta', data: { delta: { text: 'hi' } } },
          { event: 'content_block_stop', data: { index: 0 } },
          { event: 'message_stop', data: {} },
        ],
      },
    })
    port = await server.start()
  })

  afterEach(async () => {
    await server.stop()
  })

  it('streams SSE events on POST /v1/messages', async () => {
    const resp = await fetch(`http://127.0.0.1:${port}/v1/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'claude-opus-4-7', messages: [] }),
    })
    expect(resp.status).toBe(200)
    expect(resp.headers.get('content-type')).toBe('text/event-stream')
    const text = await resp.text()
    expect(text).toContain('event: message_start')
    expect(text).toContain('event: content_block_delta')
    expect(text).toContain('event: message_stop')
  })

  it('records incoming requests', async () => {
    await fetch(`http://127.0.0.1:${port}/v1/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'claude-opus-4-7', messages: [{ role: 'user', content: 'hey' }] }),
    })
    expect(server.recordedRequestCount).toBe(1)
    const body = server.recordedRequests[0]?.body as { model: string }
    expect(body.model).toBe('claude-opus-4-7')
  })

  it('returns 404 on unknown routes', async () => {
    const resp = await fetch(`http://127.0.0.1:${port}/bogus`)
    expect(resp.status).toBe(404)
  })

  it('returns 404 on GET /v1/messages (POST-only)', async () => {
    const resp = await fetch(`http://127.0.0.1:${port}/v1/messages`)
    expect(resp.status).toBe(404)
  })
})
