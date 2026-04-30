import { readFile } from 'node:fs/promises'
import { parse } from 'yaml'

export function parseWorkflowYaml(raw: string): unknown {
  return parse(raw)
}

export async function readWorkflowYaml(path: string): Promise<unknown> {
  const raw = await readFile(path, 'utf8')
  return parseWorkflowYaml(raw)
}
