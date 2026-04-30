import type { MemoryHandle, StageEvent, StageOptions, StageResult } from '@conductor/agent-runtime'
import { createMockRunStage, loadWorkflowMockFixture } from '@conductor/testing'
import { readWorkflowYaml, validateWorkflow } from '@conductor/workflow-schema'
import { topologicalOrder } from '../dag.js'

export interface DryRunArgs {
  workflowPath: string
  mockFixturePath?: string
  live?: boolean
}

const memoryStub: MemoryHandle = {
  read: async () => [],
  write: async () => {
    /* noop */
  },
}

export async function dryRunCommand(args: DryRunArgs): Promise<number> {
  let parsed: unknown
  try {
    parsed = await readWorkflowYaml(args.workflowPath)
  } catch (err) {
    process.stderr.write(`[dry-run] cannot read ${args.workflowPath}: ${(err as Error).message}\n`)
    return 1
  }

  const validation = validateWorkflow(parsed)
  if (!validation.ok) {
    process.stderr.write(`[dry-run] invalid workflow:\n`)
    for (const err of validation.errors) {
      const where = err.path.length > 0 ? err.path.join('.') : '(root)'
      process.stderr.write(`  ${where}: ${err.message}\n`)
    }
    return 1
  }
  const workflow = validation.value

  const runStageFn = args.mockFixturePath
    ? createMockRunStage(await loadWorkflowMockFixture(args.mockFixturePath))
    : liveRunStageStub

  const ordered = topologicalOrder(workflow)
  const upstreamOutputs: Record<string, unknown> = {}
  const runId = `dryrun-${Date.now()}`

  const mode = args.mockFixturePath ? `mock (${args.mockFixturePath})` : 'live'
  process.stdout.write(`\n[dry-run] ${workflow.metadata.name}@${workflow.metadata.version}\n`)
  process.stdout.write(`[dry-run] ${ordered.length} stages — mode: ${mode}\n\n`)

  for (const stage of ordered) {
    process.stdout.write(`> stage: ${stage.id} (agent: ${stage.agent})\n`)

    const options: StageOptions = {
      runId,
      stageId: stage.id,
      profile: { id: stage.agent, systemPrompt: '' },
      tools: [],
      memory: memoryStub,
      cwd: process.cwd(),
      upstreamOutputs,
      ...(stage.model ? { model: stage.model } : {}),
      ...(stage.effort ? { effort: stage.effort } : {}),
    }

    try {
      const result = await runOneStage(runStageFn(options))
      if (result.status === 'succeeded') {
        process.stdout.write(`  -> succeeded\n`)
        if (result.outputs) {
          upstreamOutputs[stage.id] = result.outputs
        }
        if (result.usage) {
          process.stdout.write(
            `  usage: in=${result.usage.inputTokens} out=${result.usage.outputTokens}\n`,
          )
        }
      } else {
        process.stdout.write(`  -> ${result.status}\n`)
        if (result.status === 'failed') return 2
      }
    } catch (err) {
      process.stderr.write(`  -> error: ${(err as Error).message}\n`)
      return 2
    }
    process.stdout.write('\n')
  }

  process.stdout.write(`[dry-run] complete\n`)
  return 0
}

async function runOneStage(
  gen: AsyncGenerator<StageEvent, StageResult>,
): Promise<StageResult> {
  let next = await gen.next()
  while (!next.done) {
    printEvent(next.value)
    next = await gen.next()
  }
  return next.value
}

function printEvent(e: StageEvent): void {
  switch (e.kind) {
    case 'assistant_text':
      process.stdout.write(`  [text] ${truncate(e.text, 120)}\n`)
      return
    case 'assistant_thinking':
      process.stdout.write(`  [think] ${truncate(e.text, 120)}\n`)
      return
    case 'tool_use':
      process.stdout.write(`  [tool-call] ${e.toolName} (${e.toolUseId})\n`)
      return
    case 'tool_result':
      process.stdout.write(
        `  [tool-result] ${e.isError ? 'ERR' : 'ok'} ${e.toolUseId}\n`,
      )
      return
    case 'hook_invoked':
      process.stdout.write(`  [hook] ${e.event} -> ${e.decision.decision ?? 'allow'}\n`)
      return
    case 'permission_request':
      process.stdout.write(`  [perm] request for ${e.toolName}\n`)
      return
    case 'memory_write':
      process.stdout.write(`  [memory] write ${e.entry.scope}/${e.entry.name}\n`)
      return
    case 'stage_error':
      process.stdout.write(`  [error] ${e.error.name}: ${e.error.message}\n`)
      return
    default: {
      const _exhaustive: never = e
      void _exhaustive
    }
  }
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 3) + '...' : s
}

async function* liveRunStageStub(opts: StageOptions): AsyncGenerator<StageEvent, StageResult> {
  void opts
  throw new Error(
    '[dry-run] --live mode requires the real agent-runtime implementation (plan P0-2 / P0-4). Use --mock <fixture.json> for now.',
  )
}
