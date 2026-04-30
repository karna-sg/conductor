import type { NormalizedEvent, NormalizedEventEnvelope, TriggerRule } from '@conductor/triggers'
import { describe, expect, it, vi } from 'vitest'
import { handleEvent } from '../../src/handler.js'

const validManifest = {
  apiVersion: 'conductor/v1',
  kind: 'Workflow',
  metadata: { name: 'test', version: '0.1.0' },
  triggers: [{ type: 'manual' }],
  stages: [{ id: 'a', agent: 'agent.x' }],
}

const invalidManifest = { apiVersion: 'wrong', kind: 'NotAWorkflow' }

function envelope(source: string, payload: Record<string, unknown> = {}): NormalizedEventEnvelope {
  const inner: NormalizedEvent = {
    source,
    payload,
    receivedAt: '2025-01-01T00:00:00Z',
  }
  return {
    id: `e-${Math.random().toString(36).slice(2, 8)}`,
    source,
    publishedAt: '2025-01-01T00:00:00Z',
    payload: inner,
  }
}

describe('handleEvent', () => {
  it('starts a run when a rule matches', async () => {
    const startRun = vi.fn().mockResolvedValue('run-1')
    const triggers: TriggerRule[] = [{ source: 'pagerduty', workflow: 'wf.yaml' }]

    const runs = await handleEvent(envelope('pagerduty'), {
      triggers,
      client: { startRun },
      loadWorkflow: async () => validManifest,
    })

    expect(runs).toHaveLength(1)
    expect(startRun).toHaveBeenCalledOnce()
    const call = startRun.mock.calls[0]?.[0]
    expect(call?.workflow.metadata.name).toBe('test')
    expect(call?.triggeredBy).toEqual({ type: 'event', source: 'pagerduty' })
  })

  it('passes inputs from the rule into startRun', async () => {
    const startRun = vi.fn().mockResolvedValue('run-1')
    const triggers: TriggerRule[] = [
      { source: 'pagerduty', workflow: 'wf.yaml', inputs: { service: 'payments' } },
    ]

    await handleEvent(envelope('pagerduty'), {
      triggers,
      client: { startRun },
      loadWorkflow: async () => validManifest,
    })

    expect(startRun.mock.calls[0]?.[0].inputs).toEqual({ service: 'payments' })
  })

  it('returns empty when no rule matches', async () => {
    const startRun = vi.fn()
    const runs = await handleEvent(envelope('unknown'), {
      triggers: [{ source: 'pagerduty', workflow: 'wf.yaml' }],
      client: { startRun },
      loadWorkflow: async () => validManifest,
    })

    expect(runs).toEqual([])
    expect(startRun).not.toHaveBeenCalled()
  })

  it('skips rules whose workflow YAML fails validation', async () => {
    const startRun = vi.fn()
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }

    const runs = await handleEvent(envelope('pagerduty'), {
      triggers: [{ source: 'pagerduty', workflow: 'bad.yaml' }],
      client: { startRun },
      loadWorkflow: async () => invalidManifest,
      log,
    })

    expect(runs).toEqual([])
    expect(startRun).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalled()
  })

  it('logs but does not throw on startRun errors', async () => {
    const startRun = vi.fn().mockRejectedValue(new Error('temporal down'))
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }

    const runs = await handleEvent(envelope('pagerduty'), {
      triggers: [{ source: 'pagerduty', workflow: 'wf.yaml' }],
      client: { startRun },
      loadWorkflow: async () => validManifest,
      log,
    })

    expect(runs).toEqual([])
    expect(log.error).toHaveBeenCalled()
  })

  it('continues processing siblings after a single rule fails', async () => {
    const startRun = vi
      .fn()
      .mockRejectedValueOnce(new Error('first failed'))
      .mockResolvedValueOnce('run-2')
    const triggers: TriggerRule[] = [
      { source: 'pagerduty', workflow: 'a.yaml' },
      { source: 'pagerduty', workflow: 'b.yaml' },
    ]

    const runs = await handleEvent(envelope('pagerduty'), {
      triggers,
      client: { startRun },
      loadWorkflow: async () => validManifest,
    })

    expect(startRun).toHaveBeenCalledTimes(2)
    expect(runs).toHaveLength(1)
  })
})
