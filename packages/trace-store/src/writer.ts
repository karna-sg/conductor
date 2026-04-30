import type { StageEvent } from '@conductor/agent-runtime'
import type { TraceStore } from './store.js'
import type { RunMetadata, StageMetadata } from './types.js'

export interface StartRunInput {
  runId: string
  workflowName: string
  workflowVersion: string
  triggeredBy: RunMetadata['triggeredBy']
  triggeredAt?: string
  tags?: Record<string, string>
  inputs?: Record<string, unknown>
}

export interface FinishStageInput {
  status: StageMetadata['status']
  error?: StageMetadata['error']
  usage?: StageMetadata['usage']
  outputs?: StageMetadata['outputs']
}

/**
 * Writes run / stage metadata and appends events to the backing {@link TraceStore}.
 */
export class TraceWriter {
  constructor(private readonly store: TraceStore) {}

  async startRun(input: StartRunInput): Promise<void> {
    const meta: RunMetadata = {
      runId: input.runId,
      workflowName: input.workflowName,
      workflowVersion: input.workflowVersion,
      triggeredBy: input.triggeredBy,
      triggeredAt: input.triggeredAt ?? new Date().toISOString(),
      status: 'running',
      ...(input.tags ? { tags: input.tags } : {}),
      ...(input.inputs ? { inputs: input.inputs } : {}),
    }
    await this.store.putRunMetadata(input.runId, meta)
  }

  async finishRun(
    runId: string,
    status: RunMetadata['status'],
    error?: RunMetadata['error'],
  ): Promise<void> {
    const existing = (await this.store.getRunMetadata(runId)) as RunMetadata | null
    if (!existing) {
      throw new Error(`unknown run: ${runId}`)
    }
    const updated: RunMetadata = {
      ...existing,
      status,
      completedAt: new Date().toISOString(),
      ...(error ? { error } : {}),
    }
    await this.store.putRunMetadata(runId, updated)
  }

  async startStage(runId: string, stageId: string): Promise<void> {
    const meta: StageMetadata = {
      runId,
      stageId,
      startedAt: new Date().toISOString(),
      status: 'running',
    }
    await this.store.putStageMetadata(runId, stageId, meta)
  }

  async finishStage(runId: string, stageId: string, outcome: FinishStageInput): Promise<void> {
    const existing = (await this.store.getStageMetadata(runId, stageId)) as StageMetadata | null
    if (!existing) {
      throw new Error(`unknown stage: ${runId}/${stageId}`)
    }
    const updated: StageMetadata = {
      ...existing,
      status: outcome.status,
      completedAt: new Date().toISOString(),
      ...(outcome.error ? { error: outcome.error } : {}),
      ...(outcome.usage ? { usage: outcome.usage } : {}),
      ...(outcome.outputs ? { outputs: outcome.outputs } : {}),
    }
    await this.store.putStageMetadata(runId, stageId, updated)
  }

  async writeEvent(runId: string, stageId: string, event: StageEvent): Promise<void> {
    const entry = {
      timestamp: new Date().toISOString(),
      event,
    }
    await this.store.appendStageEvent(runId, stageId, JSON.stringify(entry) + '\n')
  }
}
