import { condition, defineSignal, proxyActivities, setHandler } from '@temporalio/workflow'
import type { WorkflowManifest } from '@conductor/workflow-schema'
import type * as activities from '../activities/index.js'
import { topologicalOrder } from './dag.js'
import { parseDurationMs } from './duration.js'

export interface ConductorWorkflowInput {
  runId: string
  workflow: WorkflowManifest
  inputs?: Record<string, unknown>
  triggeredBy: { type: 'event' | 'cron' | 'manual' | 'chain'; source?: string; userId?: string }
}

export type StageRunStatus = 'succeeded' | 'failed' | 'rejected' | 'timed_out' | 'skipped'

export interface StageRunResult {
  stageId: string
  status: StageRunStatus
  outputs?: Record<string, unknown>
  error?: string
}

export interface ConductorWorkflowResult {
  runId: string
  status: 'succeeded' | 'failed'
  stages: readonly StageRunResult[]
}

export interface GateDecision {
  action: 'approve' | 'reject'
  reason?: string
  approvedBy?: string
}

const { runStageActivity } = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 minutes',
  heartbeatTimeout: '30 seconds',
  retry: { maximumAttempts: 1 },
})

const { startRunActivity, finishRunActivity } = proxyActivities<typeof activities>({
  startToCloseTimeout: '30 seconds',
  retry: { maximumAttempts: 3, initialInterval: '1 second' },
})

export const gateDecisionSignal = defineSignal<[string, GateDecision]>('conductor.gate.decision')

const DEFAULT_GATE_DEADLINE_MS = 60 * 60 * 1_000 // 1h

export async function conductorWorkflow(
  input: ConductorWorkflowInput,
): Promise<ConductorWorkflowResult> {
  const decisions = new Map<string, GateDecision>()
  setHandler(gateDecisionSignal, (stageId: string, decision: GateDecision) => {
    decisions.set(stageId, decision)
  })

  await startRunActivity({
    runId: input.runId,
    workflowName: input.workflow.metadata.name,
    workflowVersion: input.workflow.metadata.version,
    triggeredBy: input.triggeredBy,
    ...(input.inputs ? { inputs: input.inputs } : {}),
  })

  const ordered = topologicalOrder(input.workflow.stages)
  const upstreamOutputs: Record<string, unknown> = {}
  const results: StageRunResult[] = []
  let earlyExit = false

  for (const stage of ordered) {
    if (earlyExit) break

    if (stage.gate) {
      const deadlineMs =
        'deadline' in stage.gate && stage.gate.deadline
          ? parseDurationMs(stage.gate.deadline)
          : DEFAULT_GATE_DEADLINE_MS
      const approved = await condition(() => decisions.has(stage.id), deadlineMs)
      if (!approved) {
        results.push({ stageId: stage.id, status: 'timed_out' })
        earlyExit = true
        continue
      }
      const decision = decisions.get(stage.id)
      if (decision?.action !== 'approve') {
        results.push({
          stageId: stage.id,
          status: 'rejected',
          ...(decision?.reason ? { error: decision.reason } : {}),
        })
        earlyExit = true
        continue
      }
    }

    try {
      const res = await runStageActivity({
        runId: input.runId,
        stage,
        upstream: upstreamOutputs,
        workflowInputs: input.inputs ?? {},
        workflowName: input.workflow.metadata.name,
        workflowVersion: input.workflow.metadata.version,
      })
      if (res.outputs) upstreamOutputs[stage.id] = res.outputs
      results.push({
        stageId: stage.id,
        status: 'succeeded',
        ...(res.outputs ? { outputs: res.outputs } : {}),
      })
    } catch (err) {
      results.push({
        stageId: stage.id,
        status: 'failed',
        error: err instanceof Error ? err.message : String(err),
      })
      earlyExit = true
    }
  }

  const result = finish(input.runId, results)
  await finishRunActivity({ runId: input.runId, status: result.status })
  return result
}

function finish(runId: string, stages: readonly StageRunResult[]): ConductorWorkflowResult {
  const ok = stages.every((s) => s.status === 'succeeded')
  return { runId, status: ok ? 'succeeded' : 'failed', stages }
}
