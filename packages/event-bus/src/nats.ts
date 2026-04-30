import {
  AckPolicy,
  connect,
  type ConnectionOptions,
  type JetStreamClient,
  type JetStreamManager,
  type NatsConnection,
} from 'nats'
import type {
  ConsumerOptions,
  EventBus,
  EventEnvelope,
  EventHandler,
  Subscription,
} from './types.js'

export interface NatsBusConfig extends ConnectionOptions {
  /** Default retention age for auto-created streams, in seconds. Default 7 days. */
  streamMaxAgeSeconds?: number
}

/**
 * NATS JetStream implementation of {@link EventBus}.
 *
 * Publishes go through JetStream so messages are durable. Subscriptions create
 * (or attach to) a durable consumer keyed by `options.durable`.
 *
 * Streams are auto-created on first publish/subscribe based on the subject:
 *   subject `conductor.acme.events.pagerduty` -> stream `conductor_acme_events`
 *   stream subjects: `conductor.acme.events.>`
 */
export class NatsEventBus implements EventBus {
  private conn: NatsConnection | null = null
  private js: JetStreamClient | null = null
  private jsm: JetStreamManager | null = null
  private readonly knownStreams = new Set<string>()
  private readonly subs: Subscription[] = []

  constructor(private readonly config: NatsBusConfig) {}

  private async ensureConnected(): Promise<{ js: JetStreamClient; jsm: JetStreamManager }> {
    if (this.js && this.jsm) return { js: this.js, jsm: this.jsm }
    this.conn = await connect(this.config)
    this.js = this.conn.jetstream()
    this.jsm = await this.conn.jetstreamManager()
    return { js: this.js, jsm: this.jsm }
  }

  async publish<T>(subject: string, envelope: EventEnvelope<T>): Promise<void> {
    const { js, jsm } = await this.ensureConnected()
    await this.ensureStream(jsm, subject)
    const data = new TextEncoder().encode(JSON.stringify(envelope))
    await js.publish(subject, data)
  }

  async subscribe<T>(
    subject: string,
    handler: EventHandler<T>,
    options: ConsumerOptions = {},
  ): Promise<Subscription> {
    const { js, jsm } = await this.ensureConnected()
    const streamName = options.stream ?? this.deriveStreamName(subject)
    await this.ensureStreamWithName(jsm, streamName, subject)

    const durable = options.durable ?? `conductor-${randomTag()}`
    const consumerInfo = await jsm.consumers.add(streamName, {
      durable_name: durable,
      ack_policy: AckPolicy.Explicit,
      filter_subject: subject,
      max_ack_pending: options.maxAckPending ?? 256,
    })

    const consumer = await js.consumers.get(streamName, consumerInfo.name)
    const messages = await consumer.consume()

    let cancelled = false
    const loop = (async () => {
      for await (const m of messages) {
        if (cancelled) break
        try {
          const text = new TextDecoder().decode(m.data)
          const env = JSON.parse(text) as EventEnvelope<T>
          await Promise.resolve(handler(env))
          m.ack()
        } catch (err) {
          // Don't ack on handler error — let JetStream redeliver per consumer policy.
          process.stderr.write(`[event-bus] handler error: ${(err as Error).message}\n`)
          m.nak()
        }
      }
    })()

    const sub: Subscription = {
      unsubscribe: async () => {
        cancelled = true
        try {
          messages.stop()
        } catch {
          /* idempotent */
        }
        await loop.catch(() => {
          /* swallow */
        })
      },
    }
    this.subs.push(sub)
    return sub
  }

  async close(): Promise<void> {
    await Promise.all(this.subs.map((s) => s.unsubscribe()))
    this.subs.length = 0
    if (this.conn) {
      await this.conn.drain()
      await this.conn.close()
      this.conn = null
      this.js = null
      this.jsm = null
    }
  }

  private async ensureStream(jsm: JetStreamManager, subject: string): Promise<void> {
    const name = this.deriveStreamName(subject)
    await this.ensureStreamWithName(jsm, name, subject)
  }

  private async ensureStreamWithName(
    jsm: JetStreamManager,
    name: string,
    subject: string,
  ): Promise<void> {
    if (this.knownStreams.has(name)) return
    try {
      await jsm.streams.info(name)
      this.knownStreams.add(name)
      return
    } catch {
      /* not yet */
    }
    const subjectPrefix = subject.split('.').slice(0, 3).join('.') + '.>'
    await jsm.streams.add({
      name,
      subjects: [subjectPrefix],
      max_age: (this.config.streamMaxAgeSeconds ?? 7 * 24 * 3600) * 1_000_000_000, // ns
    })
    this.knownStreams.add(name)
  }

  /** `conductor.acme.events.pagerduty` -> `conductor_acme_events`. */
  private deriveStreamName(subject: string): string {
    return subject.split('.').slice(0, 3).join('_')
  }
}

export async function createNatsEventBus(config: NatsBusConfig): Promise<NatsEventBus> {
  const bus = new NatsEventBus(config)
  return bus
}

function randomTag(): string {
  return Math.random().toString(36).slice(2, 10)
}
