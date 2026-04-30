import type { NormalizedEvent } from './types.js'

/**
 * Convert a raw webhook payload into a {@link NormalizedEvent}.
 * Source-specific mappers extract a `source` and best-effort `eventType`;
 * the raw payload is always passed through verbatim.
 */
export function normalizeEvent(source: string, payload: unknown): NormalizedEvent {
  switch (source) {
    case 'pagerduty':
      return pagerduty(payload)
    case 'github':
      return github(payload)
    case 'jira':
      return jira(payload)
    default:
      return generic(source, payload)
  }
}

function base(
  source: string,
  eventType: string | undefined,
  payload: Record<string, unknown>,
): NormalizedEvent {
  const e: NormalizedEvent = {
    source,
    payload,
    receivedAt: new Date().toISOString(),
  }
  return eventType !== undefined ? { ...e, eventType } : e
}

function pagerduty(payload: unknown): NormalizedEvent {
  const obj = toObject(payload)
  const messages = Array.isArray(obj['messages'])
    ? (obj['messages'] as Record<string, unknown>[])
    : [obj]
  const first = messages[0] ?? {}
  const eventType = typeof first['event'] === 'string' ? (first['event'] as string) : undefined
  return base('pagerduty', eventType, obj)
}

function github(payload: unknown): NormalizedEvent {
  const obj = toObject(payload)
  const action = typeof obj['action'] === 'string' ? (obj['action'] as string) : undefined
  return base('github', action, obj)
}

function jira(payload: unknown): NormalizedEvent {
  const obj = toObject(payload)
  const eventType =
    typeof obj['webhookEvent'] === 'string' ? (obj['webhookEvent'] as string) : undefined
  return base('jira', eventType, obj)
}

function generic(source: string, payload: unknown): NormalizedEvent {
  return base(source, undefined, toObject(payload))
}

function toObject(payload: unknown): Record<string, unknown> {
  return payload && typeof payload === 'object'
    ? (payload as Record<string, unknown>)
    : {}
}
