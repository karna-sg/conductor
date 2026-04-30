# Conductor — User Guide

> A workflow orchestration platform where every stage is an AI agent. You author workflows in YAML, events trigger them, agents execute them inside a Claude-Code-derived runtime, humans approve at gates, traces are persistent.

This guide walks through:
1. What Conductor is and isn't.
2. The six core abstractions.
3. A 10-minute setup that ends with a real LLM-driven workflow run.
4. How to author your own workflows and plugins.
5. How to operate the platform in dev.
6. **Ten worked use cases** with complete workflow YAML — the meat of this guide.
7. Troubleshooting + roadmap.

---

## 1. What is Conductor?

Conductor turns one-shot AI prompts into **versioned, event-driven, composable workflows** that handle end-to-end software-engineering work — incidents, releases, security responses, architecture reviews, ops, on-call, customer escalations, compliance, anything where the work is "look at signals, decide, act, communicate, record."

A Conductor workflow is a YAML file. A run is started by an event (webhook, cron, manual). Each stage is one scoped AI agent invocation that may call MCP-server tools (DataDog, Slack, GitHub, Kubernetes…). Stages can pause for human approval. Every event is persisted. Memory accumulates across runs and can be promoted from narrow scopes to broader ones.

### What Conductor is not

- **Not a code generator.** It can include code-gen stages, but the platform is broader — most use cases don't write code.
- **Not a chatbot.** No interactive REPL. Workflows are unattended (with optional human-in-the-loop gates).
- **Not a single-vendor LLM tool.** The runtime currently uses OpenAI but the abstraction is provider-agnostic.

---

## 2. The mental model

Six nouns are the entire user-facing model.

| Noun | Definition |
|---|---|
| **Workflow** | A versioned DAG of stages authored as YAML. Lives in your repo. |
| **Trigger** | A predicate that starts a run: cron / webhook / event / manual / chain-from-workflow. |
| **Stage** | A DAG node = one scoped agent invocation with tools, memory, model, effort, isolation, timeout, gate. |
| **Gate** | A pre-execution blocker: plan-mode approval / policy check / human approval / dry-run / quorum / SLA breaker. |
| **Agent Profile** | A reusable specialist persona (SRE, Reviewer, Communicator…) — system prompt + default model + tool allowlist. |
| **Memory** | Typed (`user/feedback/project/reference`), scoped (`workflow/team/service/org/user`) markdown entries the agent reads on every turn and may write back. |

### Lifecycle of a run

```
event source                   ┌─ ingest ─→ NATS ─→ trigger-router ─→ Temporal
(PagerDuty, GitHub,    ─────→  │
 cron, Slack mention,           └─ if matched: validate workflow YAML, start run
 manual button)
                                                        ↓
                              ┌──── conductorWorkflow walks the DAG ────┐
                              ↓                                          ↓
                    runStageActivity(stage)                        gate (plan_mode)
                    │                                              ↓
                    ├─ load agent profile + tools from plugins     wait for signal
                    ├─ stream OpenAI chat completion                ↓ (Slack button /
                    ├─ on tool_call → MCP server (stdio JSON-RPC)   web /api/gate)
                    ├─ persist every event to trace store           ↓
                    ↓                                          (resume or reject)
                    StageEvent[] + StageResult
                    │
                    ↓
                    next stage or workflow result
```

---

## 3. Get started in 10 minutes

### 3.1 Prerequisites

- macOS or Linux
- Node 20+ (we use 22)
- pnpm 9+ (`corepack enable && corepack prepare pnpm@9.15.0 --activate`)
- Docker Desktop (or any Docker-compatible runtime)
- An OpenAI API key with access to at least `gpt-4o-mini`

### 3.2 Install

```bash
git clone <your-conductor-fork>.git conductor
cd conductor
pnpm install
pnpm build
```

`pnpm build` compiles all 15 workspace packages (~30s on a warm cache).

### 3.3 Bring up the local stack

```bash
pnpm stack:up         # docker compose: Temporal · NATS · Postgres · MinIO · …
```

This brings up Temporal (port 7233, UI on 8233), NATS JetStream (4222), Postgres (5432), MinIO (9000), and the observability stack (Tempo, Prometheus, Grafana, Loki). Wait ~30s for Temporal to be ready (`tctl namespace describe default` should respond).

### 3.4 Configure your OpenAI key

Create `.env.local` at the repo root (already gitignored):

```bash
cat > .env.local <<'EOF'
OPENAI_API_KEY=sk-...

# Default model mapping for workflow YAML's `model: opus|sonnet|haiku` enum.
CONDUCTOR_MODEL_OPUS=gpt-4o
CONDUCTOR_MODEL_SONNET=gpt-4o
CONDUCTOR_MODEL_HAIKU=gpt-4o-mini

# Per-stage safety caps.
CONDUCTOR_STAGE_MAX_TOOL_ROUNDS=30
CONDUCTOR_STAGE_MAX_INPUT_TOKENS=100000
EOF
```

`apps/scheduler` and `apps/cli` auto-load this file via `process.loadEnvFile`.

### 3.5 Validate + dry-run a workflow (no LLM cost)

```bash
# Validate the example workflow against the conductor/v1 schema.
pnpm --filter @conductor/cli exec conductor validate \
  workflows-examples/incident-triage.yaml

# Dry-run end-to-end against a recorded fixture (no API calls).
pnpm --filter @conductor/cli exec conductor dry-run \
  workflows-examples/incident-triage.yaml \
  --mock workflows-examples/incident-triage.mock.json
```

You should see all 5 stages execute deterministically with token-usage attribution.

### 3.6 Run a real workflow

```bash
# Terminal 1 — Temporal worker
pnpm --filter @conductor/scheduler start

# Terminal 2 — webhook ingest
pnpm --filter @conductor/ingest start

# Terminal 3 — NATS subscriber + Temporal starter
pnpm --filter @conductor/trigger-router start

# Terminal 4 — read-side UI (run list, stage transcripts)
pnpm --filter @conductor/console dev
# open http://localhost:4820

# Terminal 5 — gate approval broker
pnpm --filter @conductor/approval-broker dev
# open http://localhost:4810

# Terminal 6 — fire a synthetic PagerDuty webhook
curl -X POST http://localhost:4800/webhook/pagerduty \
  -H "Content-Type: application/json" \
  -d @workflows-examples/incident-triage.event.json
```

Or, all at once:

```bash
hivemind Procfile.dev    # brew install hivemind
```

A real workflow run starts. The first two stages call GPT-4o; the third pauses at a `plan_mode` gate. Open `http://localhost:4810/gate/<runId>/mitigate`, approve, and the workflow continues.

### 3.7 Inspect in the console

`http://localhost:4820/runs` — every run, every stage, every event, with token + cost attribution and full LLM transcripts.

---

## 4. Authoring workflows

A workflow is a YAML file shaped like Kubernetes resources, validated by Zod, and stored in your repo. The canonical example is `workflows-examples/incident-triage.yaml`.

### 4.1 The shape

```yaml
apiVersion: conductor/v1                # required, literal
kind: Workflow                          # required, literal
metadata:
  name: my-workflow                     # snake/kebab identifier
  version: 1.0.0                        # semver
  owners: ["@team/sre"]
  description: One-line summary.

triggers:                               # one or more; any fires the workflow
  - type: event
    source: pagerduty                   # ingest webhook source
    filter: 'event.payload.severity === "SEV1"'   # JS expression, optional
  - type: cron
    schedule: "0 9 * * 1"               # 5-field cron
  - type: manual                        # human-fired
  - type: chain                         # fired by another workflow's success
    from: parent-workflow

inputs:                                 # typed parameters supplied at trigger time
  service:    { type: string, required: true }
  severity:   { type: enum, values: [SEV1, SEV2, SEV3] }
  threshold:  { type: number, default: 0.5 }

uses:                                   # plugin dependencies, semver-pinned
  - plugin: conductor-plugin-sre@^0
  - plugin: conductor-plugin-comms@^0

memory:                                 # what memory scopes this workflow reads + writes
  read:  [team:sre, service:{{inputs.service}}, workflow:my-workflow]
  write: [workflow:my-workflow]

policy:                                 # outer envelope; intersected with stage.tools + plugin defaults
  envelope:
    allow: ["datadog.*", "slack.send", "kubectl.readonly.*"]
    deny:  ["kubectl.delete.*"]

stages:                                 # the DAG (topological order inferred from depends_on)
  - id: gather                          # snake_case identifier, unique
    agent: sre.triager                  # references an agent profile in a loaded plugin
    model: sonnet                       # opus | sonnet | haiku  (overrides agent default)
    effort: medium                      # low | medium | high | max
    readonly: true                      # hint for parallelism + permission classifier
    timeout: 120s                       # ms / s / m / h / d
    tools:                              # patterns expanded against plugin tools
      - "datadog.query"
      - "kubectl.readonly.*"
    outputs:                            # output schema (informational; agent-produced)
      signals: object
      timeline: list

  - id: hypothesize
    depends_on: [gather]                # other stage ids; defines the DAG edge
    agent: sre.debugger
    model: opus
    effort: max

  - id: mitigate
    depends_on: [hypothesize]
    gate:                               # blocks until the gate passes
      type: plan_mode                   # plan_mode | approval | policy_check | dry_run | quorum
      approvers: "oncall:sre"           # who can approve
      deadline: 5m                      # auto-fail if not approved in time
      auto_approve_if: "inputs.severity == 'SEV3' && hypothesize.confidence > 0.9"
    agent: sre.mitigator
    isolation: worktree                 # worktree | none — gives this stage its own git branch
    sla:                                # if it overruns
      max_duration: 10m
      on_breach: escalate_human         # escalate_human | fail | continue_warn
    retry:                              # only for non-gated stages
      max: 2
      backoff: exponential
      initial_delay: 30s

  - id: communicate
    depends_on: [mitigate]
    parallel: true                      # may run in parallel with sibling depends_on
    agent: comms.writer

  - id: postmortem
    depends_on: [communicate]
    agent: sre.postmortem
    hooks:                              # fire-and-forget side effects on stage events
      on_complete:
        - type: http
          url: "https://example.com/postmortem-webhook"

on_failure:                             # if any stage fails (and isn't recovered by retry)
  - type: agent
    agent: comms.escalator
    prompt: "Escalate failed run to humans."
```

### 4.2 Stages, dependencies, parallelism

- Each stage has a unique `id`. The DAG is inferred from `depends_on`.
- Stages without dependencies run first (topological order). Independent stages can run in parallel if `parallel: true`.
- Output of stage `gather` is available to downstream stages as `upstream.gather` in their system prompt and as `{{stage.gather.outputs.x}}` in template substitutions.

### 4.3 Triggers

| Type | Fires when |
|---|---|
| `event` | An event matching `source` + optional `filter` lands on the ingest webhook. |
| `cron` | The cron schedule hits (Temporal cron schedule). |
| `manual` | A human clicks "run" in the console (or POSTs to `/runs/start`). |
| `chain` | Another workflow named in `from` finishes (success/failure controlled by `on:`). |

Filter expressions are plain JavaScript with `event` and `payload` in scope. Operator-authored only; do not pass user-controlled strings into a `filter`.

### 4.4 Gates

Five gate types:

| Type | Semantics |
|---|---|
| `plan_mode` | Agent produces a plan, posts it for review, blocks until `approve`/`reject` signal. Optional `auto_approve_if` expression skips the human for low-risk cases. |
| `approval` | Same UX as plan_mode but no plan-text expectation — generic approve/reject. |
| `policy_check` | Evaluates a named policy rule (Phase-3 OPA integration). |
| `dry_run` | Stage runs in dry-run mode (mutating tools replaced with logging stubs). |
| `quorum` | Multiple approvers; configurable `n_of_m`. |

A gate that times out (`deadline`) records the stage as `timed_out` and the run as `failed` (no retry; the run is over).

### 4.5 Memory scopes

```
user:<id>           # individual user (e.g. user:alice@example.com)
team:<name>         # e.g. team:sre, team:platform
service:<name>      # e.g. service:payments
workflow:<name>     # e.g. workflow:incident-triage
org:global          # everyone in the org
run:<runId>         # ephemeral scratchpad — destroyed at run end
```

Reads cascade: a stage with `memory.read: [team:sre, service:payments]` sees memory entries from both scopes (plus `org:global` always). Writes happen at the narrowest scope you specify.

### 4.6 Validation + dry-run

```bash
# Schema + structural checks (no LLM cost)
conductor validate workflows-examples/incident-triage.yaml

# Determined replay against a fixture (no LLM cost)
conductor dry-run workflows-examples/incident-triage.yaml \
  --mock workflows-examples/incident-triage.mock.json

# Real LLM call against the live agent runtime + plugin MCPs
conductor dry-run workflows-examples/incident-triage.yaml --live
```

Validation runs in CI on every PR. Dry-run with `--mock` is the standard CI gate.

---

## 5. Authoring plugins

A plugin packages MCP servers + agent profiles + workflows + permission defaults under a single directory.

### 5.1 Layout

```
plugins/<name>/
├── manifest.yaml              # entry point — name, mcpServers, agents, …
├── agents/
│   ├── triager.md             # YAML frontmatter + role markdown
│   └── …
└── fixtures/                  # optional MCP fixture data (for mock servers)
```

### 5.2 manifest.yaml

```yaml
name: conductor-plugin-sre
version: 0.1.0
description: SRE tooling — DataDog, Sentry, k8s diagnostics, deploys.

mcpServers:
  datadog:
    type: stdio
    command: node                                     # or any executable on PATH
    args:
      - ../../packages/testing/dist/mock-mcp/bin.js   # path resolved relative to manifest.yaml
      - ./fixtures/datadog.json
  sentry:
    type: stdio
    command: node
    args: [../../packages/testing/dist/mock-mcp/bin.js, ./fixtures/sentry.json]

agents:
  - ./agents/triager.md
  - ./agents/debugger.md

workflows:
  - ../../workflows-examples/incident-triage.yaml

permissionDefaults:
  deny:
    - "kubectl(delete namespace *)"
    - "deploy.production.*"
```

### 5.3 Agent profiles

```markdown
---
name: sre.triager                         # global identifier; referenced by workflows as agent: sre.triager
description: Gathers signals from observability tools when an incident fires
model: sonnet                              # default model (workflow stage may override)
effort: medium                             # default effort
allowed-tools:                             # advisory; final allowlist = profile ∩ stage.tools ∩ workflow envelope
  - datadog.query
  - sentry.search
  - kubectl.readonly.*
---

# Role

You are an SRE on call. An incident has just fired. Your sole job is to gather a high-signal,
structured snapshot of system state so the next stage (the debugger) has solid ground.

## You will be told (in your system prompt under "Workflow inputs")
- inputs.incident_id
- inputs.service
- inputs.severity

## You must produce (as your final assistant message)

```json
{
  "signals": { "p99_ms": <n>, "error_rate": <n>, "top_issue": <s>, "recent_deploy": {…} },
  "timeline": [ { "t": <relative-time>, "event": <s> }, … ]
}
```

## Heuristics

- Pull the **last 30 minutes** of error rate, latency, traffic from DataDog.
- Search Sentry for the top unhandled exception in that window.
- Use **read-only** k8s queries — never change cluster state.

## Don't

- Don't speculate on root cause — that's the next stage's job.
- Don't take any mitigating action.
```

The body becomes the LLM's system prompt. The frontmatter governs defaults the workflow YAML can override.

### 5.4 MCP servers

Conductor's runtime speaks newline-delimited JSON-RPC over stdio (the MCP standard). Any spec-compliant MCP server works — local stdio commands, NPM packages, custom binaries.

For development, ship `mock-mcp` fixtures (JSON files describing tools + canned responses) so workflows are testable without external services.

### 5.5 Where to find / build real MCP servers

- The official MCP server registry at [modelcontextprotocol.io](https://modelcontextprotocol.io)
- Community packages on npm under `@modelcontextprotocol/*`
- Build your own: `@modelcontextprotocol/sdk` provides a 30-line scaffold

---

## 6. Operating Conductor

### 6.1 The apps

| App | Purpose | Default port |
|---|---|---|
| `apps/ingest` | HTTP webhook receiver. Normalizes events, publishes on NATS. | 4800 |
| `apps/trigger-router` | NATS subscriber. Matches events to trigger rules, starts Temporal workflows. | — |
| `apps/scheduler` | Temporal worker. Hosts `conductorWorkflow` + `runStageActivity`. | — |
| `apps/approval-broker` | Next.js. Per-gate approval UI + signal POST. | 4810 |
| `apps/console` | Next.js. Read-side UI: run list, stage transcripts. | 4820 |
| `apps/cli` | Dev CLI: `validate`, `dry-run`. | — |

### 6.2 Local dev

`Procfile.dev` at the repo root lists every app. With `hivemind` (or `foreman`/`overmind`) installed:

```bash
pnpm stack:up        # docker compose: Temporal, NATS, Postgres, MinIO, …
hivemind Procfile.dev
```

All five apps watch-rebuild on TS changes.

### 6.3 Triggering a workflow

```bash
# Via webhook (ingest → NATS → trigger-router → Temporal)
curl -X POST http://localhost:4800/webhook/pagerduty \
  -H "Content-Type: application/json" \
  -d @path/to/event.json

# Via cron (defined in workflow YAML, scheduled in Temporal)
# automatic — no human action

# Via console "Run" button (planned — uses the same Temporal client API)
```

### 6.4 Approving gates

When a stage with a gate is reached, the workflow pauses on a Temporal signal. The approval URL pattern is:

```
http://localhost:4810/gate/<runId>/<stageId>
```

The page renders an Approve / Reject form with optional reason + approver fields. Hitting the API directly:

```bash
curl -X POST http://localhost:4810/api/gate/<runId>/<stageId> \
  -H "Content-Type: application/json" \
  -d '{"action":"approve","approvedBy":"alice@example.com","reason":"verified in staging"}'
```

The handler signals Temporal, the workflow resumes immediately.

### 6.5 Inspecting traces

`http://localhost:4820/runs` — every run, sortable by start time, with status badges. Drill into a run for stage-by-stage timeline + token usage. Drill into a stage for the full LLM transcript (every text delta, every tool call, every memory write).

The trace store is a filesystem layout under `CONDUCTOR_TRACE_ROOT` (default `/tmp/conductor-traces`):

```
runs/<runId>/metadata.json
runs/<runId>/stages/<stageId>/metadata.json
runs/<runId>/stages/<stageId>/events.jsonl
```

JSONL events are appended in real time; the console can tail them for live progress (planned).

---

## 7. CLI reference

### `conductor validate <file>`

Schema check + structural check (unique stage ids, dep reachability, no cycles). Exits 1 on any error with line:column-ish path.

### `conductor dry-run <file> --mock <fixture>`

Walks the DAG. For each stage, replays `<fixture>`'s recorded transcript instead of calling the real LLM. Fully deterministic. Use in CI.

### `conductor dry-run <file> --live`

Walks the DAG with the **real** OpenAI runtime + plugin MCP servers. Useful for spot-checking a workflow change before publishing.

### `conductor dry-run <file> --record --out <fixture>` *(planned)*

Captures a `--live` run's transcript into a fixture file for later `--mock` replay.

---

## 8. Use cases

Each example is a complete workflow YAML you can drop into `.conductor/workflows/`. Most assume you've authored or installed the relevant plugin (`comms`, `release`, `dependencies`, etc.) — the YAML shape is the focus.

> Looking for a wider net? See [`workflow-catalog.md`](./workflow-catalog.md) — **70 workflows across 12 engineering categories** (incident · reliability · release · code · security · support · cost · planning · comms · quality · data · knowledge). The catalog has briefer descriptions; the 10 below are the ones with full YAML and worked stage breakdowns.

### 8.1 Incident triage (PagerDuty SEV1/SEV2)

**When**: PagerDuty fires for a high-priority incident.
**Why**: cuts MTTR. Triager + debugger run in seconds; mitigator only acts after a human approves.
**Output**: Slack post + draft postmortem in Confluence.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: incident-triage, version: 1.0.0, owners: ["@team/sre"] }
triggers:
  - type: event
    source: pagerduty
    filter: 'event.payload.severity === "SEV1" || event.payload.severity === "SEV2"'
inputs:
  incident_id: { type: string, required: true }
  service:     { type: string, required: true }
  severity:    { type: enum, values: [SEV1, SEV2, SEV3] }
uses:
  - plugin: conductor-plugin-sre@^0
  - plugin: conductor-plugin-comms@^0
memory:
  read:  [team:sre, service:{{inputs.service}}, workflow:incident-triage]
  write: [workflow:incident-triage]
stages:
  - id: gather
    agent: sre.triager
    readonly: true
    timeout: 120s
    tools: [datadog.query, sentry.search, kubectl.readonly.*, deploy_history.search]
    outputs: { signals: object, timeline: list }
  - id: hypothesize
    depends_on: [gather]
    agent: sre.debugger
    model: opus
    outputs: { hypotheses: list, confidence: number }
  - id: mitigate
    depends_on: [hypothesize]
    gate:
      type: plan_mode
      approvers: "oncall:sre"
      deadline: 5m
      auto_approve_if: "inputs.severity == 'SEV3' && hypothesize.confidence > 0.9"
    agent: sre.mitigator
    isolation: worktree
    tools: [kubectl.rollout.*, featureflag.toggle, deploy.rollback]
    sla: { max_duration: 10m, on_breach: escalate_human }
  - id: communicate
    depends_on: [mitigate]
    agent: comms.writer
    tools: [slack.send, statuspage.update, jira.comment]
  - id: postmortem
    depends_on: [communicate]
    agent: sre.postmortem
```

### 8.2 PR review (GitHub `opened`)

**When**: a PR is opened or marked ready-for-review.
**Why**: fast-feedback first pass — security, style, missing tests — before a human reviewer wades in.
**Output**: review comment(s) on the PR.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: pr-review, version: 1.0.0, owners: ["@team/platform"] }
triggers:
  - type: event
    source: github
    filter: 'event.eventType === "opened" || event.eventType === "ready_for_review"'
inputs:
  pr_number:  { type: number, required: true }
  repo:       { type: string, required: true }
  base_sha:   { type: string, required: true }
  head_sha:   { type: string, required: true }
uses:
  - plugin: conductor-plugin-github@^0
memory:
  read:  [team:platform, workflow:pr-review]
stages:
  - id: read_diff
    agent: gh.differ
    readonly: true
    tools: [github.pr.diff, github.pr.files]
    outputs: { diff: string, files_changed: list, hunks: object }
  - id: security_scan
    depends_on: [read_diff]
    parallel: true
    agent: review.security
    model: sonnet
    tools: [semgrep.scan]
  - id: style_review
    depends_on: [read_diff]
    parallel: true
    agent: review.style
    model: haiku
  - id: test_coverage
    depends_on: [read_diff]
    parallel: true
    agent: review.tests
    tools: [github.repo.read]
  - id: synthesize
    depends_on: [security_scan, style_review, test_coverage]
    agent: review.aggregator
    tools: [github.pr.review]
```

### 8.3 CVE response (security-advisory webhook)

**When**: a new CVE matching a service's SBOM is published.
**Why**: parallelize patch PRs across affected services; make rollout deterministic.
**Output**: one PR per affected service + a coordination Jira ticket.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: cve-response, version: 1.0.0, owners: ["@team/security"] }
triggers:
  - type: event
    source: cve-feed
    filter: 'event.payload.severity === "high" || event.payload.severity === "critical"'
inputs:
  cve_id:        { type: string, required: true }
  affected_pkg:  { type: string, required: true }
  fixed_in:      { type: string, required: true }
uses:
  - plugin: conductor-plugin-security@^0
  - plugin: conductor-plugin-github@^0
stages:
  - id: scope
    agent: sec.scanner
    readonly: true
    tools: [sbom.search, dependency.usage]
    outputs: { affected_services: list }      # e.g. ["payments", "orders", "search"]
  - id: fan_out
    depends_on: [scope]
    agent: sec.coordinator
    # `coordinator` stage spawns one child workflow per affected service.
    # `kind: coordinator` requires the coordinator extension (Phase-2 ticket P2-8).
    kind: coordinator
    spawns:
      per: scope.affected_services
      workflow: cve-response.patch-service
      inputs:
        cve_id: "{{inputs.cve_id}}"
        affected_pkg: "{{inputs.affected_pkg}}"
        fixed_in: "{{inputs.fixed_in}}"
        service: "{{item}}"
  - id: track
    depends_on: [fan_out]
    agent: sec.tracker
    tools: [jira.create, jira.link]
```

A child workflow `cve-response.patch-service` (separate file, omitted here) runs the upgrade in a worktree, runs tests, opens a PR.

### 8.4 Dependency upgrade (weekly cron)

**When**: every Monday at 9 AM.
**Why**: continuous freshness without humans triaging Dependabot noise.
**Output**: PRs for every service with passing tests; a digest if anything fails.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: dependency-upgrade, version: 1.0.0, owners: ["@team/platform"] }
triggers:
  - type: cron
    schedule: "0 9 * * 1"
uses:
  - plugin: conductor-plugin-deps@^0
  - plugin: conductor-plugin-github@^0
stages:
  - id: list_services
    agent: deps.scanner
    tools: [services.list, services.get_manifests]
    outputs: { services: list }
  - id: upgrade_each
    depends_on: [list_services]
    kind: coordinator
    spawns:
      per: list_services.services
      workflow: dependency-upgrade.per-service
      inputs: { service: "{{item}}" }
  - id: digest
    depends_on: [upgrade_each]
    agent: comms.writer
    tools: [slack.send]
```

### 8.5 Standup prep (daily cron)

**When**: every weekday at 7:30 AM.
**Why**: replace humans-reading-Jira-and-Slack-each-morning. Each engineer wakes up to a draft summary they can correct in 30s.
**Output**: per-person standup post in Slack, drafted from yesterday's git/Jira/Slack activity.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: standup-prep, version: 1.0.0, owners: ["@team/eng"] }
triggers:
  - type: cron
    schedule: "30 7 * * 1-5"
    timezone: America/Los_Angeles
uses:
  - plugin: conductor-plugin-github@^0
  - plugin: conductor-plugin-jira@^0
  - plugin: conductor-plugin-comms@^0
stages:
  - id: roster
    agent: eng.team_lookup
    readonly: true
    tools: [team.members]
    outputs: { engineers: list }
  - id: summarize_each
    depends_on: [roster]
    kind: coordinator
    spawns:
      per: roster.engineers
      workflow: standup-prep.per-person
      inputs: { engineer: "{{item}}" }
  - id: post
    depends_on: [summarize_each]
    agent: comms.writer
    tools: [slack.send]
```

### 8.6 Customer escalation triage (Zendesk)

**When**: a high-priority customer ticket is created.
**Why**: surface prior similar incidents from team memory; pull tenant-specific logs.
**Output**: internal Slack note + drafted reply (human still sends).

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: customer-escalation-triage, version: 1.0.0, owners: ["@team/support"] }
triggers:
  - type: event
    source: zendesk
    filter: 'event.payload.priority === "urgent"'
inputs:
  ticket_id:  { type: string, required: true }
  customer:   { type: string, required: true }
  tenant_id:  { type: string, required: true }
uses:
  - plugin: conductor-plugin-zendesk@^0
  - plugin: conductor-plugin-sre@^0
  - plugin: conductor-plugin-comms@^0
memory:
  read:  [team:support, service:{{inputs.tenant_id}}, workflow:customer-escalation-triage]
  write: [workflow:customer-escalation-triage]
stages:
  - id: read_ticket
    agent: support.reader
    readonly: true
    tools: [zendesk.ticket.get, zendesk.ticket.history]
  - id: tenant_diagnostics
    depends_on: [read_ticket]
    parallel: true
    agent: sre.tenant_inspector
    tools: [datadog.query, kubectl.readonly.*, postgres.query.readonly]
  - id: similar_past_incidents
    depends_on: [read_ticket]
    parallel: true
    agent: support.memory_searcher
  - id: drafts
    depends_on: [tenant_diagnostics, similar_past_incidents]
    agent: support.drafter
    tools: [slack.send, zendesk.note.create]
```

### 8.7 Cost anomaly investigation (cloud billing alert)

**When**: cloud billing detects a daily spend > 1.5× rolling average.
**Why**: name the culprit service or query before the bill closes.
**Output**: Jira ticket assigned to the owning team with the proposed fix.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: cost-anomaly-investigator, version: 1.0.0, owners: ["@team/finops"] }
triggers:
  - type: event
    source: cloud-billing
    filter: 'event.payload.percent_above_baseline > 50'
inputs:
  service_or_account: { type: string, required: true }
  date:               { type: string, required: true }
  delta_usd:          { type: number, required: true }
uses:
  - plugin: conductor-plugin-cloud@^0
  - plugin: conductor-plugin-jira@^0
stages:
  - id: cost_breakdown
    agent: finops.analyst
    tools: [aws.cost_explorer, gcp.billing, k8s.resource_usage]
    outputs: { top_costs: list, suspect_resources: list }
  - id: correlate
    depends_on: [cost_breakdown]
    agent: finops.correlator
    tools: [deploy_history.search, infra_changes.list]
    outputs: { likely_cause: string, confidence: number }
  - id: file_ticket
    depends_on: [correlate]
    agent: finops.ticket_writer
    tools: [jira.create]
```

### 8.8 Release orchestration (git tag push)

**When**: a `v*` tag is pushed.
**Why**: the canonical "many manual steps" workflow becomes one YAML.
**Output**: staged → canary → full rollout, with release notes auto-generated and posted.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: release-orchestrator, version: 1.0.0, owners: ["@team/release"] }
triggers:
  - type: event
    source: github
    filter: 'event.eventType === "create" && event.payload.ref_type === "tag" && event.payload.ref.startsWith("v")'
inputs:
  tag:  { type: string, required: true }
  repo: { type: string, required: true }
uses:
  - plugin: conductor-plugin-release@^0
  - plugin: conductor-plugin-github@^0
  - plugin: conductor-plugin-comms@^0
stages:
  - id: freeze_check
    agent: release.gatekeeper
    readonly: true
    tools: [release.freeze.status, calendar.check]
    outputs: { allowed: boolean, reason: string }
  - id: test_matrix
    depends_on: [freeze_check]
    agent: release.tester
    tools: [ci.run, ci.wait_for_results]
  - id: staging_deploy
    depends_on: [test_matrix]
    gate:
      type: approval
      approvers: "team:release"
      deadline: 30m
    agent: release.deployer
    tools: [deploy.staging]
  - id: smoke
    depends_on: [staging_deploy]
    agent: release.smoke_tester
    tools: [synthetic.run]
  - id: canary
    depends_on: [smoke]
    gate: { type: approval, approvers: "team:release", deadline: 1h }
    agent: release.deployer
    tools: [deploy.canary]
  - id: full_rollout
    depends_on: [canary]
    gate: { type: approval, approvers: "team:release", deadline: 4h }
    agent: release.deployer
    tools: [deploy.full]
  - id: notes
    depends_on: [full_rollout]
    agent: comms.release_notes_writer
    tools: [github.pr.list, jira.list, slack.send]
```

### 8.9 On-call handoff (shift change cron)

**When**: every shift change.
**Why**: the outgoing on-call doesn't have to write a handoff doc by hand.
**Output**: handoff document posted to a Slack channel.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: oncall-handoff, version: 1.0.0, owners: ["@team/sre"] }
triggers:
  - type: cron
    schedule: "0 9,17 * * *"             # 9am and 5pm daily
uses:
  - plugin: conductor-plugin-sre@^0
  - plugin: conductor-plugin-comms@^0
stages:
  - id: gather_state
    agent: sre.state_collector
    readonly: true
    tools: [pagerduty.shifts.current, pagerduty.incidents.open, alerts.list, deploy_history.search]
    outputs: { open_incidents: list, watch_items: list, recent_changes: list }
  - id: write_handoff
    depends_on: [gather_state]
    agent: sre.handoff_writer
  - id: post
    depends_on: [write_handoff]
    agent: comms.writer
    tools: [slack.send]
```

### 8.10 Compliance evidence collection (audit window)

**When**: 7 days before a scheduled audit.
**Why**: turn 3 days of an engineer pulling logs into 30 minutes of review.
**Output**: a Confluence evidence package with deploy records, access reviews, change approvals, test attestations.

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata: { name: compliance-evidence, version: 1.0.0, owners: ["@team/security"] }
triggers:
  - type: cron
    schedule: "0 8 * * 1"
    # Plus a manual trigger for ad-hoc audits.
  - type: manual
inputs:
  start_date: { type: string, required: true }
  end_date:   { type: string, required: true }
  framework:  { type: enum, values: [SOC2, ISO27001, HIPAA] }
uses:
  - plugin: conductor-plugin-security@^0
  - plugin: conductor-plugin-github@^0
stages:
  - id: collect_deploys
    parallel: true
    agent: sec.evidence_deploy
    tools: [deploy_history.range, ci.builds]
  - id: collect_access
    parallel: true
    agent: sec.evidence_access
    tools: [iam.audit, sso.audit]
  - id: collect_changes
    parallel: true
    agent: sec.evidence_changes
    tools: [github.pr.range, github.review.range]
  - id: collect_tests
    parallel: true
    agent: sec.evidence_tests
    tools: [ci.test_results.range]
  - id: synthesize
    depends_on: [collect_deploys, collect_access, collect_changes, collect_tests]
    agent: sec.evidence_writer
    tools: [confluence.create]
```

---

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `MissingApiKeyError` from a stage | `OPENAI_API_KEY` not in env when scheduler started | Check `.env.local` exists; restart scheduler. |
| `spawn conductor-mock-mcp ENOENT` | The pnpm bin link wasn't created | Use `node <path/to/bin.js>` style command in `manifest.yaml` (works without symlinks). |
| Workflow never starts after webhook | Trigger rule didn't match | `pnpm --filter @conductor/cli exec conductor validate <workflow>`; check `conductor-trigger-router.yaml` for matching rule; check NATS subject in scheduler logs. |
| Stage runs forever | Model is looping on a tool error | `CONDUCTOR_STAGE_MAX_TOOL_ROUNDS` (default 30) caps it; if reached, the stage emits a `MaxToolRoundsExceeded` error. |
| `gather` stage produces "please provide inputs" instead of working | Agent profile prompt ambiguous about input source | Edit the agent's `.md` body to say explicitly: "the inputs are in your system prompt — read them and act, do not ask the user". |
| Gate never resolves | Approver never visited the URL; deadline elapses | The stage records `timed_out` and the run fails. Re-fire the trigger or extend `gate.deadline`. |
| Console shows no runs | `CONDUCTOR_TRACE_ROOT` mismatch between scheduler and console | Both must point at the same path (default `/tmp/conductor-traces`). |
| `pnpm install` warns "Failed to create bin" | Workspace package's `dist/` not built yet | Run `pnpm build` then `pnpm install --force`. |
| Temporal `Activity failed` with `UnimplementedError` | You're on an old build with the runStage stub | `pnpm build` to recompile `@conductor/agent-runtime`. |

---

## 10. What's next

This guide covers Phase-1 + Phase-2 functionality. The roadmap (`docs/architecture-and-implementation-plan.md` Part II §22–§24) details Phase-3:

- Multi-tenancy + SSO/RBAC + OPA policy enforcement
- Plugin marketplace (signed publishes, auto-updates)
- Coordinator-stage swarms (`kind: coordinator` first-class)
- Worktree farm (k8s DaemonSet, parallel worktrees per worker)
- Trace UI v2: two-run diff, cost dashboards, replay
- Slack interactive-message gate broker
- Memory promotion automation

For the immediate next-up TODOs to make the v1 truly polished, see the "What's still blocking" tables in this guide's §3.

---

## Quick links

| Where | What |
|---|---|
| `docs/architecture-and-implementation-plan.md` | Full design + 4-phase implementation plan |
| `workflows-examples/incident-triage.yaml` | The canonical example workflow |
| `plugins/sre/` | The canonical example plugin |
| `packages/agent-runtime/src/runStage.ts` | Where the LLM streaming + tool-dispatch loop lives |
| `apps/scheduler/src/workflows/conductor-workflow.ts` | The Temporal workflow that walks the DAG |
| `apps/scheduler/src/activities/run-stage.ts` | The Temporal activity that invokes `runStage` per stage |
| `Procfile.dev` | Local-dev service runner |
| `infra/docker/docker-compose.yml` | Backing-services stack |
| `CLAUDE.md` | Repo guide for Claude Code sessions |
