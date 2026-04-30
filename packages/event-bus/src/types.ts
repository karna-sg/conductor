/**
 * Wire format for every Conductor event regardless of bus implementation.
 * Generic over the payload type so consumers can typecheck their handlers.
 */
export interface EventEnvelope<T = unknown> {
  /** Globally unique event id assigned at publish time. */
  id: string
  /** Source identifier (`pagerduty`, `github`, `cron`, …). */
  source: string
  /** Source-specific event type (`incident.triggered`, `opened`, …). */
  eventType?: string
  /** ISO-8601 UTC publish time. */
  publishedAt: string
  /** Domain payload — opaque to the bus. */
  payload: T
}

export interface ConsumerOptions {
  /** Durable consumer name — survives consumer restarts. */
  durable?: string
  /**
   * Override the stream the subject will be attached to.
   * Default: derived from the subject prefix `conductor.<orgId>.events`.
   */
  stream?: string
  /** Maximum in-flight unacknowledged messages per consumer instance. */
  maxAckPending?: number
}

export interface Subscription {
  unsubscribe(): Promise<void>
}

export type EventHandler<T> = (envelope: EventEnvelope<T>) => Promise<void> | void

export interface EventBus {
  publish<T>(subject: string, envelope: EventEnvelope<T>): Promise<void>
  subscribe<T>(
    subject: string,
    handler: EventHandler<T>,
    options?: ConsumerOptions,
  ): Promise<Subscription>
  close(): Promise<void>
}
