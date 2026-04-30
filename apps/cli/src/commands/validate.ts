import { readWorkflowYaml, validateWorkflow } from '@conductor/workflow-schema'

export async function validateCommand(path: string): Promise<number> {
  let parsed: unknown
  try {
    parsed = await readWorkflowYaml(path)
  } catch (err) {
    process.stderr.write(`[validate] cannot read ${path}: ${(err as Error).message}\n`)
    return 1
  }

  const result = validateWorkflow(parsed)
  if (result.ok) {
    const { name, version } = result.value.metadata
    process.stdout.write(`[validate] ok: ${path}\n`)
    process.stdout.write(`  workflow: ${name}@${version}\n`)
    process.stdout.write(`  stages:   ${result.value.stages.length}\n`)
    process.stdout.write(`  triggers: ${result.value.triggers.length}\n`)
    return 0
  }

  process.stderr.write(`[validate] ${path} has ${result.errors.length} error(s):\n`)
  for (const err of result.errors) {
    const where = err.path.length > 0 ? err.path.join('.') : '(root)'
    process.stderr.write(`  ${where}: ${err.message}\n`)
  }
  return 1
}
