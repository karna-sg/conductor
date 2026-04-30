import { FilesystemStore, TraceWriter } from '@conductor/trace-store'

export interface StartRunActivityInput {
  runId: string
  workflowName: string
  workflowVersion: string
  triggeredBy: {
    type: 'event' | 'cron' | 'manual' | 'chain'
    source?: string
    userId?: string
  }
  inputs?: Record<string, unknown>
}

export interface FinishRunActivityInput {
  runId: string
  status: 'succeeded' | 'failed' | 'cancelled'
  error?: { name: string; message: string }
}

let writer: TraceWriter | null = null

function traceWriter(): TraceWriter {
  if (writer) return writer
  const root = process.env['CONDUCTOR_TRACE_ROOT'] ?? '/tmp/conductor-traces'
  writer = new TraceWriter(new FilesystemStore(root))
  return writer
}

/**
 * Records the run-level metadata at workflow start. Without this the trace
 * store has only per-stage records and the console has no way to enumerate
 * runs. Idempotent — calling twice for the same runId overwrites the record.
 */
export async function startRunActivity(input: StartRunActivityInput): Promise<void> {
  await traceWriter().startRun({
    runId: input.runId,
    workflowName: input.workflowName,
    workflowVersion: input.workflowVersion,
    triggeredBy: input.triggeredBy,
    ...(input.inputs ? { inputs: input.inputs } : {}),
  })
}

/**
 * Records the run-level terminal state at workflow end. Called from the
 * workflow's finally block so it runs on success, failure, and cancellation.
 */
export async function finishRunActivity(input: FinishRunActivityInput): Promise<void> {
  await traceWriter().finishRun(
    input.runId,
    input.status,
    input.error,
  )
}
