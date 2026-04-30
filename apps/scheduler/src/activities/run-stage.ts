import { resolve } from 'node:path'
import { runStage, type AgentProfile, type ToolDescriptor } from '@conductor/agent-runtime'
import {
  PluginRegistry,
  discoverManifestPaths,
  loadPlugins,
} from '@conductor/plugin-loader'
import { FilesystemStore, TraceWriter } from '@conductor/trace-store'
import type { Stage } from '@conductor/workflow-schema'
import { Context } from '@temporalio/activity'

export interface RunStageActivityInput {
  runId: string
  stage: Stage
  upstream: Record<string, unknown>
  workflowInputs: Record<string, unknown>
  workflowName: string
  workflowVersion: string
}

export interface RunStageActivityResult {
  outputs?: Record<string, unknown>
  usage?: {
    inputTokens: number
    outputTokens: number
    cachedTokens?: number
    costUsd?: number
  }
}

// --- Singletons (one per Temporal worker process) -----------------------

let writer: TraceWriter | null = null
let registryPromise: Promise<PluginRegistry> | null = null

function traceWriter(): TraceWriter {
  if (writer) return writer
  const root = process.env['CONDUCTOR_TRACE_ROOT'] ?? '/tmp/conductor-traces'
  writer = new TraceWriter(new FilesystemStore(root))
  return writer
}

async function pluginRegistry(): Promise<PluginRegistry> {
  if (registryPromise) return registryPromise
  registryPromise = (async () => {
    const pluginsDir = process.env['CONDUCTOR_PLUGINS_DIR'] ?? resolve(process.cwd(), 'plugins')
    const manifestPaths = await discoverManifestPaths(pluginsDir)
    return loadPlugins(manifestPaths)
  })()
  return registryPromise
}

// --- Activity ----------------------------------------------------------

/**
 * Executes a single stage:
 *   1. Resolves the stage's `agent` and `tools` against the plugin registry.
 *   2. Invokes `runStage` (real OpenAI when OPENAI_API_KEY is set).
 *   3. Streams every StageEvent into the trace store.
 * Throws on non-succeeded terminal states so Temporal records the activity
 * as failed (triggering retry policy if configured).
 */
export async function runStageActivity(
  input: RunStageActivityInput,
): Promise<RunStageActivityResult> {
  const w = traceWriter()
  const reg = await pluginRegistry()
  const ctx = Context.current()

  await w.startStage(input.runId, input.stage.id)

  const heartbeat = setInterval(() => {
    ctx.heartbeat()
  }, 15_000)

  try {
    const profile: AgentProfile =
      reg.getAgentProfile(input.stage.agent) ??
      // Fallback: synthetic profile so a missing agent at least produces a
      // structured error in the trace rather than a hard crash.
      {
        id: input.stage.agent,
        systemPrompt: `(fallback) No agent profile registered for "${input.stage.agent}". Plugin missing or not loaded.`,
      }
    const tools: readonly ToolDescriptor[] = reg.resolveTools(input.stage.tools)

    const gen = runStage({
      runId: input.runId,
      stageId: input.stage.id,
      profile,
      tools,
      memory: {
        read: async () => [],
        write: async () => {
          /* noop — real memory wiring arrives in P2-7 */
        },
      },
      cwd: process.cwd(),
      upstreamOutputs: input.upstream,
      workflowInputs: input.workflowInputs,
      ...(input.stage.model ? { model: input.stage.model } : {}),
      ...(input.stage.effort ? { effort: input.stage.effort } : {}),
    })

    let next = await gen.next()
    while (!next.done) {
      await w.writeEvent(input.runId, input.stage.id, next.value)
      next = await gen.next()
    }
    const result = next.value

    await w.finishStage(input.runId, input.stage.id, {
      status: result.status,
      ...(result.outputs ? { outputs: result.outputs } : {}),
      ...(result.usage ? { usage: result.usage } : {}),
    })

    if (result.status !== 'succeeded') {
      throw new Error(`stage ${input.stage.id} ended with status ${result.status}`)
    }

    return {
      ...(result.outputs ? { outputs: result.outputs } : {}),
      ...(result.usage ? { usage: result.usage } : {}),
    }
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err))
    await w.finishStage(input.runId, input.stage.id, {
      status: 'failed',
      error: { name: e.name, message: e.message },
    })
    throw e
  } finally {
    clearInterval(heartbeat)
  }
}
