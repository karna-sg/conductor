import { createReadStream } from 'node:fs'
import { appendFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'

/**
 * Abstract persistence layer for runs, stages, and per-stage event streams.
 * `FilesystemStore` is the dev default; an S3/MinIO implementation arrives in P2.
 */
export interface TraceStore {
  putRunMetadata(runId: string, metadata: object): Promise<void>
  getRunMetadata(runId: string): Promise<object | null>
  listRuns(): Promise<readonly string[]>

  putStageMetadata(runId: string, stageId: string, metadata: object): Promise<void>
  getStageMetadata(runId: string, stageId: string): Promise<object | null>
  listStages(runId: string): Promise<readonly string[]>

  appendStageEvent(runId: string, stageId: string, line: string): Promise<void>
  readStageEvents(runId: string, stageId: string): AsyncIterable<string>
}

export class FilesystemStore implements TraceStore {
  constructor(private readonly root: string) {}

  async putRunMetadata(runId: string, metadata: object): Promise<void> {
    const path = this.runMetaPath(runId)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, JSON.stringify(metadata, null, 2), 'utf8')
  }

  async getRunMetadata(runId: string): Promise<object | null> {
    return readJsonOrNull(this.runMetaPath(runId))
  }

  async listRuns(): Promise<readonly string[]> {
    return listDirOrEmpty(join(this.root, 'runs'))
  }

  async putStageMetadata(runId: string, stageId: string, metadata: object): Promise<void> {
    const path = this.stageMetaPath(runId, stageId)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, JSON.stringify(metadata, null, 2), 'utf8')
  }

  async getStageMetadata(runId: string, stageId: string): Promise<object | null> {
    return readJsonOrNull(this.stageMetaPath(runId, stageId))
  }

  async listStages(runId: string): Promise<readonly string[]> {
    return listDirOrEmpty(join(this.root, 'runs', runId, 'stages'))
  }

  async appendStageEvent(runId: string, stageId: string, line: string): Promise<void> {
    const path = this.stageEventsPath(runId, stageId)
    await mkdir(dirname(path), { recursive: true })
    await appendFile(path, line, 'utf8')
  }

  async *readStageEvents(runId: string, stageId: string): AsyncGenerator<string> {
    const path = this.stageEventsPath(runId, stageId)
    let stream
    try {
      stream = createReadStream(path, 'utf8')
    } catch {
      return
    }
    const rl = createInterface({ input: stream, crlfDelay: Infinity })
    try {
      for await (const line of rl) {
        if (line.trim()) yield line
      }
    } finally {
      rl.close()
      stream.close()
    }
  }

  private runMetaPath(runId: string): string {
    return join(this.root, 'runs', runId, 'metadata.json')
  }

  private stageMetaPath(runId: string, stageId: string): string {
    return join(this.root, 'runs', runId, 'stages', stageId, 'metadata.json')
  }

  private stageEventsPath(runId: string, stageId: string): string {
    return join(this.root, 'runs', runId, 'stages', stageId, 'events.jsonl')
  }
}

async function readJsonOrNull(path: string): Promise<object | null> {
  try {
    const raw = await readFile(path, 'utf8')
    return JSON.parse(raw) as object
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw err
  }
}

async function listDirOrEmpty(path: string): Promise<readonly string[]> {
  try {
    const entries = await readdir(path, { withFileTypes: true })
    return entries.filter((e) => e.isDirectory()).map((e) => e.name)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
}
