import { describe, expect, it } from 'vitest'
import { matchWorkflowsForEvent, type NormalizedEvent, type TriggerRule } from '../../src/index.js'

function event(overrides: Partial<NormalizedEvent> = {}): NormalizedEvent {
  return {
    source: 'pagerduty',
    payload: {},
    receivedAt: '2025-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('matchWorkflowsForEvent', () => {
  const rules: TriggerRule[] = [
    { source: 'pagerduty', workflow: './wf/any-pd.yaml' },
    { source: 'github', workflow: './wf/github.yaml' },
    {
      source: 'pagerduty',
      filter: 'event.payload.severity === "SEV1"',
      workflow: './wf/sev1.yaml',
      inputs: { runbook: 'sev1.md' },
    },
  ]

  it('matches on source alone', () => {
    const result = matchWorkflowsForEvent(event(), rules)
    expect(result.map((r) => r.workflow)).toContain('./wf/any-pd.yaml')
  })

  it('applies filter and matches when truthy', () => {
    const result = matchWorkflowsForEvent(event({ payload: { severity: 'SEV1' } }), rules)
    const sev1 = result.find((r) => r.workflow === './wf/sev1.yaml')
    expect(sev1).toBeDefined()
    expect(sev1?.inputs).toEqual({ runbook: 'sev1.md' })
  })

  it('skips filter-matched rule when filter is false', () => {
    const result = matchWorkflowsForEvent(event({ payload: { severity: 'SEV3' } }), rules)
    expect(result.map((r) => r.workflow)).not.toContain('./wf/sev1.yaml')
  })

  it('returns empty for unknown source', () => {
    const result = matchWorkflowsForEvent(event({ source: 'unknown' }), rules)
    expect(result).toEqual([])
  })

  it('treats filter-evaluation error as non-match', () => {
    const broken: TriggerRule[] = [
      { source: 'pagerduty', filter: 'event.nope.also.missing', workflow: './wf/x.yaml' },
    ]
    expect(matchWorkflowsForEvent(event(), broken)).toEqual([])
  })
})
