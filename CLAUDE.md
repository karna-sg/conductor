# Conductor — repository guide for Claude Code sessions

Read this file before doing any code-spanning work. It's the fastest way to orient.

## What this repo is

Conductor is an **AI-driven workflow orchestration platform**. Workflows are versioned YAML; events trigger runs; stages execute as scoped AI agent invocations on top of a forked Claude Code agent runtime; humans gate decisions.

The full architecture and implementation plan are in `docs/architecture-and-implementation-plan.md` (Part I architecture, Part II implementation plan). Read §1.1 for the locked stack decisions.

## Stack

TypeScript (Node 20+) · pnpm workspaces + TurboRepo · Temporal · NATS JetStream · Git-backed memory · Vitest · Next.js 14 (consoles).

## The six core abstractions

| Noun | Definition |
|---|---|
| Workflow | Versioned DAG of stages (YAML, `apiVersion: conductor/v1`) |
| Trigger | Predicate that starts a run (event / cron / manual / chain) |
| Stage | A DAG node = one scoped agent invocation |
| Gate | Pre-execution blocker (plan_mode / approval / policy / quorum / dry_run) |
| Agent Profile | Reusable specialist persona |
| Memory | Typed (user / feedback / project / reference) scoped persistent knowledge |

## Where things live

```
apps/                                    Runnable services
├── ingest/             P2-2  Webhook → normalize → publish to NATS
├── trigger-router/     P2-3  NATS → match rules → start Temporal workflow
├── scheduler/          P1-4  Temporal worker — ConductorWorkflow + runStageActivity
├── approval-broker/    P1-7  Next.js — gate UI + signal POST
├── console/            P1-9  Next.js — runs list + stage transcripts
└── cli/                P1-2  conductor validate · dry-run

packages/                                Libraries (workspace packages)
├── agent-runtime/      P0-4  Forked Claude Code harness — runStage() (stub today)
├── workflow-schema/    P1-1  Zod schemas + structural validator + YAML loader
├── trace-store/        P1-8  TraceStore + FilesystemStore + writer/reader (JSONL events)
├── event-bus/          P2-1  EventBus interface + NATS JetStream + InMemory
├── triggers/           P2-2  NormalizedEvent + matchWorkflowsForEvent + config loader
├── memory-mgr/         P2-4..7 Filesystem memory store + relevance + runtime handle
└── testing/            P0-5/6 mock-mcp + mock-llm + createMockRunStage

plugins/sre/                             Reference plugin: agents, mock MCP fixtures, manifest
workflows-examples/                      incident-triage.{yaml,event.json,mock.json}
infra/docker/                            docker-compose: Temporal · NATS · Postgres · MinIO · OPA · OTel
docs/                                    architecture-and-implementation-plan.md (the plan)
.github/workflows/                       pr-check.yml · release.yml
```

## Architectural invariants — DO NOT BREAK

1. **`apps/*` may import only from `packages/*`.** `packages/*` may NOT import from `apps/*`. Enforced via ESLint `import/no-restricted-paths` in `eslint.config.js`.
2. **`packages/agent-runtime` has zero Conductor-specific imports.** It must remain embeddable standalone.
3. **`apps/scheduler/src/workflows/*.ts` runs in Temporal's deterministic sandbox.** No file I/O, no `Date.now()`, no `Math.random()`, no node built-ins beyond pure-JS modules. Activities (in `apps/scheduler/src/activities/*.ts`) are where I/O happens.
4. **Plugin manifests live in `plugins/<name>/manifest.yaml`** and follow the shape documented in `plugins/sre/manifest.yaml`.
5. **Memory files** are markdown with YAML frontmatter (`name`, `description`, `type`, optional `scope`+`tags`). One memory per file. Type ∈ `user|feedback|project|reference`.

## What's blocked

| Blocker | Affects |
|---|---|
| Legal sign-off on vendoring decompiled Claude Code source (plan R-1) | `runStage()` real impl — `packages/agent-runtime/src/vendored/` is empty pending this |
| Apple Xcode CLT license (`sudo xcodebuild -license`) | `git init` for the repo |
| `pnpm install` not yet run | Anything that actually executes (CI, dry-run --live, the apps) |

## Common operations

**Validate a workflow:**

```bash
pnpm --filter @conductor/cli exec conductor validate <path/to/workflow.yaml>
```

**Dry-run with mocked transcripts:**

```bash
pnpm --filter @conductor/cli exec conductor dry-run \
  workflows-examples/incident-triage.yaml \
  --mock workflows-examples/incident-triage.mock.json
```

**Bring up the local stack:**

```bash
cd infra/docker && docker compose up -d
```

**Run all apps in dev mode:**

```bash
pnpm dev:all                # uses Procfile.dev (see below)
```

## When you add a new package

1. `mkdir packages/<name>/{src,tests/unit}`.
2. Copy `package.json` + `tsconfig.json` + `vitest.config.ts` from a sibling (e.g. `packages/trace-store/`).
3. Add `README.md` documenting purpose and surface.
4. Reference it from consumers via `"@conductor/<name>": "workspace:*"` in their `package.json`.

## When you add a new app

Same as a package, plus:
1. Pick a port not already in use (4800 ingest, 4810 approval-broker, 4820 console, 7233 Temporal, 4222 NATS).
2. Add it to `Procfile.dev`.
3. Document env vars in the app's README.

## Testing

- Unit tests: `pnpm --filter <name> test` (uses Vitest).
- Cross-package: `pnpm test` at the root (TurboRepo orchestrates).
- Coverage targets: packages ≥ 80%, apps ≥ 60% (plan §25.1).

## Who to ask before destructive moves

- Schema changes to `conductor/v1` → coordinate; this is the user-facing contract.
- Memory file format changes → coordinate; impacts every existing memory.
- Plugin manifest format changes → coordinate; impacts every plugin.
- Permission rule grammar → cautious; users author these.

## What to read after this file

1. `docs/architecture-and-implementation-plan.md` — full architecture + roadmap.
2. `README.md` — current build status table.
3. The app or package README you're touching.
