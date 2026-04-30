import type { Stage, WorkflowManifest } from '@conductor/workflow-schema'

/**
 * Return stages in a stable topological order.
 *
 * Assumes the manifest has already passed validation (no cycles, all
 * `depends_on` refer to declared stages). Throws defensively if those
 * invariants are violated.
 */
export function topologicalOrder(manifest: WorkflowManifest): readonly Stage[] {
  const byId = new Map(manifest.stages.map((s) => [s.id, s]))
  const visited = new Set<string>()
  const onStack = new Set<string>()
  const out: Stage[] = []

  function visit(id: string): void {
    if (visited.has(id)) return
    if (onStack.has(id)) {
      throw new Error(`cycle detected at stage "${id}" — validate() should have caught this`)
    }
    onStack.add(id)
    const stage = byId.get(id)
    if (!stage) {
      throw new Error(`unknown stage "${id}" — validate() should have caught this`)
    }
    for (const dep of stage.depends_on) visit(dep)
    onStack.delete(id)
    visited.add(id)
    out.push(stage)
  }

  for (const s of manifest.stages) visit(s.id)
  return out
}
