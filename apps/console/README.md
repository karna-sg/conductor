# @conductor/console

> Conductor read-side UI. Lists runs, drills into stages, renders full LLM transcripts.

Plan ticket **P1-9**.

Reads directly from the trace-store filesystem via `@conductor/trace-store`. Set `CONDUCTOR_TRACE_ROOT` to the same directory the scheduler writes to (default `/tmp/conductor-traces`).

## Run

```bash
CONDUCTOR_TRACE_ROOT=/tmp/conductor-traces \
  pnpm --filter @conductor/console dev
# UI on http://localhost:4820/
```

## Pages

| Path | Purpose |
|---|---|
| `/` | Landing |
| `/runs` | All runs (newest first) |
| `/runs/[runId]` | Run detail — metadata + stage list |
| `/runs/[runId]/[stageId]` | Stage detail — full per-event transcript |

## Status

Phase-1 — minimal SSR pages, no client JS, no auth. Phase 2 adds:
- Pending-gate list with deep-link to `apps/approval-broker`
- Live-tailing of in-progress stages
- Per-stage cost / token attribution
- Two-run diff (plan §23.1 P3-6)
- SSO + RBAC (P3-1, P3-2)

Phase 3 evolves into the full multi-tenant SaaS console.
