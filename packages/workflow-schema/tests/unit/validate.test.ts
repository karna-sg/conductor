import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseWorkflowYaml, validateWorkflow } from '../../src/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const fixturesDir = resolve(here, '../fixtures')

async function loadFixture(name: string): Promise<unknown> {
  const raw = await readFile(resolve(fixturesDir, name), 'utf8')
  return parseWorkflowYaml(raw)
}

describe('validateWorkflow — schema', () => {
  it('accepts the canonical incident-triage example', async () => {
    const result = validateWorkflow(await loadFixture('incident-triage.yaml'))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.metadata.name).toBe('incident-triage')
      expect(result.value.stages).toHaveLength(5)
      const mitigate = result.value.stages.find((s) => s.id === 'mitigate')
      expect(mitigate?.gate?.type).toBe('plan_mode')
    }
  })

  it('rejects missing apiVersion', () => {
    const result = validateWorkflow({ kind: 'Workflow' })
    expect(result.ok).toBe(false)
  })

  it('rejects wrong apiVersion literal', () => {
    const result = validateWorkflow({
      apiVersion: 'wrong/v0',
      kind: 'Workflow',
      metadata: { name: 'x', version: '1.0.0' },
      triggers: [{ type: 'manual' }],
      stages: [{ id: 'a', agent: 'y' }],
    })
    expect(result.ok).toBe(false)
  })

  it('rejects bad semver in metadata.version', () => {
    const result = validateWorkflow({
      apiVersion: 'conductor/v1',
      kind: 'Workflow',
      metadata: { name: 'x', version: 'not-a-version' },
      triggers: [{ type: 'manual' }],
      stages: [{ id: 'a', agent: 'y' }],
    })
    expect(result.ok).toBe(false)
  })

  it('requires at least one trigger', () => {
    const result = validateWorkflow({
      apiVersion: 'conductor/v1',
      kind: 'Workflow',
      metadata: { name: 'x', version: '1.0.0' },
      triggers: [],
      stages: [{ id: 'a', agent: 'y' }],
    })
    expect(result.ok).toBe(false)
  })
})

describe('validateWorkflow — structural', () => {
  function minimal(stages: unknown[]): unknown {
    return {
      apiVersion: 'conductor/v1',
      kind: 'Workflow',
      metadata: { name: 'wf', version: '0.1.0' },
      triggers: [{ type: 'manual' }],
      stages,
    }
  }

  it('detects duplicate stage ids', () => {
    const result = validateWorkflow(
      minimal([
        { id: 'a', agent: 'x' },
        { id: 'a', agent: 'y' },
      ]),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.some((e) => e.code === 'duplicate_stage_id')).toBe(true)
    }
  })

  it('detects unknown dependency references', () => {
    const result = validateWorkflow(minimal([{ id: 'a', agent: 'x', depends_on: ['ghost'] }]))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.some((e) => e.code === 'unknown_dependency')).toBe(true)
    }
  })

  it('detects a two-node cycle', () => {
    const result = validateWorkflow(
      minimal([
        { id: 'a', agent: 'x', depends_on: ['b'] },
        { id: 'b', agent: 'y', depends_on: ['a'] },
      ]),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.some((e) => e.code === 'dependency_cycle')).toBe(true)
    }
  })

  it('detects a three-node cycle', () => {
    const result = validateWorkflow(
      minimal([
        { id: 'a', agent: 'x', depends_on: ['c'] },
        { id: 'b', agent: 'y', depends_on: ['a'] },
        { id: 'c', agent: 'z', depends_on: ['b'] },
      ]),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.some((e) => e.code === 'dependency_cycle')).toBe(true)
    }
  })

  it('accepts a valid chain of dependencies', () => {
    const result = validateWorkflow(
      minimal([
        { id: 'a', agent: 'x' },
        { id: 'b', agent: 'y', depends_on: ['a'] },
        { id: 'c', agent: 'z', depends_on: ['b'] },
      ]),
    )
    expect(result.ok).toBe(true)
  })

  it('accepts a diamond DAG', () => {
    const result = validateWorkflow(
      minimal([
        { id: 'a', agent: 'x' },
        { id: 'b', agent: 'y', depends_on: ['a'] },
        { id: 'c', agent: 'z', depends_on: ['a'] },
        { id: 'd', agent: 'w', depends_on: ['b', 'c'] },
      ]),
    )
    expect(result.ok).toBe(true)
  })
})

describe('parseWorkflowYaml', () => {
  it('parses top-level fields from the incident-triage fixture', async () => {
    const parsed = (await loadFixture('incident-triage.yaml')) as {
      apiVersion: string
      stages: unknown[]
    }
    expect(parsed.apiVersion).toBe('conductor/v1')
    expect(parsed.stages).toHaveLength(5)
  })
})
