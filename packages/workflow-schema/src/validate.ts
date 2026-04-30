import { WorkflowManifestSchema } from './schemas.js'
import type { WorkflowManifest } from './schemas.js'

export interface ValidationIssue {
  path: readonly (string | number)[]
  message: string
  code?: string
}

export type ValidationResult =
  | { ok: true; value: WorkflowManifest }
  | { ok: false; errors: readonly ValidationIssue[] }

/**
 * Two-phase validation: Zod schema parse + structural graph checks.
 *
 * Does NOT verify cross-repo references (plugin existence, agent profile
 * resolution, memory-scope validity). Those require a live registry and
 * live in separate packages (Phase 2+).
 */
export function validateWorkflow(input: unknown): ValidationResult {
  const parsed = WorkflowManifestSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => {
        const base: ValidationIssue = {
          path: issue.path,
          message: issue.message,
        }
        return issue.code ? { ...base, code: issue.code } : base
      }),
    }
  }

  const structural = structuralChecks(parsed.data)
  if (structural.length > 0) {
    return { ok: false, errors: structural }
  }
  return { ok: true, value: parsed.data }
}

function structuralChecks(manifest: WorkflowManifest): ValidationIssue[] {
  const issues: ValidationIssue[] = []

  // 1. Stage ids must be unique.
  const seen = new Set<string>()
  for (const [idx, stage] of manifest.stages.entries()) {
    if (seen.has(stage.id)) {
      issues.push({
        path: ['stages', idx, 'id'],
        message: `duplicate stage id: ${stage.id}`,
        code: 'duplicate_stage_id',
      })
    }
    seen.add(stage.id)
  }

  // 2. depends_on references must point to declared stages.
  for (const [idx, stage] of manifest.stages.entries()) {
    for (const [dIdx, dep] of stage.depends_on.entries()) {
      if (!seen.has(dep)) {
        issues.push({
          path: ['stages', idx, 'depends_on', dIdx],
          message: `stage "${stage.id}" depends on unknown stage "${dep}"`,
          code: 'unknown_dependency',
        })
      }
    }
  }

  // 3. No cycles in the depends_on DAG.
  const cycle = findCycle(manifest.stages)
  if (cycle) {
    issues.push({
      path: ['stages'],
      message: `cycle in dependency graph: ${cycle.join(' -> ')}`,
      code: 'dependency_cycle',
    })
  }

  return issues
}

function findCycle(stages: WorkflowManifest['stages']): string[] | null {
  const graph = new Map<string, readonly string[]>(stages.map((s) => [s.id, s.depends_on]))
  const WHITE = 0
  const GRAY = 1
  const BLACK = 2
  const color = new Map<string, number>()
  for (const s of stages) color.set(s.id, WHITE)

  const stack: string[] = []

  function visit(node: string): string[] | null {
    const c = color.get(node) ?? WHITE
    if (c === GRAY) {
      // Cycle — return the path from first occurrence of node in stack.
      const start = stack.indexOf(node)
      return start >= 0 ? [...stack.slice(start), node] : [node]
    }
    if (c === BLACK) return null
    color.set(node, GRAY)
    stack.push(node)
    for (const dep of graph.get(node) ?? []) {
      const found = visit(dep)
      if (found) return found
    }
    stack.pop()
    color.set(node, BLACK)
    return null
  }

  for (const s of stages) {
    const found = visit(s.id)
    if (found) return found
  }
  return null
}
