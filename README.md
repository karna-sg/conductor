# Conductor

> AI-driven workflow orchestration platform built on the Claude Code agent runtime.

Conductor turns one-shot agent sessions into versioned, event-driven, composable workflows that handle end-to-end software-engineering work — incidents, releases, security response, architecture review, ops, on-call, customer escalations, compliance.

## Documentation

- 🟢 **Start here:** [`docs/user-guide.md`](./docs/user-guide.md) — setup, concepts, authoring, operating, **10 worked use cases**, troubleshooting.
- 📣 **Pitch + competitive positioning** — [`docs/pitch.md`](./docs/pitch.md) — pitch + deep Gumloop comparison + ICP + GTM + pricing + moat + roadmap + traction + risks.
- **Architecture + implementation plan** — [`docs/architecture-and-implementation-plan.md`](./docs/architecture-and-implementation-plan.md)

## Status

Phases 1 and 2 (event-driven pipeline + memory) are feature-complete in skeleton form (see `docs/architecture-and-implementation-plan.md` §20–§22). Blockers to a real end-to-end run are external (legal sign-off on vendoring + `pnpm install`); every Conductor-authored module has shipped.

### What exists today

| Module | Plan ticket | Status |
|---|---|---|
| `packages/agent-runtime` | P0-4 | Stubbed `runStage()` + full public type surface (StageOptions, StageEvent, AgentProfile, 27 HookEvent values) |
| `packages/workflow-schema` | P1-1, P1-2 | Zod schemas for `conductor/v1` + structural validator (uniqueness, dep reachability, cycle detection) + YAML loader |
| `packages/trace-store` | P1-8 | TraceStore interface + FilesystemStore + TraceWriter + TraceReader |
| `packages/event-bus` | P2-1 | EventBus interface + InMemoryEventBus + NATS JetStream impl |
| `packages/triggers` | P2-2 | NormalizedEvent + matchWorkflowsForEvent + config loader (shared by ingest + trigger-router) |
| `packages/memory-mgr` | P2-4..P2-7 | FilesystemMemoryStore (markdown+frontmatter) + relevance scorer + runtime-compatible MemoryHandle |
| `packages/testing` | P0-5, P0-6 | MockMcpServer (stdio) + MockLlmServer (HTTP/SSE) + `createMockRunStage` |
| `apps/cli` | P1-2, P1-3 | `conductor validate` + `conductor dry-run --mock` |
| `apps/scheduler` | P1-4 | Temporal worker with `conductorWorkflow` + `runStageActivity` + gate-decision signal handling |
| `apps/ingest` | P2-2 | Fastify webhook receiver — normalizes + publishes `EventEnvelope<NormalizedEvent>` to NATS |
| `apps/trigger-router` | P2-3 | NATS subscriber — matches events to trigger rules, validates workflow YAMLs, starts Temporal |
| `apps/approval-broker` | P1-7 | Next.js gate UI + `POST /api/gate/[runId]/[stageId]` signaller |
| `apps/console` | P1-9 | Next.js read-side UI: run list, run detail, stage transcript |
| `plugins/sre` | P1-10 | Manifest, 4 agent profiles, mock MCP fixtures |
| `workflows-examples/` | P1-10 | `incident-triage.yaml` + `.event.json` + `.mock.json` |
| `infra/docker/` | §19 | Full local-dev stack: Temporal, NATS, Postgres, MinIO, OPA, OTel/Tempo/Prom/Loki/Grafana |
| `.github/workflows/` | §25.2 | `pr-check.yml` + `release.yml` (Changesets) |
| `Procfile.dev`, `CLAUDE.md` | — | Local-dev orchestration + repo guide for Claude Code sessions |

### What's blocked

| Item | Plan ref | Blocker |
|---|---|---|
| Real `runStage()` | P0-2 / P0-3 | Legal sign-off on vendoring decompiled Claude Code source (risk R-1) |
| End-to-end smoke test | P1-11 | `pnpm install` + Temporal up + the above |
| `git init` | day-one #2 | Apple Xcode CLT license (`sudo xcodebuild -license`) |

## Quick start (once dependencies land)

```bash
pnpm install
pnpm build
pnpm test

# bring up backing services (Temporal, NATS, Postgres, MinIO, OPA, OTel stack)
pnpm stack:up

# run all apps via Procfile.dev — install hivemind / overmind / honcho first
hivemind Procfile.dev
# or: foreman start -f Procfile.dev

# fire a synthetic event
curl -X POST http://localhost:4800/webhook/pagerduty \
  -H "Content-Type: application/json" \
  -d @workflows-examples/incident-triage.event.json
```

Or do a fully-deterministic local dry-run, no services needed:

```bash
pnpm --filter @conductor/cli exec conductor dry-run \
  workflows-examples/incident-triage.yaml \
  --mock workflows-examples/incident-triage.mock.json
```

## Layout

```
apps/
  approval-broker/    Next.js — human gate UI + signal POST endpoint
  cli/                conductor CLI — validate, dry-run
  console/            Next.js — runs list + stage transcripts
  ingest/             Fastify — webhook → normalize → publish to NATS
  trigger-router/     NATS subscriber → match → start Temporal workflow
  scheduler/          Temporal worker — ConductorWorkflow + runStageActivity
packages/
  agent-runtime/      Forked Claude Code harness (stubbed runStage)
  event-bus/          NATS JetStream + in-memory EventBus
  triggers/           Shared NormalizedEvent + rule matcher + config loader
  memory-mgr/         Markdown/frontmatter memory store + relevance + runtime handle
  testing/            mock-mcp + mock-llm + mock-runstage
  trace-store/        JSONL trace persistence
  workflow-schema/    Zod schemas + validator + YAML loader
plugins/
  sre/                Reference plugin (mock fixtures + 4 agent profiles)
workflows-examples/   incident-triage.{yaml,event.json,mock.json}
infra/
  docker/             docker-compose for the local-dev stack
  helm/ · terraform/  (planned — Phase 3)
docs/                 Architecture + implementation plan
tests/                e2e · load · chaos (planned)
CLAUDE.md             Repo guide for Claude Code sessions
Procfile.dev          Multi-app dev runner (foreman/hivemind/overmind compatible)
```

## Stack

TypeScript (Node 20+) · Temporal · NATS JetStream · Git-backed memory · Full transcript traces · Mocked-LLM dry-run.

See plan §1.1 for the rationale behind every choice.

## Six core abstractions

| Noun | Definition |
|---|---|
| **Workflow** | Versioned DAG of stages (YAML) |
| **Trigger** | Predicate that starts a run (cron / webhook / event / manual / chain) |
| **Stage** | A DAG node = one scoped agent invocation |
| **Gate** | Pre-execution blocker (human approval, policy, plan-mode, dry-run) |
| **Agent Profile** | Reusable specialist persona (SRE, Reviewer, Communicator…) |
| **Memory** | Typed, scoped, promotable knowledge (workflow / team / service / org / user) |

## Contributing

See `docs/` (expanding through Phase 3). Individual packages each keep their own `README.md`.

## License

TBD.
