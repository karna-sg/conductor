# @conductor/scheduler

> Conductor Temporal worker. Hosts `conductorWorkflow` + `runStageActivity`.

Plan ticket **P1-4**. This app receives workflow runs from the Trigger Router (P2-3) or the ingest webhook (P1-5) and drives each through the stage DAG, with human gates handled via Temporal signals.

## Architecture

- **`src/workflows/conductor-workflow.ts`** — the durable workflow. Runs in Temporal's deterministic sandbox. Only pure JS + activity proxies + `condition` / `sleep` / signals.
- **`src/activities/run-stage.ts`** — the heavyweight activity. Invokes `runStage()` from `@conductor/agent-runtime`, streams events into `@conductor/trace-store`.
- **`src/worker.ts`** — bootstraps the Temporal worker with both the workflows and the activities registered.
- **`src/client.ts`** — helper functions for starting a run and signalling gate decisions (consumed by ingest + approval-broker).
- **`src/bin.ts`** — executable entry: `conductor-scheduler`.

## Running locally

1. Start Temporal and friends: `cd ../../infra/docker && docker compose up -d`.
2. Install: `pnpm install` at the repo root.
3. Build + start: `pnpm --filter @conductor/scheduler build && pnpm --filter @conductor/scheduler start`.

Worker connects to `TEMPORAL_ADDRESS` (default `localhost:7233`), namespace `TEMPORAL_NAMESPACE` (default `default`), task queue `CONDUCTOR_TASK_QUEUE` (default `conductor`).

## Starting a run programmatically

```ts
import { createConductorClient, startConductorRun } from '@conductor/scheduler'
import { validateWorkflow, parseWorkflowYaml } from '@conductor/workflow-schema'

const client = await createConductorClient()
const parsed = parseWorkflowYaml(yamlSource)
const v = validateWorkflow(parsed)
if (!v.ok) throw new Error('invalid workflow')

await startConductorRun(client, {
  runId: crypto.randomUUID(),
  workflow: v.value,
  inputs: { incident_id: 'INC-1', service: 'payments', severity: 'SEV1' },
  triggeredBy: { type: 'event', source: 'pagerduty' },
})
```

## Gate signals

Workflows wait for a gate decision via Temporal signal `conductor.gate.decision`:

```ts
import { signalGateDecision } from '@conductor/scheduler'

await signalGateDecision(client, runId, 'mitigate', {
  action: 'approve',
  approvedBy: 'alice@example.com',
  reason: 'verified in staging',
})
```

## Status

Hooked to the current `runStage` stub, so every real run fails with `UnimplementedError` until plan P0-2/P0-4 land. The Temporal durability, signalling, DAG traversal, and trace-store integration are all live.
