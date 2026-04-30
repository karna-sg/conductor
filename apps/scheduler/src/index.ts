// Public client + signal API. Safe to import from any process (Node, Next.js
// server components, etc.) — does NOT pull in @temporalio/worker or its native
// SWC dependencies.
export {
  createConductorClient,
  signalGateDecision,
  startConductorRun,
} from './client.js'
export type { ClientConfig } from './client.js'

// Type-only re-exports of workflow input/output shapes — pure types, no runtime.
export type {
  ConductorWorkflowInput,
  ConductorWorkflowResult,
  GateDecision,
  StageRunResult,
  StageRunStatus,
} from './workflows/conductor-workflow.js'

export type { RunStageActivityInput, RunStageActivityResult } from './activities/index.js'

// NOTE: `startWorker`, `conductorWorkflow`, `gateDecisionSignal`, and
// `runStageActivity` (the value, not the type) are intentionally NOT exported
// here. The worker process imports them from their concrete modules
// (`./worker.js`, `./workflows/...`, `./activities/...`). Keeping them out of
// the public barrel prevents Next.js consumers from accidentally bundling
// @temporalio/worker.
