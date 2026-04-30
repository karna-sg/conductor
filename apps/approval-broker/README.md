# @conductor/approval-broker

> Minimal Next.js 14 app implementing the human-gated approval flow for Conductor workflow stages.

Plan ticket **P1-7**.

When the scheduler reaches a stage with a `plan_mode` (or `approval`) gate, it pauses on a Temporal signal. The approval broker provides:

1. A web page at `/gate/<runId>/<stageId>` where a reviewer can approve / reject.
2. An API endpoint `POST /api/gate/<runId>/<stageId>` that the page (or any other surface — Slack button, email link, CLI) hits to deliver the decision.
3. Health probe at `/api/health`.

Both endpoints connect to Temporal via `@conductor/scheduler`'s `signalGateDecision`.

## Run

```bash
TEMPORAL_ADDRESS=localhost:7233 \
  pnpm --filter @conductor/approval-broker dev
# UI on http://localhost:4810/
```

Production build:

```bash
pnpm --filter @conductor/approval-broker build
pnpm --filter @conductor/approval-broker start
```

## Phase-2 additions

- Pending-gate listing (consumed from a registry / Temporal visibility query).
- Slack interactive-message integration (currently the same API endpoint serves Slack action callbacks too).
- Quorum / multi-approver gates.
- Audit log of every decision (writes to trace store).
