import { randomUUID } from 'node:crypto'
import type { EventBus, EventEnvelope } from '@conductor/event-bus'
import { normalizeEvent, type NormalizedEvent } from '@conductor/triggers'
import Fastify, { type FastifyInstance } from 'fastify'
import { verifySignature } from './signatures.js'

export interface BuildServerOpts {
  bus: EventBus
  /** Org id for subject namespacing. Defaults to `default`. */
  orgId?: string
  /** Pino logger toggle. Defaults to false (callers can wire their own logger). */
  logger?: boolean
}

/**
 * Build a Fastify instance that:
 *   1. Accepts `POST /webhook/:source` with arbitrary JSON.
 *   2. Verifies an HMAC-SHA256 `X-Conductor-Signature` header iff
 *      `CONDUCTOR_WEBHOOK_SECRET_<SOURCE>` is set.
 *   3. Normalizes the payload via `@conductor/triggers`.
 *   4. Publishes an {@link EventEnvelope} on subject
 *      `conductor.<orgId>.events.<source>`.
 *
 * Phase-1 ingest started Temporal workflows directly. Phase-2 ingest only
 * publishes — `apps/trigger-router` is the consumer that matches and starts.
 */
export async function buildServer(opts: BuildServerOpts): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? false })
  const orgId = opts.orgId ?? 'default'

  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_req, body, done) => {
      try {
        done(null, { raw: body as string, parsed: body ? JSON.parse(body as string) : {} })
      } catch (err) {
        done(err as Error)
      }
    },
  )

  app.post('/webhook/:source', async (req, reply) => {
    const source = (req.params as { source: string }).source
    const body = req.body as { raw: string; parsed: unknown } | undefined
    const rawBody = body?.raw ?? ''
    const payload = body?.parsed ?? {}

    const secret = process.env[`CONDUCTOR_WEBHOOK_SECRET_${source.toUpperCase()}`]
    if (secret) {
      const sig = req.headers['x-conductor-signature']
      const header = typeof sig === 'string' ? sig : Array.isArray(sig) ? sig[0] : undefined
      if (!header || !verifySignature(rawBody, header, secret)) {
        reply.code(401)
        return { error: 'invalid signature' }
      }
    }

    let event: NormalizedEvent
    try {
      event = normalizeEvent(source, payload)
    } catch (err) {
      reply.code(400)
      return { error: `cannot normalize ${source} payload: ${(err as Error).message}` }
    }

    const envelope: EventEnvelope<NormalizedEvent> = {
      id: randomUUID(),
      source: event.source,
      ...(event.eventType ? { eventType: event.eventType } : {}),
      publishedAt: new Date().toISOString(),
      payload: event,
    }
    const subject = `conductor.${orgId}.events.${source}`

    try {
      await opts.bus.publish(subject, envelope)
    } catch (err) {
      app.log.error({ err: (err as Error).message, subject }, 'failed to publish event')
      reply.code(503)
      return { error: 'failed to publish event' }
    }

    app.log.info({ subject, eventId: envelope.id }, 'published event')
    return { accepted: true, eventId: envelope.id, subject }
  })

  app.get('/health', async () => ({ ok: true }))

  return app
}
