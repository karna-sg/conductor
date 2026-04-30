import type { StageEvent } from '@conductor/agent-runtime'

export type RunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled'
export type StageStatus = RunStatus | 'timed_out'

export type TriggerKind = 'event' | 'cron' | 'manual' | 'chain'

export interface RunMetadata {
  runId: string
  workflowName: string
  workflowVersion: string
  triggeredAt: string
  completedAt?: string
  triggeredBy: {
    type: TriggerKind
    source?: string
    userId?: string
  }
  status: RunStatus
  error?: { name: string; message: string }
  tags?: Record<string, string>
  inputs?: Record<string, unknown>
}

export interface StageMetadata {
  runId: string
  stageId: string
  startedAt: string
  completedAt?: string
  status: StageStatus
  error?: { name: string; message: string }
  usage?: {
    inputTokens: number
    outputTokens: number
    cachedTokens?: number
    costUsd?: number
  }
  outputs?: Record<string, unknown>
}

export interface TraceEntry {
  /** ISO 8601 UTC timestamp. */
  timestamp: string
  event: StageEvent
}
