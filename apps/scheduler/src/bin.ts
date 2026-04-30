#!/usr/bin/env node
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startWorker } from './worker.js'

// Load .env.local (e.g. for OPENAI_API_KEY) if present at the repo root.
// Fails silently when the file isn't there — env vars set externally still win.
try {
  const here = dirname(fileURLToPath(import.meta.url))
  const repoEnv = resolve(here, '../../../.env.local')
  process.loadEnvFile(repoEnv)
} catch {
  /* .env.local optional */
}

async function main(): Promise<void> {
  process.stdout.write('[scheduler] starting conductor worker...\n')
  process.stdout.write(
    `[scheduler] temporal=${process.env['TEMPORAL_ADDRESS'] ?? 'localhost:7233'} ` +
      `namespace=${process.env['TEMPORAL_NAMESPACE'] ?? 'default'} ` +
      `queue=${process.env['CONDUCTOR_TASK_QUEUE'] ?? 'conductor'}\n`,
  )

  const shutdown = (sig: string): void => {
    process.stdout.write(`\n[scheduler] received ${sig}, shutting down...\n`)
    process.exit(0)
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))

  await startWorker()
}

await main()
