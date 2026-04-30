import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from '@temporalio/worker'
import * as activities from './activities/index.js'

export interface WorkerConfig {
  address?: string
  namespace?: string
  taskQueue?: string
}

export async function startWorker(config: WorkerConfig = {}): Promise<Worker> {
  const here = dirname(fileURLToPath(import.meta.url))
  const workflowsPath = resolve(here, 'workflows/conductor-workflow.js')

  const worker = await Worker.create({
    workflowsPath,
    activities,
    taskQueue: config.taskQueue ?? process.env['CONDUCTOR_TASK_QUEUE'] ?? 'conductor',
    namespace: config.namespace ?? process.env['TEMPORAL_NAMESPACE'] ?? 'default',
  })

  await worker.run()
  return worker
}
