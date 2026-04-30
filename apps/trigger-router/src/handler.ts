import { randomUUID } from 'node:crypto'
import {
  matchWorkflowsForEvent,
  type NormalizedEventEnvelope,
  type TriggerRule,
} from '@conductor/triggers'
import {
  readWorkflowYaml,
  validateWorkflow,
  type WorkflowManifest,
} from '@conductor/workflow-schema'

export interface RouterStartInput {
  runId: string
  workflow: WorkflowManifest
  inputs?: Record<string, unknown>
  triggeredBy: { type: 'event'; source: string }
}

export interface RouterClient {
  startRun(input: RouterStartInput): Promise<string>
}

export interface RouterLog {
  info(payload: Record<string, unknown>): void
  warn(payload: Record<string, unknown>): void
  error(payload: Record<string, unknown>): void
}

export interface HandleEventDeps {
  triggers: readonly TriggerRule[]
  client: RouterClient
  /** Override file-system loading; defaults to `@conductor/workflow-schema/readWorkflowYaml`. */
  loadWorkflow?: (path: string) => Promise<unknown>
  log?: RouterLog
}

/**
 * Pure dispatcher: given an envelope + trigger rules + a Temporal start client,
 * match, validate, and start matching workflows. Returns the IDs of started runs.
 *
 * Errors per rule are logged and skipped — one bad rule does not poison sibling rules.
 */
export async function handleEvent(
  envelope: NormalizedEventEnvelope,
  deps: HandleEventDeps,
): Promise<readonly string[]> {
  const event = envelope.payload
  const matches = matchWorkflowsForEvent(event, deps.triggers)
  if (matches.length === 0) {
    deps.log?.info({
      msg: 'no rules matched',
      eventId: envelope.id,
      source: event.source,
    })
    return []
  }

  const load = deps.loadWorkflow ?? readWorkflowYaml
  const runs: string[] = []

  for (const match of matches) {
    try {
      const parsed = await load(match.workflow)
      const validation = validateWorkflow(parsed)
      if (!validation.ok) {
        deps.log?.warn({
          msg: 'workflow validation failed — skipping',
          workflow: match.workflow,
          errors: validation.errors,
        })
        continue
      }
      const runId = randomUUID()
      // Workflow inputs are the union of (a) static inputs from the trigger
      // rule and (b) the event payload's top-level fields. Rule-supplied
      // values win on conflict so operators can override per-trigger.
      const inputs: Record<string, unknown> = {
        ...flattenPayload(event.payload),
        ...(match.inputs ?? {}),
      }
      await deps.client.startRun({
        runId,
        workflow: validation.value,
        ...(Object.keys(inputs).length > 0 ? { inputs } : {}),
        triggeredBy: { type: 'event', source: event.source },
      })
      runs.push(runId)
      deps.log?.info({
        msg: 'started workflow',
        runId,
        workflow: match.workflow,
        eventId: envelope.id,
      })
    } catch (err) {
      deps.log?.error({
        msg: 'failed to start workflow',
        workflow: match.workflow,
        error: (err as Error).message,
      })
    }
  }
  return runs
}

/**
 * Pull top-level scalar / object fields out of an event payload so they're
 * directly addressable as `inputs.<name>` in the workflow. Skips arrays at
 * the top level (which are usually source-specific wrappers like PagerDuty's
 * `messages`) and skips obvious noise.
 */
function flattenPayload(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {}
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
    if (Array.isArray(v)) continue
    out[k] = v
  }
  return out
}
