#!/usr/bin/env node
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Command } from 'commander'
import { dryRunCommand } from './commands/dry-run.js'
import { validateCommand } from './commands/validate.js'

// Load .env.local from repo root (for OPENAI_API_KEY etc) — silent if absent.
try {
  const here = dirname(fileURLToPath(import.meta.url))
  process.loadEnvFile(resolve(here, '../../../.env.local'))
} catch {
  /* optional */
}

const program = new Command()
  .name('conductor')
  .description('Conductor workflow CLI — validate, dry-run, record')
  .version('0.0.1')

program
  .command('validate')
  .argument('<file>', 'path to a workflow YAML file')
  .description('Validate a workflow against conductor/v1 schema + structural checks')
  .action(async (file: string) => {
    const code = await validateCommand(file)
    process.exit(code)
  })

program
  .command('dry-run')
  .argument('<file>', 'path to a workflow YAML file')
  .option('--mock <fixture>', 'replay a recorded mock fixture (deterministic)')
  .option('--live', 'call the real OpenAI runtime (requires OPENAI_API_KEY)')
  .description('Walk the workflow DAG; execute stages against mock or live runtime')
  .action(async (file: string, opts: { mock?: string; live?: boolean }) => {
    const args = {
      workflowPath: file,
      ...(opts.mock !== undefined ? { mockFixturePath: opts.mock } : {}),
      ...(opts.live !== undefined ? { live: opts.live } : {}),
    }
    const code = await dryRunCommand(args)
    process.exit(code)
  })

await program.parseAsync(process.argv)
