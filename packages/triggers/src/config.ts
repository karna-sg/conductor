import { readFile } from 'node:fs/promises'
import { parse } from 'yaml'
import type { TriggerConfig } from './types.js'

export async function loadTriggerConfig(path: string): Promise<TriggerConfig> {
  const raw = await readFile(path, 'utf8')
  const parsed = parse(raw) as TriggerConfig | null | undefined
  if (!parsed || !Array.isArray(parsed.triggers)) {
    throw new Error(`invalid trigger config at ${path}: "triggers" must be an array`)
  }
  for (const [idx, t] of parsed.triggers.entries()) {
    if (!t || typeof t.source !== 'string' || typeof t.workflow !== 'string') {
      throw new Error(
        `invalid trigger rule at index ${idx}: "source" and "workflow" are required`,
      )
    }
  }
  return parsed
}
