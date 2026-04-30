import type { Stage } from '@conductor/workflow-schema'
import { describe, expect, it } from 'vitest'
import { topologicalOrder } from '../../src/workflows/dag.js'

function stage(id: string, depends_on: string[] = []): Stage {
  return {
    id,
    agent: 'x',
    depends_on,
    readonly: false,
    parallel: false,
    tools: [],
  }
}

describe('topologicalOrder (scheduler copy)', () => {
  it('orders a linear chain', () => {
    const result = topologicalOrder([stage('a'), stage('b', ['a']), stage('c', ['b'])])
    expect(result.map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  it('preserves diamond predecessor ordering', () => {
    const result = topologicalOrder([
      stage('a'),
      stage('b', ['a']),
      stage('c', ['a']),
      stage('d', ['b', 'c']),
    ])
    const ids = result.map((s) => s.id)
    expect(ids.indexOf('a')).toBe(0)
    expect(ids.indexOf('d')).toBe(3)
    expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('b'))
    expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('c'))
  })

  it('throws on a cycle', () => {
    expect(() => topologicalOrder([stage('a', ['b']), stage('b', ['a'])])).toThrow(/cycle/)
  })

  it('throws on unknown dependency', () => {
    expect(() => topologicalOrder([stage('a', ['ghost'])])).toThrow(/unknown/)
  })
})
