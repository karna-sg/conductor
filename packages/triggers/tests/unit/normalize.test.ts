import { describe, expect, it } from 'vitest'
import { normalizeEvent } from '../../src/index.js'

describe('normalizeEvent', () => {
  it('normalizes a PagerDuty payload via messages[]', () => {
    const evt = normalizeEvent('pagerduty', {
      messages: [{ event: 'incident.triggered', data: { id: 'I-1' } }],
    })
    expect(evt.source).toBe('pagerduty')
    expect(evt.eventType).toBe('incident.triggered')
  })

  it('tolerates a PagerDuty payload without messages[]', () => {
    const evt = normalizeEvent('pagerduty', { event: 'incident.resolved' })
    expect(evt.eventType).toBe('incident.resolved')
  })

  it('normalizes a GitHub action', () => {
    const evt = normalizeEvent('github', {
      action: 'opened',
      pull_request: { number: 42 },
    })
    expect(evt.source).toBe('github')
    expect(evt.eventType).toBe('opened')
  })

  it('normalizes a Jira webhookEvent', () => {
    const evt = normalizeEvent('jira', {
      webhookEvent: 'jira:issue_created',
      issue: { key: 'ABC-1' },
    })
    expect(evt.eventType).toBe('jira:issue_created')
  })

  it('falls back to generic normalizer for unknown sources', () => {
    const evt = normalizeEvent('custom-source', { foo: 'bar' })
    expect(evt.source).toBe('custom-source')
    expect(evt.eventType).toBeUndefined()
    expect(evt.payload).toEqual({ foo: 'bar' })
  })

  it('coerces non-object payloads to empty object', () => {
    const evt = normalizeEvent('generic', null)
    expect(evt.payload).toEqual({})
  })

  it('emits an ISO-8601 receivedAt', () => {
    const evt = normalizeEvent('generic', {})
    expect(new Date(evt.receivedAt).toISOString()).toBe(evt.receivedAt)
  })
})
