import { describe, expect, it } from 'vitest'
import type { WorkflowManifest } from '@conductor/workflow-schema'
import { topologicalOrder } from '../../src/dag.js'

function wf(stages: WorkflowManifest['stages']): WorkflowManifest {
  return {
    apiVersion: 'conductor/v1',
    kind: 'Workflow',
    metadata: { name: 'test', version: '0.0.1', owners: [] },
    triggers: [{ type: 'manual' }],
    inputs: {},
    uses: [],
    stages,
    on_failure: [],
  }
}

describe('topologicalOrder', () => {
  it('returns stages in dependency order', () => {
    const manifest = wf([
      { id: 'a', agent: 'x', depends_on: [], readonly: false, parallel: false, tools: [] },
      { id: 'b', agent: 'y', depends_on: ['a'], readonly: false, parallel: false, tools: [] },
      { id: 'c', agent: 'z', depends_on: ['b'], readonly: false, parallel: false, tools: [] },
    ])
    const ordered = topologicalOrder(manifest)
    expect(ordered.map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  it('orders a diamond DAG with all predecessors before successors', () => {
    const manifest = wf([
      { id: 'a', agent: 'x', depends_on: [], readonly: false, parallel: false, tools: [] },
      { id: 'b', agent: 'y', depends_on: ['a'], readonly: false, parallel: false, tools: [] },
      { id: 'c', agent: 'z', depends_on: ['a'], readonly: false, parallel: false, tools: [] },
      { id: 'd', agent: 'w', depends_on: ['b', 'c'], readonly: false, parallel: false, tools: [] },
    ])
    const ids = topologicalOrder(manifest).map((s) => s.id)
    expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('b'))
    expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('c'))
    expect(ids.indexOf('b')).toBeLessThan(ids.indexOf('d'))
    expect(ids.indexOf('c')).toBeLessThan(ids.indexOf('d'))
  })

  it('throws defensively on a cycle (should be caught by validate upstream)', () => {
    const manifest = wf([
      { id: 'a', agent: 'x', depends_on: ['b'], readonly: false, parallel: false, tools: [] },
      { id: 'b', agent: 'y', depends_on: ['a'], readonly: false, parallel: false, tools: [] },
    ])
    expect(() => topologicalOrder(manifest)).toThrow(/cycle/)
  })
})
