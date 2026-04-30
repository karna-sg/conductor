import { Client, Connection } from '@temporalio/client'
import {
  conductorWorkflow,
  gateDecisionSignal,
  type ConductorWorkflowInput,
  type GateDecision,
} from './workflows/conductor-workflow.js'

export interface ClientConfig {
  address?: string
  namespace?: string
  taskQueue?: string
}

export async function createConductorClient(config: ClientConfig = {}): Promise<Client> {
  const connection = await Connection.connect({
    address: config.address ?? process.env['TEMPORAL_ADDRESS'] ?? 'localhost:7233',
  })
  return new Client({
    connection,
    namespace: config.namespace ?? process.env['TEMPORAL_NAMESPACE'] ?? 'default',
  })
}

export async function startConductorRun(
  client: Client,
  input: ConductorWorkflowInput,
  taskQueue?: string,
): Promise<string> {
  await client.workflow.start(conductorWorkflow, {
    args: [input],
    taskQueue: taskQueue ?? process.env['CONDUCTOR_TASK_QUEUE'] ?? 'conductor',
    workflowId: input.runId,
  })
  return input.runId
}

export async function signalGateDecision(
  client: Client,
  runId: string,
  stageId: string,
  decision: GateDecision,
): Promise<void> {
  const handle = client.workflow.getHandle(runId)
  await handle.signal(gateDecisionSignal, stageId, decision)
}
