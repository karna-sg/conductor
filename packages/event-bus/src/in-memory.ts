import type {
  ConsumerOptions,
  EventBus,
  EventEnvelope,
  EventHandler,
  Subscription,
} from './types.js'

interface SubscriberEntry {
  pattern: string
  handler: EventHandler<unknown>
}

/**
 * In-process implementation of {@link EventBus}. Useful in unit tests and for
 * single-process bootstrapping during local-dev.
 *
 * Supports the same `>` wildcard semantics as NATS: a subscription on
 * `conductor.acme.events.>` receives messages published to
 * `conductor.acme.events.pagerduty`, `conductor.acme.events.github`, etc.
 */
export class InMemoryEventBus implements EventBus {
  private readonly subscribers: SubscriberEntry[] = []
  private readonly published: EventEnvelope<unknown>[] = []

  /** All envelopes the bus has seen, in publish order. Test-only inspection helper. */
  get history(): readonly EventEnvelope<unknown>[] {
    return this.published
  }

  async publish<T>(subject: string, envelope: EventEnvelope<T>): Promise<void> {
    this.published.push(envelope as EventEnvelope<unknown>)
    const matches = this.subscribers.filter((s) => subjectMatches(s.pattern, subject))
    await Promise.all(matches.map((s) => Promise.resolve(s.handler(envelope as EventEnvelope<unknown>))))
  }

  async subscribe<T>(
    subject: string,
    handler: EventHandler<T>,
    _options: ConsumerOptions = {},
  ): Promise<Subscription> {
    const entry: SubscriberEntry = {
      pattern: subject,
      handler: handler as EventHandler<unknown>,
    }
    this.subscribers.push(entry)
    return {
      unsubscribe: async () => {
        const idx = this.subscribers.indexOf(entry)
        if (idx >= 0) this.subscribers.splice(idx, 1)
      },
    }
  }

  async close(): Promise<void> {
    this.subscribers.length = 0
  }
}

/**
 * NATS-style subject matcher.
 *  - `*`  matches exactly one token.
 *  - `>`  matches one-or-more trailing tokens.
 *  - Otherwise, tokens must match exactly.
 */
export function subjectMatches(pattern: string, subject: string): boolean {
  const p = pattern.split('.')
  const s = subject.split('.')
  for (let i = 0; i < p.length; i++) {
    const tok = p[i]
    if (tok === '>') return s.length >= i + 1
    if (i >= s.length) return false
    if (tok !== '*' && tok !== s[i]) return false
  }
  return p.length === s.length
}
