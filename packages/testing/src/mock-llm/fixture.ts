import { readFile } from 'node:fs/promises'
import type { LlmSseEvent, MockLlmFixture } from './server.js'

export async function loadLlmFixture(path: string): Promise<MockLlmFixture> {
  const raw = await readFile(path, 'utf8')
  const lines = raw.split('\n').filter((l) => l.trim())
  const events: LlmSseEvent[] = lines.map((line) => {
    const parsed = JSON.parse(line) as LlmSseEvent
    if (typeof parsed.event !== 'string' || typeof parsed.data !== 'object' || parsed.data === null) {
      throw new Error(`invalid fixture line: ${line}`)
    }
    return parsed
  })
  return { events }
}
