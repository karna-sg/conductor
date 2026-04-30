import type { TraceStore } from './store.js'
import type { RunMetadata, StageMetadata, TraceEntry } from './types.js'

/** Read-side view of the trace store — used by the console, replay, dry-run replay. */
export class TraceReader {
  constructor(private readonly store: TraceStore) {}

  async listRuns(): Promise<readonly string[]> {
    return this.store.listRuns()
  }

  async getRun(runId: string): Promise<RunMetadata | null> {
    return (await this.store.getRunMetadata(runId)) as RunMetadata | null
  }

  async listStages(runId: string): Promise<readonly string[]> {
    return this.store.listStages(runId)
  }

  async getStage(runId: string, stageId: string): Promise<StageMetadata | null> {
    return (await this.store.getStageMetadata(runId, stageId)) as StageMetadata | null
  }

  async *readStageEvents(runId: string, stageId: string): AsyncGenerator<TraceEntry> {
    for await (const line of this.store.readStageEvents(runId, stageId)) {
      yield JSON.parse(line) as TraceEntry
    }
  }
}
