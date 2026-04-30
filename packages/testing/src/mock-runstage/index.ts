import { readFile } from 'node:fs/promises'
import type { StageEvent, StageOptions, StageResult } from '@conductor/agent-runtime'

export interface StageMockFixture {
  /** Matches `StageOptions.stageId`. */
  stage_id: string
  /** Events emitted in order before the terminal result. */
  events: readonly StageEvent[]
  /** Terminal result yielded by the generator. */
  result: StageResult
  /** Optional per-event delay in ms (defaults to 0). */
  event_delay_ms?: number
}

export interface WorkflowMockFixture {
  stages: readonly StageMockFixture[]
}

/**
 * Build a `runStage`-compatible function that replays a fixture per stage id.
 *
 * Useful for `conductor dry-run --mock` and for exercising the scheduler loop
 * without an LLM or MCP servers.
 */
export function createMockRunStage(
  fixture: WorkflowMockFixture,
): (opts: StageOptions) => AsyncGenerator<StageEvent, StageResult> {
  const byStage = new Map(fixture.stages.map((s) => [s.stage_id, s]))

  return async function* mockRunStage(opts: StageOptions) {
    const entry = byStage.get(opts.stageId)
    if (!entry) {
      throw new Error(
        `no mock fixture for stage "${opts.stageId}". available: ${[...byStage.keys()].join(', ') || '(none)'}`,
      )
    }
    for (const evt of entry.events) {
      if (entry.event_delay_ms) {
        await new Promise<void>((r) => setTimeout(r, entry.event_delay_ms))
      }
      yield evt
    }
    return entry.result
  }
}

export async function loadWorkflowMockFixture(path: string): Promise<WorkflowMockFixture> {
  const raw = await readFile(path, 'utf8')
  const parsed = JSON.parse(raw) as WorkflowMockFixture
  if (!Array.isArray(parsed.stages)) {
    throw new Error(`invalid mock fixture: expected "stages" array at ${path}`)
  }
  return parsed
}
