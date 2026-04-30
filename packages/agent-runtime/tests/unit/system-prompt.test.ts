import { describe, expect, it } from 'vitest'
import { buildInitialUserMessage, buildSystemPrompt } from '../../src/index.js'
import type { AgentProfile, MemoryEntry } from '../../src/index.js'

const profile: AgentProfile = {
  id: 'test',
  systemPrompt: 'You are a triager. Do triage things.',
}

describe('buildSystemPrompt', () => {
  it('returns just the role when nothing else is set', () => {
    const out = buildSystemPrompt({ profile, memory: [] })
    expect(out).toBe('You are a triager. Do triage things.')
  })

  it('appends workflow inputs section', () => {
    const out = buildSystemPrompt({
      profile,
      workflowInputs: { service: 'payments', severity: 'SEV1' },
      memory: [],
    })
    expect(out).toContain('## Workflow inputs')
    expect(out).toContain('"service": "payments"')
  })

  it('appends upstream outputs section', () => {
    const out = buildSystemPrompt({
      profile,
      upstreamOutputs: { gather: { p99_ms: 2150 } },
      memory: [],
    })
    expect(out).toContain('## Upstream stage outputs')
    expect(out).toContain('"p99_ms": 2150')
  })

  it('appends memory entries', () => {
    const memory: MemoryEntry[] = [
      {
        scope: 'team:sre',
        type: 'project',
        name: 'PINC-001 lessons',
        description: 'payment timeout playbook',
        body: 'Symptoms:\n  high p99',
      },
    ]
    const out = buildSystemPrompt({ profile, memory })
    expect(out).toContain('## Relevant memory')
    expect(out).toContain('PINC-001 lessons')
    expect(out).toContain('high p99')
  })

  it('omits empty sections', () => {
    const out = buildSystemPrompt({ profile, workflowInputs: {}, upstreamOutputs: {}, memory: [] })
    expect(out).toBe('You are a triager. Do triage things.')
  })

  it('separates sections with horizontal rules', () => {
    const out = buildSystemPrompt({
      profile,
      workflowInputs: { x: 1 },
      memory: [],
    })
    expect(out).toContain('---')
  })
})

describe('buildInitialUserMessage', () => {
  it('returns a kickoff phrase when no params', () => {
    expect(buildInitialUserMessage({})).toBe('Begin.')
  })

  it('renders inputs when present', () => {
    const out = buildInitialUserMessage({ workflowInputs: { service: 'payments' } })
    expect(out).toContain('Workflow inputs')
    expect(out).toContain('"service": "payments"')
    expect(out).toContain('Execute this stage now')
  })

  it('renders upstream outputs when present', () => {
    const out = buildInitialUserMessage({ upstreamOutputs: { gather: { ok: true } } })
    expect(out).toContain('Upstream stage outputs')
    expect(out).toContain('"ok": true')
  })
})
