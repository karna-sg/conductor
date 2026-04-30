import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  FilesystemStore,
  TraceReader,
  TraceWriter,
  type RunMetadata,
  type StageMetadata,
  type TraceEntry,
} from '../../src/index.js'

describe('trace-store — filesystem', () => {
  let root: string
  let store: FilesystemStore
  let writer: TraceWriter
  let reader: TraceReader

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'conductor-trace-'))
    store = new FilesystemStore(root)
    writer = new TraceWriter(store)
    reader = new TraceReader(store)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('persists run metadata and returns it', async () => {
    await writer.startRun({
      runId: 'r1',
      workflowName: 'wf',
      workflowVersion: '0.1.0',
      triggeredBy: { type: 'manual' },
    })
    const meta = (await reader.getRun('r1')) as RunMetadata
    expect(meta.workflowName).toBe('wf')
    expect(meta.status).toBe('running')
    expect(meta.triggeredAt).toBeTruthy()
  })

  it('finishes a run with status + completedAt', async () => {
    await writer.startRun({
      runId: 'r-final',
      workflowName: 'wf',
      workflowVersion: '0.1.0',
      triggeredBy: { type: 'cron', source: 'daily' },
    })
    await writer.finishRun('r-final', 'succeeded')
    const meta = (await reader.getRun('r-final')) as RunMetadata
    expect(meta.status).toBe('succeeded')
    expect(meta.completedAt).toBeTruthy()
  })

  it('records stage lifecycle and outcome', async () => {
    await writer.startRun({
      runId: 'r-stage',
      workflowName: 'wf',
      workflowVersion: '0.1.0',
      triggeredBy: { type: 'manual' },
    })
    await writer.startStage('r-stage', 's1')
    await writer.finishStage('r-stage', 's1', {
      status: 'succeeded',
      outputs: { answer: 42 },
      usage: { inputTokens: 10, outputTokens: 5 },
    })
    const stage = (await reader.getStage('r-stage', 's1')) as StageMetadata
    expect(stage.status).toBe('succeeded')
    expect(stage.outputs?.['answer']).toBe(42)
    expect(stage.usage?.outputTokens).toBe(5)
  })

  it('appends and reads back stage events in order', async () => {
    await writer.startRun({
      runId: 'r-events',
      workflowName: 'wf',
      workflowVersion: '0.1.0',
      triggeredBy: { type: 'manual' },
    })
    await writer.startStage('r-events', 'gather')
    await writer.writeEvent('r-events', 'gather', { kind: 'assistant_text', text: 'hello' })
    await writer.writeEvent('r-events', 'gather', {
      kind: 'tool_use',
      toolName: 'echo',
      input: { x: 1 },
      toolUseId: 't1',
    })
    await writer.writeEvent('r-events', 'gather', {
      kind: 'tool_result',
      toolUseId: 't1',
      output: 'hi',
      isError: false,
    })

    const entries: TraceEntry[] = []
    for await (const e of reader.readStageEvents('r-events', 'gather')) entries.push(e)
    expect(entries).toHaveLength(3)
    expect(entries[0]?.event.kind).toBe('assistant_text')
    expect(entries[1]?.event.kind).toBe('tool_use')
    expect(entries[2]?.event.kind).toBe('tool_result')
    for (const e of entries) {
      expect(typeof e.timestamp).toBe('string')
    }
  })

  it('lists runs and stages', async () => {
    await writer.startRun({
      runId: 'a',
      workflowName: 'wf',
      workflowVersion: '0.1.0',
      triggeredBy: { type: 'manual' },
    })
    await writer.startRun({
      runId: 'b',
      workflowName: 'wf',
      workflowVersion: '0.1.0',
      triggeredBy: { type: 'manual' },
    })
    await writer.startStage('a', 's1')
    await writer.startStage('a', 's2')

    const runs = [...(await reader.listRuns())].sort()
    expect(runs).toEqual(['a', 'b'])
    const stages = [...(await reader.listStages('a'))].sort()
    expect(stages).toEqual(['s1', 's2'])
  })

  it('returns null for unknown run and empty list for unknown stages', async () => {
    expect(await reader.getRun('ghost')).toBeNull()
    expect(await reader.listStages('ghost')).toEqual([])
  })

  it('throws when finishing an unknown run', async () => {
    await expect(writer.finishRun('ghost', 'succeeded')).rejects.toThrow(/unknown run/)
  })
})
