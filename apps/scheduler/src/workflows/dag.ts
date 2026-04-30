import type { Stage } from '@conductor/workflow-schema'

/**
 * Topological sort over stage `depends_on` edges.
 *
 * Duplicated here (rather than imported from `apps/cli`) because Temporal
 * workflow files must be portable into the workflow sandbox. Keep this file
 * dependency-free of Node built-ins and any non-deterministic modules.
 */
export function topologicalOrder(stages: readonly Stage[]): readonly Stage[] {
  const byId = new Map(stages.map((s) => [s.id, s]))
  const visited = new Set<string>()
  const onStack = new Set<string>()
  const out: Stage[] = []

  function visit(id: string): void {
    if (visited.has(id)) return
    if (onStack.has(id)) throw new Error(`cycle detected at stage "${id}"`)
    onStack.add(id)
    const stage = byId.get(id)
    if (!stage) throw new Error(`unknown stage "${id}"`)
    for (const dep of stage.depends_on) visit(dep)
    onStack.delete(id)
    visited.add(id)
    out.push(stage)
  }

  for (const s of stages) visit(s.id)
  return out
}
