import type { EventEnvelope } from '@conductor/event-bus'

/** Source-agnostic shape of a triggering event after normalization. */
export interface NormalizedEvent {
  /** Source identifier (`pagerduty`, `github`, …). */
  source: string
  /** Source-specific event type (`incident.triggered`, `opened`, …). */
  eventType?: string
  /** Raw payload pass-through. */
  payload: Record<string, unknown>
  /** ISO-8601 UTC time the event was received by ingest. */
  receivedAt: string
}

/** Wire wrapper used on the event bus. */
export type NormalizedEventEnvelope = EventEnvelope<NormalizedEvent>

export interface TriggerRule {
  /** Must equal `NormalizedEvent.source`. */
  source: string
  /** Optional JS expression evaluated with `{ event, payload }`. Truthy to match. */
  filter?: string
  /** Path (relative to the config file or cwd) to a workflow YAML. */
  workflow: string
  /** Static inputs passed into the workflow run. */
  inputs?: Record<string, unknown>
}

export interface TriggerConfig {
  triggers: readonly TriggerRule[]
}

export interface MatchedTrigger {
  workflow: string
  inputs?: Record<string, unknown>
}
