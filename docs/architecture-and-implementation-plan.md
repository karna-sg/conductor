# Conductor — Technical Architecture Plan

*(Working name: "Conductor". Drop-in replacement welcome.)*

---

## 1. Context

We want to build an AI-driven workflow orchestration platform that handles end-to-end software engineering work — not just code/PR/review/test, but incidents, releases, security response, architecture review, ops, on-call, customer escalations, compliance, etc. Workflows are authored as config, triggered by events, and executed by swarms of specialized AI agents with safe isolation, memory, and policy.

The leverage point is that **Claude Code's runtime already solves the hardest agentic-execution problems.** After deep exploration of `/Users/karna/curiescious/collection-claude-code-source-code/claude-code-source-code/` we confirmed it provides: generator-based turn loop (`src/QueryEngine.ts`), typed tool registry with deferred loading (`src/Tool.ts`, `src/utils/toolSearch.ts`), 6-tier permission stack (`src/utils/permissions/`), 27 hook events (`src/entrypoints/sdk/coreTypes.ts:25–53`), 7 task types with dependency graph (`src/Task.ts:6–28`), worktree isolation (`src/utils/worktree.ts`), plan-mode approval gates (`src/tools/EnterPlanModeTool/`), typed memory (`src/memdir/memoryTypes.ts`), cron scheduling, remote-agent execution (`src/remote/`), coordinator/swarm mode (`src/coordinator/coordinatorMode.ts`), MCP-first integrations (`src/services/mcp/`), and plugin packaging (`src/utils/plugins/schemas.ts`).

**Conductor's job is not to reinvent agentic execution. It's to add the *authoring, triggering, orchestration, and observability* layer that turns one-shot agent sessions into versioned, composable, event-driven workflows.**

This document is the technical architecture. It covers: (2) the layered system view; (3) the six core abstractions; (4) how workflows are built; (5) how workflows are executed; (6) plugin integration; (7) coordinator / swarm patterns; (8) memory; (9) the workflow YAML schema; (10) mapping from Claude Code primitives; (11) a phased roadmap; (12) verification; (13) open questions.

### 1.1 Stack decisions (locked)

The following stack choices are decided up-front and load-bearing for the rest of this document:

| Concern | Choice | Rationale |
|---|---|---|
| Runtime language | **TypeScript** (Node 20+) | Reuse the Claude Code harness unchanged; fastest path to Phase 0. Revisit cross-compilation only if cold-start or binary-size becomes a blocker. |
| Workflow durability | **Temporal** (self-hosted OSS or Temporal Cloud) | Gets persistence, timers, retries, signals, heartbeats, human-task semantics for free. Our scheduler becomes a thin Temporal worker. |
| Memory storage | **Git repo** (markdown + YAML frontmatter, same shape as `src/memdir/`) | Auditable, diffable, reviewable via PRs. Promotion is just a merge. An on-disk tantivy/lunr index provides fast read; no vector DB in v1. |
| Event bus | **NATS JetStream** (free, OSS, Apache-2) | Durable streams, native pub/sub, exactly-once subject filtering, single small binary. Alternative: Redis Streams if ops want one fewer system. |
| Trace retention | **Full LLM transcripts, indefinite** | Every SDKMessage of every run is archived. Drives debugging, replay, and model-training datasets. Storage cost is acceptable against debug value. |
| Workflow testing | **Dry-run supports mocked-LLM mode** | `conductor dry-run --mock` replays fixture tool-call traces; deterministic CI. `--live` hits real models with a budget cap. |
| *(Open)* Plugin signing | TBD — Sigstore vs org PKI vs marketplace key | Affects supply-chain story; doesn't block phases 0–2. |
| *(Open)* Pricing unit | TBD — per-stage / per-token / per-run / per-seat | Business decision; doesn't shape core architecture. |

---

## 2. System architecture (layered view)

```mermaid
graph TD
    subgraph S[Surfaces]
      WEB[Web Console]
      IDE[IDE / CLI]
      CHAT[Slack / Teams bot]
      API[REST / gRPC API]
    end

    subgraph A[Authoring & Registry]
      AUTH[Workflow Editor + Linter]
      REG[Workflow Registry\nversioned YAML in git]
      MKT[Plugin Marketplace]
    end

    subgraph CP[Orchestration Control Plane]
      ING[Event Ingest\nwebhooks / cron / bus]
      ROUT[Trigger Router]
      SCHED[Workflow Scheduler\nDAG engine]
      POL[Policy & Permission Engine]
      MEM[Memory Manager]
      OBS[Trace / Observability Store]
      APPR[Approval Broker]
    end

    subgraph DP[Agent Data Plane]
      RT[Agent Runtime Pool\nClaude-Code-derived harness]
      WT[Worktree / Sandbox Farm]
      TR[Tool Registry + ToolSearch]
      HB[Hook Bus]
    end

    subgraph I[Integrations]
      MCP[MCP Servers\nJira · Slack · GitHub · PagerDuty · K8s · DataDog · …]
      NATIVE[Native Connectors]
    end

    subgraph INF[Infrastructure]
      K8S[K8s / Nomad]
      OBJ[Object Store]
      BUS[Event Bus / Queue]
      SEC[Secrets Vault]
      VDB[Vector / Search Store]
    end

    S --> A
    S --> CP
    A --> SCHED
    ING --> ROUT --> SCHED
    SCHED --> RT
    SCHED <--> APPR
    SCHED <--> MEM
    SCHED --> OBS
    RT --> WT
    RT --> TR
    RT --> HB
    RT --> MCP
    RT --> NATIVE
    POL -.gates.-> SCHED
    POL -.gates.-> RT
    CP --> INF
    DP --> INF
```

Three horizontal layers, from the top:

1. **Authoring & Surfaces** — where humans author workflows (YAML in git) and interact with running runs (web, IDE, chat).
2. **Control plane** — the orchestrator. Knows about workflows, triggers, schedules, policies, memory, traces, approvals. Owns no long-running agent state.
3. **Data plane** — stateless agent runtime pool. Spawns isolated agent processes (Claude-Code-derived) per stage, each with a scoped tool registry. This is where the actual LLM calls happen.

Integrations are exclusively **MCP-first** (with a few native connectors for the hottest paths: git, shell, file I/O). The marketplace publishes MCP server bundles, skills, and workflow templates.

---

## 3. Core abstractions (the six nouns)

| # | Noun | One-line definition | CC primitive it maps to |
|---|---|---|---|
| 1 | **Workflow** | A versioned DAG of stages authored as YAML, identified by name + semver, stored in git. | Skill + Plugin (`src/skills/bundledSkills.ts`, `src/utils/plugins/schemas.ts`) |
| 2 | **Trigger** | A predicate that starts a workflow run: cron / webhook / event / manual / chain-from-workflow / memory-signal. | `CronCreate` + `RemoteTrigger` (`src/tasks/types.ts`) |
| 3 | **Stage** | A single DAG node. An agent invocation with scoped tools, memory, model, effort, isolation, timeout, retry, output schema, and optional gate. | `Task` + `AgentTool` (`src/Task.ts`, `src/tools/AgentTool/`) |
| 4 | **Gate** | A pre-execution blocker on a stage: plan-mode approval / policy check / human approval / dry-run / quorum / SLA circuit breaker. | Plan Mode (`src/tools/EnterPlanModeTool/`) + Permission stack |
| 5 | **Agent Profile** | A reusable "specialist" spec (SRE, Reviewer, Communicator…) — system prompt fragment + tool allowlist + memory scopes + default model/effort. | Skill + sub-agent (`src/skills/`, `AgentTool.tsx`) |
| 6 | **Memory** | Typed, scoped, promotable knowledge entries read on every turn. Scopes: workflow / team / service / org / user. | `src/memdir/` (`memoryTypes.ts:260–271`) |

These six nouns are the entire user-facing mental model. Everything else is implementation.

---

## 4. How a workflow is built (build-time lifecycle)

```mermaid
flowchart LR
    A[Author: edit YAML\nin .conductor/workflows/] --> B[Linter / schema validator]
    B --> C{Valid?}
    C -- No --> A
    C -- Yes --> D[Local dry-run\nagent resolves tools,\nsimulates DAG]
    D --> E[Commit + PR]
    E --> F[CI: static policy check,\nsecret scan, tool coverage]
    F --> G[Merge to main]
    G --> H[Registry publisher\nversion = semver + git sha]
    H --> I[Workflow Registry\nKV: name@version -> manifest]
    I --> J[Subscribed triggers\nactivate new version]
```

### 4.1 Authoring

Workflows live in a repo (`.conductor/workflows/*.yaml`). Each workflow is one YAML file. Agent profiles, shared prompts, and custom hooks live alongside in `.conductor/agents/`, `.conductor/prompts/`, `.conductor/hooks/`.

The format is validated against a JSON Schema we publish (same pattern as Claude Code's `https://json.schemastore.org/claude-code-settings.json`).

### 4.2 Linting & validation

The linter runs four passes:

1. **Schema** — all required fields present, types correct.
2. **Reference resolution** — referenced agent profiles, plugins, MCP tools, memory scopes all exist (and their versions are pinned).
3. **Policy** — no stage requests tools outside the workflow's declared permission envelope; no stage targets production without a gate.
4. **DAG integrity** — no cycles, no unreachable stages, every `depends_on` points to a known stage.

### 4.3 Dry-run

Before commit, the author runs `conductor dry-run <workflow> <sample-event>`. The control plane walks the DAG, spawns agents in **dry-run mode** (a new permission mode we add: all mutating tools replaced with logging stubs) and returns a trace. This is the workflow analog of Claude Code's plan mode.

### 4.4 Publishing

On merge to main, a CI job PUTs the compiled manifest (YAML → JSON + resolved semver + git SHA + signature) into the **Workflow Registry**. Subscribed triggers auto-upgrade (unless pinned).

---

## 5. How a workflow executes (runtime lifecycle)

### 5.1 End-to-end sequence

```mermaid
sequenceDiagram
    participant EV as Event Source
    participant ING as Event Ingest
    participant ROUT as Trigger Router
    participant SCHED as Scheduler
    participant POL as Policy Engine
    participant RT as Agent Runtime
    participant MCP as MCP Tools
    participant APPR as Approval Broker
    participant MEM as Memory Mgr
    participant OBS as Trace Store
    participant USER as Human Reviewer

    EV->>ING: webhook / cron tick / bus msg
    ING->>ROUT: normalized Event
    ROUT->>SCHED: Match workflow(s) + inputs
    SCHED->>POL: Permission envelope OK?
    POL-->>SCHED: Allowed (with caveats)
    SCHED->>OBS: Run created (run_id)
    loop For each ready stage (DAG-topological)
        SCHED->>MEM: Fetch memory (scope)
        MEM-->>SCHED: Selected memories
        SCHED->>RT: Spawn stage (agent profile + toolset + ctx)
        RT->>MCP: tool calls (scoped, permissioned)
        MCP-->>RT: results
        alt Stage has a gate
            RT->>APPR: Request approval (plan-mode / human / policy)
            APPR->>USER: Slack / web prompt
            USER-->>APPR: approve / reject / edit
            APPR-->>RT: Decision
        end
        RT-->>SCHED: Stage result + memory deltas
        SCHED->>OBS: Stage trace
        SCHED->>MEM: Persist promoted memories
    end
    SCHED->>OBS: Run completed
    SCHED-->>EV: Callback (if declared)
```

### 5.2 Stage state machine

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> blocked: has unmet deps
    pending --> ready: deps satisfied
    blocked --> ready: deps resolve
    ready --> gating: gate declared
    ready --> running: no gate
    gating --> awaiting_approval
    awaiting_approval --> running: approved
    awaiting_approval --> rejected: denied
    running --> succeeded
    running --> failed
    running --> timed_out
    running --> cancelled
    failed --> ready: retry policy allows
    succeeded --> [*]
    rejected --> [*]
    timed_out --> [*]
    cancelled --> [*]
```

(This mirrors Claude Code's `TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'killed'` from `src/Task.ts:15–28` but extended with `blocked`, `gating`, `awaiting_approval`, `timed_out`, `rejected` which a workflow orchestrator needs.)

### 5.3 What exactly gets passed to each stage

Each stage invocation receives:

| Input | Source | Notes |
|---|---|---|
| `run_id` | Scheduler | For trace correlation |
| `stage_id` | Manifest | For trace correlation |
| `workflow_inputs` | Trigger event | Typed, schema-validated at ingest |
| `upstream_outputs` | Predecessor stages | Only stages listed in `depends_on` |
| `agent_profile` | Registry | System prompt, default tool allowlist |
| `tool_registry` | Policy engine | Intersection of profile × workflow × policy envelope |
| `memory_context` | Memory Mgr | Fetched fresh per-stage per scope list |
| `cwd / worktree` | Worktree farm | New worktree if `isolation: worktree` |
| `model + effort` | Stage spec | Overridable at runtime by policy |
| `abort_controller` | Scheduler | For cancel / timeout |
| `hook_bus` | Runtime | Stage-scoped hooks (PreToolUse, etc.) |

The agent runs via the Claude-Code-derived harness. The generator-based turn loop from `src/QueryEngine.ts` means every SDKMessage — user, assistant, tool_use, tool_result, permission_request — is streamed to the Trace Store in real time.

### 5.4 Data-plane / control-plane split

```mermaid
graph LR
    subgraph CP [Control Plane - stateful]
      SCH[Scheduler]
      REG[Registry]
      MEMM[Memory Mgr]
      TRC[Trace Store]
      APR[Approval Broker]
    end
    subgraph DP [Data Plane - ephemeral]
      direction TB
      P1[Runtime pod 1]
      P2[Runtime pod 2]
      P3[Runtime pod N]
    end
    SCH -->|gRPC: StartStage| P1
    P1 -->|stream: SDKMessages| SCH
    SCH -->|gRPC: StartStage| P2
    P2 -->|stream: SDKMessages| SCH
    SCH -.->|StartStage| P3
```

- Control plane is a stateful service (K8s StatefulSet) holding the scheduler, registry, memory index, trace index.
- Data plane is a pool of stateless ephemeral runtime pods, each running one stage at a time. Pods recycle after N runs.
- All stage I/O flows through the control plane (so it can intervene, pause, cancel, promote-memory on completion).

This mirrors Claude Code's local/remote split (`src/remote/RemoteSessionManager.ts`, `src/remote/SessionsWebSocket.ts`) but unified: every stage is "remote" to the scheduler, even if colocated.

---

## 6. Plugin integration model

A **Conductor plugin** is a versioned bundle that packages five kinds of contribution:

1. **MCP servers** (the primary tool-delivery mechanism)
2. **Agent profiles** (reusable specialist personas)
3. **Workflows** (pre-built templates)
4. **Hooks** (event handlers that fire during runs)
5. **Output styles** (response formatting templates)

The plugin manifest extends Claude Code's shape (`src/utils/plugins/schemas.ts:884–898`):

```yaml
name: conductor-plugin-sre
version: 1.2.0
description: SRE tooling — PagerDuty, DataDog, k8s diag
mcpServers:
  pagerduty: { type: stdio, command: pd-mcp }
  datadog:   { type: http, url: https://mcp.dd.internal, oauth: { ... } }
  k8s:       { type: sdk,  name: k8s-mcp-sdk }
agents:
  - ./agents/triager.md
  - ./agents/mitigator.md
workflows:
  - ./workflows/incident-triage.yaml
  - ./workflows/runbook-exec.yaml
hooks:
  PostToolUse:
    - matcher: "kubectl *"
      hooks: [{ type: command, command: "audit-log" }]
outputStyles:
  - ./styles/incident-comms.md
permissionDefaults:
  deny: ["Bash(rm -rf *)", "kubectl(delete namespace *)"]
```

### 6.1 Plugin lifecycle

```mermaid
graph LR
    PUB[Publisher: push to marketplace] --> VER[Signature + version verify]
    VER --> IDX[Marketplace index]
    IDX --> INST[Team installs plugin]
    INST --> SCOPE[Scope: org / team / project]
    SCOPE --> LOAD[Control plane loads manifest]
    LOAD --> POOL[Spawn MCP connection pool]
    LOAD --> REG2[Register agents + workflows + hooks]
    REG2 --> AVAIL[Available in scope]
    AVAIL --> UPD[Auto-update unless pinned]
```

### 6.2 Tool discovery at runtime

Because a single org can easily have 500+ MCP tools once plugins are installed, we reuse Claude Code's `ToolSearch` deferred-loading pattern (`src/utils/toolSearch.ts`):

- Tools with `defer_loading: true` (default for MCP tools whose description tokens exceed threshold) are sent to the model as name + short description only.
- The agent calls `ToolSearch(query)` to fetch full schemas on demand.
- Threshold is org-configurable via `pluginConfigs.*.toolSearchThreshold`.

This means adding a plugin is never context-destructive, no matter how many tools it contains.

### 6.3 Multi-transport MCP

We inherit the six transports from `src/services/mcp/types.ts`: `stdio | sse | http | ws | sdk | claudeai-proxy`. Plugins declare transport per server. Credentials flow through the secrets vault with OAuth + XAA support inherited from Claude Code.

### 6.4 Permission scoping for plugins

A plugin's tools are **not implicitly available to every workflow**. A workflow must explicitly `uses:` a plugin and may constrain its tools further:

```yaml
uses:
  - plugin: conductor-plugin-sre@^1
    allow: ["datadog.query", "kubectl.readonly.*"]
    deny:  ["kubectl.apply.*"]
```

The policy engine intersects the workflow's `uses` × the stage's `tools` × the org-level policy envelope. The same 6-tier precedence from `src/utils/permissions/permissions.ts` applies (`cliArg > policy > flag > local > project > user`).

---

## 7. Coordinator / swarm pattern

A single DAG can't express every workflow. Sometimes the work only becomes known at runtime (e.g., "fan out one sub-workflow per affected service"). For that, we expose **coordinator mode** as a first-class stage type — generalizing `src/coordinator/coordinatorMode.ts`.

```mermaid
graph TD
    COORD[Coordinator Stage]
    COORD -->|TeamCreate + SendMessage| W1[Worker: service-a]
    COORD -->|TeamCreate + SendMessage| W2[Worker: service-b]
    COORD -->|TeamCreate + SendMessage| W3[Worker: service-c]
    W1 --> WT1[Worktree A]
    W2 --> WT2[Worktree B]
    W3 --> WT3[Worktree C]
    W1 -->|results| COORD
    W2 -->|results| COORD
    W3 -->|results| COORD
    COORD --> AGG[Aggregate + report]
```

A coordinator stage receives the workflow coordinator toolset (`TEAM_CREATE`, `TEAM_DELETE`, `SEND_MESSAGE`, `SYNTHETIC_OUTPUT` — the exact set from `src/coordinator/coordinatorMode.ts:29–34`) and spawns N workers, each in an isolated worktree with its own tool allowlist. Workers are subject to the same gates/policies as a regular stage.

This pattern subsumes classic parallel-map-reduce and is where Conductor earns its "orchestration" title. Note: even though Conductor runs on Temporal, Temporal only sees opaque activity calls — the fan-out decision is authored in the workflow YAML and realized by a coordinator stage at runtime. Static DAG engines (Airflow, Argo) can't do dynamic fan-out at all because they can't reason about what work exists until the first step has read the world.

---

## 8. Memory architecture

Memory is stored as markdown files with YAML frontmatter (identical to `src/memdir/memoryTypes.ts:260–271`). Four type values — `user | feedback | project | reference` — scaled with scope prefixes.

### 8.1 Scope hierarchy

```mermaid
graph BT
    U[user:alice]
    T[team:sre]
    S[service:payments]
    W[workflow:incident-triage]
    O[org:global]
    U --> O
    T --> O
    S --> O
    W --> T
    W --> S
```

Reads cascade upward (a workflow sees memories in its scope + team + org). Writes happen at the narrowest relevant scope.

### 8.2 Promotion

High-signal memories (high re-use, high confidence, endorsed by humans) can be **promoted** to a broader scope by an automated rule or a human reviewer. Promotion is a first-class policy event so auditors can see how knowledge moved up the hierarchy.

### 8.3 Per-run scratchpad

Every run gets an ephemeral scratchpad (`run:<run_id>`) for stage-to-stage handoff of non-persistable data. Destroyed at run end.

### 8.4 Relevance selection

Uses the same Sonnet-based relevance selector pattern as Claude Code's memory recall (from exploration of `src/memdir/`): frontmatter + descriptions scanned, top-K selected per turn. We add a reranker tuned on workflow domain.

---

## 9. Workflow YAML schema (v0 draft)

```yaml
# .conductor/workflows/incident-triage.yaml
apiVersion: conductor/v1
kind: Workflow
metadata:
  name: incident-triage
  version: 1.3.0
  owners: ["@team/sre"]
  description: Triage and mitigate PagerDuty incidents

triggers:
  - type: event
    source: pagerduty
    filter: "incident.triggered && severity in ['SEV1','SEV2']"
  - type: manual

inputs:
  incident_id: { type: string, required: true }
  service:     { type: string, required: true }
  severity:    { type: enum, values: [SEV1, SEV2, SEV3] }

uses:
  - plugin: conductor-plugin-sre@^1
  - plugin: conductor-plugin-comms@^2

memory:
  read:  [ team:sre, service:{{inputs.service}}, workflow:incident-triage ]
  write: [ workflow:incident-triage ]

policy:
  envelope:
    allow: ["datadog.*", "sentry.*", "kubectl.readonly.*", "slack.send",
            "statuspage.update", "jira.*"]
    deny:  ["kubectl.delete.*"]

stages:

  - id: gather
    agent: sre.triager
    model: sonnet
    effort: medium
    readonly: true
    timeout: 120s
    tools: [ "datadog.query", "sentry.search", "kubectl.readonly.*",
             "deploy-history.search" ]
    outputs:
      signals: object
      timeline: list

  - id: hypothesize
    depends_on: [ gather ]
    agent: sre.debugger
    model: opus
    effort: max
    outputs:
      hypotheses: list
      confidence: number

  - id: mitigate
    depends_on: [ hypothesize ]
    gate:
      type: plan_mode
      approvers: "oncall:sre"
      deadline: 5m
      auto_approve_if: "inputs.severity == 'SEV3' && hypothesize.confidence > 0.9"
    agent: sre.mitigator
    isolation: worktree
    tools: [ "kubectl.rollout.*", "featureflag.toggle",
             "deploy.rollback" ]
    sla: { max_duration: 10m, on_breach: escalate_human }

  - id: communicate
    depends_on: [ mitigate ]
    parallel: true
    agent: comms.writer
    tools: [ "slack.send", "statuspage.update", "jira.comment" ]

  - id: draft_postmortem
    depends_on: [ communicate ]
    agent: sre.postmortem
    outputs:
      doc_url: string
    hooks:
      on_complete:
        - type: http
          url: "${POSTMORTEM_WEBHOOK}"

on_failure:
  - type: agent
    agent: comms.escalator
    prompt: "Escalate failed incident run to humans"
```

Key schema properties:

- **`apiVersion`/`kind`** — Kubernetes-style so the format can evolve with versioning.
- **`triggers`** — one or more; any fires the workflow.
- **`uses`** — explicit plugin dependencies, semver-pinned.
- **`memory`** — declarative read/write scopes.
- **`policy.envelope`** — the outer bound of what *any* stage can do.
- **`stages`** — topologically ordered implicitly by `depends_on`.
- **`gate`** — turns a stage into a human-in-the-loop checkpoint.
- **`on_failure`** — workflow-level fallback.
- **Template substitution** — `{{inputs.x}}`, `{{stage.y.output}}` — evaluated by the scheduler.

---

## 10. Mapping from Claude Code primitives → Conductor components

| Conductor component | Claude Code primitive | File anchor |
|---|---|---|
| Agent Runtime (per stage) | `QueryEngine` + `ask()` | `src/QueryEngine.ts:~1186` |
| Stage | `Task` + `AgentTool` | `src/Task.ts`, `src/tools/AgentTool/AgentTool.tsx` |
| Gate | `EnterPlanMode` / `ExitPlanMode` | `src/tools/EnterPlanModeTool/EnterPlanModeTool.ts:77–94` |
| Stage dependency edges | `blocks` / `blockedBy` | `src/tools/TaskGetTool/TaskGetTool.ts` |
| Isolation | git worktrees | `src/utils/worktree.ts:1144–1173` |
| Tool allowlist | `ToolPermissionContext` + rules | `src/types/permissions.ts:65–80` |
| Deferred tool loading | `ToolSearch` | `src/utils/toolSearch.ts` |
| Hook bus | Hook dispatcher | `src/utils/hooks.ts` + `src/schemas/hooks.ts:176–223` |
| 27 hook event types | `HOOK_EVENTS` const | `src/entrypoints/sdk/coreTypes.ts:25–53` |
| Memory | memdir | `src/memdir/memoryTypes.ts:260–271` |
| Plugin | plugin manifest | `src/utils/plugins/schemas.ts:884–898` |
| MCP connection pool | MCP client service | `src/services/mcp/client.ts` |
| Remote stage execution | `RemoteSessionManager` | `src/remote/RemoteSessionManager.ts` |
| Scheduled trigger | `CronCreate` / `RemoteTrigger` | `src/tasks/types.ts` |
| Coordinator stage | Coordinator mode + team tools | `src/coordinator/coordinatorMode.ts:29–34` |
| Settings hierarchy | `SettingsJson` + 6-source precedence | `src/utils/settings/types.ts:255–1072` |

**We do not rewrite these primitives.** The plan is to vendor/fork the Claude Code harness as a library (`@conductor/agent-runtime`) and build the scheduler, registry, event router, and memory manager *around* it.

---

## 11. Phased roadmap

### Phase 0 — foundation (weeks 0–3)

Goal: stand up the harness as an embeddable library.

- Fork `src/QueryEngine.ts`, `src/Tool.ts`, `src/hooks/*`, `src/services/mcp/*`, `src/utils/worktree.ts`, `src/memdir/*`, `src/coordinator/*`, `src/utils/permissions/*` into `@conductor/agent-runtime`.
- Strip CLI/TUI (`src/cli/print.ts`, `src/ink/*`, `src/components/*`, `src/main.tsx`), voice, vim, keybindings, interactive helpers.
- Expose: `runStage({ profile, tools, memory, cwd, abort, onMessage }): AsyncGenerator<StageEvent>`.
- Unit tests: tool registry, permission stack, hook bus.
- Done when we can programmatically run "read a file, propose an edit, call an MCP tool" against a simulated MCP in a CI test.

### Phase 1 — MVP scheduler (weeks 3–6)

Goal: run a single hard-coded workflow end-to-end with real durability.

- Workflow Registry: git repo (working copy cloned locally; in-memory cache).
- YAML parser + schema validator (`conductor/v1`).
- Scheduler: single-tenant **Temporal worker**; one workflow = one Temporal workflow; stages = activities. Spawns `runStage()` per activity.
- Event Ingest: one surface — a webhook endpoint.
- One Trigger type: `event`.
- One Gate type: `plan_mode` (human approves via web UI; uses a Temporal signal to resume the paused workflow).
- Trace Store: JSONL in object store, keyed by `run_id/stage_id`. Full LLM transcripts preserved.
- Dry-run with two modes: `--live` (real Claude API, budget-capped) and `--mock` (replays recorded fixture tool-call traces, fully deterministic for CI).
- `conductor dry-run --record` captures a live run into a fixture for later `--mock` replay.
- Minimal Web Console: list runs, view traces, approve gates.
- Smoke: ship the **Incident Commander** workflow end-to-end against a dummy PagerDuty webhook.

### Phase 2 — event bus, memory, coordinator swarms (weeks 6–10)

Goal: real event-driven triggering, scoped memory, and runtime fan-out.

- Harden Phase-1 Temporal: multi-worker, namespace per tenant, heartbeats for long-running stages, cancellation signals, activity retries tuned per stage.
- **NATS JetStream** event bus: Trigger Router subscribes to normalized event streams; webhooks/cron/manual all publish to JetStream subjects (`conductor.<orgId>.events.*`). Durable consumers per Router instance.
- Memory Manager with scope resolution + Sonnet-based relevance selector, reading from the git memory repo (clone-on-start, re-pull on memory-commit webhook; tantivy/lunr index rebuilt on pull). Writes become commits; promotion across scopes is a PR.
- Coordinator stage type (ports `src/coordinator/coordinatorMode.ts`); coordinator activities spawn child Temporal workflows per worker for fan-out.
- Worktree farm (k8s DaemonSet managing bind-mounted worktrees per pod).
- Multiple trigger types: `cron` (Temporal cron schedules), `event` (JetStream consumers), `manual`, `chain` (signal from parent workflow).
- Hook types: `command`, `prompt`, `http`, `agent` (from `src/schemas/hooks.ts:176–223`).
- Tool Search / deferred loading for MCPs exceeding the 10% context-budget threshold.
- Postmortem webhook + Slack approval broker (Slack button sends Temporal signal to resume).

### Phase 3 — platform (weeks 10–16)

Goal: multi-tenant + plugin marketplace + observability.

- Multi-tenancy: org/team/project scoping in registry, memory, policy.
- Plugin Marketplace: publish, sign, version, auto-update.
- Policy Engine: OPA-based, evaluated at both scheduler and runtime.
- Trace UI: full replay, diff two runs, per-stage token/cost attribution.
- SSO + RBAC.
- Five production-grade plugins shipped: `sre`, `security`, `release`, `comms`, `data-pipeline`.
- Remote stage execution on fleet (port `src/remote/` protocol).

### Phase 4 — scale & intelligence (weeks 16+)

- Memory promotion automation (confidence scoring, usage stats).
- Workflow authoring agent (AI drafts/edits workflow YAML from description).
- Cost-aware scheduling (cheaper model for low-risk stages).
- Workflow chaining marketplace (buy/sell composable workflows).
- Multi-region execution.

---

## 12. Verification plan

The design is validated if each of these can be demonstrated end-to-end:

| Check | How to verify |
|---|---|
| Harness embeddability | Standalone CI test calls `runStage()` with mock MCP, asserts streamed events |
| YAML → runnable DAG | `conductor validate <file>` passes; `conductor dry-run --live` produces expected trace |
| Deterministic mocked dry-run | `conductor dry-run --mock <fixture>` reproduces a recorded run deterministically; usable as CI check |
| Temporal durability | Kill the Temporal worker mid-run; restart; workflow resumes at the correct activity with no loss |
| NATS event flow | Publish synthetic event to JetStream subject; Trigger Router picks it up; scheduler starts matching workflow |
| Memory via git | Writing a memory produces a commit; reading a memory cat's a file at a sha; promotion is a merge PR |
| Full transcript retention | After a run completes, every `SDKMessage` emitted during every stage is present in the trace store and viewable in the console |
| Trigger routing | Fire a synthetic PagerDuty webhook, assert scheduler picks correct workflow + version |
| Gate pause/resume | Start a workflow, assert scheduler pauses at `gate`, approve via API, assert resume |
| Parallel + worktree isolation | Coordinator stage spawns 3 workers each in its own worktree; concurrent file edits don't collide |
| Deferred tool loading | Install plugin with 300 tools; assert first-turn tool schemas < 10% context |
| Memory promotion | Write `project` memory in a run, promote to `team`, assert next run in another workflow sees it |
| Policy denial at scheduler | Author workflow requesting `kubectl.delete` with org policy `deny`; publish must fail |
| Policy denial at runtime | Agent attempts denied tool; harness short-circuits before call; denial logged in trace |
| Replay | Given a completed trace, replay reconstructs the same DAG state (modulo nondeterministic model calls) |

End-to-end smoke: the Incident Commander workflow, triggered by a synthetic PagerDuty webhook, should (a) gather signals from mock DataDog/Sentry MCPs, (b) hypothesize with Opus, (c) pause at the mitigate gate for human approval, (d) on approval, run a mock rollout in a worktree, (e) post to a mock Slack channel, (f) produce a trace viewable in the web console — all without any hardcoded orchestration code outside of the YAML + registered plugins.

---

## 13. Critical files (if/when we implement)

**To fork / vendor from Claude Code:**

- `src/QueryEngine.ts` — agent turn loop
- `src/Tool.ts`, `src/tools.ts`, `src/utils/toolSearch.ts` — tool registry + deferred loading
- `src/hooks/*`, `src/utils/hooks.ts`, `src/schemas/hooks.ts` — hook bus
- `src/services/mcp/*`, `src/utils/mcpWebSocketTransport.ts` — MCP stack
- `src/utils/permissions/*`, `src/types/permissions.ts` — permission engine
- `src/utils/worktree.ts` — isolation
- `src/memdir/*` — memory
- `src/coordinator/coordinatorMode.ts`, `src/tools/AgentTool/AgentTool.tsx` — coordinator/sub-agents
- `src/remote/RemoteSessionManager.ts`, `src/remote/SessionsWebSocket.ts` — remote protocol (becomes data-plane transport)
- `src/utils/plugins/schemas.ts` — plugin manifest baseline
- `src/utils/settings/types.ts` — config model

**To build new in Conductor:**

- `conductor/scheduler/` — DAG engine, state machine, retry logic
- `conductor/registry/` — workflow + plugin registry with versioning
- `conductor/ingest/` — webhook / cron / event-bus ingesters
- `conductor/router/` — trigger → workflow matcher
- `conductor/memory-mgr/` — scope resolver + promotion rules + relevance selector
- `conductor/approval-broker/` — Slack/web/email gate delivery
- `conductor/trace-store/` — event-sourced run history, replayable
- `conductor/policy/` — OPA integration at publish + run time
- `conductor/console/` — web UI

---

## 14. Decisions and still-open questions

### 14.1 Resolved (see §1.1 for the quick table; details here)

1. **Persistence substrate — Temporal.** We become a Temporal worker. Workflows map to Temporal workflows, stages to activities, gates to signal-receivers. Durability, retries, timers, cancellation, visibility: all inherited. Self-hosted OSS Temporal for cost control in v1; Temporal Cloud if ops burden becomes a concern.
2. **Runtime language — TypeScript.** Reuse the Claude Code harness unchanged. Node 20+, `pnpm` workspaces. CPU-hot components (tantivy memory index, YAML validator) may be written in Rust and consumed via WASM if perf demands.
3. **Memory storage — git repo.** One repo per org, branches per team scope when needed. Markdown files with `src/memdir/`-style frontmatter. Reads go through a local tantivy/lunr index (rebuilt on pull). Writes are commits on the org default branch; promotion across scopes is a PR.
4. **Event bus — NATS JetStream.** OSS, Apache-2, single small binary. Subjects per tenant (`conductor.<orgId>.events.*`), durable consumers per Trigger Router instance. Trigger Router abstracts the bus, so Kafka/Redis Streams swap remains possible later.
5. **Trace retention — full LLM transcripts, indefinite.** Every `SDKMessage` of every run is persisted in object store, partitioned by `run_id` and date. Indexed for the web console. Orgs can opt into PII redaction rules at write-time.
6. **Workflow testing — dry-run with a mocked-LLM mode.** `--live` calls real Claude, budget-capped. `--mock` replays recorded fixture transcripts deterministically and is CI-suitable. Fixtures are captured from `--live` via `--record` and stored alongside the workflow YAML in git.

### 14.2 Still open (do not block phases 0–2)

1. **Plugin signing / supply chain** — Sigstore (short-lived certs, free, standard) vs org PKI vs marketplace-owned key. Tentatively: Sigstore for the public marketplace + org PKI for private/enterprise. Decide before Phase 3.
2. **Pricing unit** — per-stage / per-token / per-run / per-seat. Tentatively per-run with a per-token overage, mirroring observability pricing norms. Business decision; doesn't shape architecture.

---

## 15. Summary

Conductor is **a thin, opinionated workflow-orchestration layer over Claude Code's agentic runtime.** The runtime stays unchanged; we add YAML authoring, an event-driven scheduler, scoped memory, policy, plugin packaging, and a trace/observability plane.

Six nouns — Workflow, Trigger, Stage, Gate, Agent Profile, Memory — are the entire user-facing model. Everything else in this document is implementation detail against the primitives that Claude Code already ships.

A reasonable phase-0 through phase-2 (roughly 10 weeks) puts a minimum viable but genuinely useful orchestrator into production, capable of running the Incident Commander workflow end-to-end. The full platform vision (marketplace, multi-region, memory promotion) is a 6-month build on top of that foundation.

---

# Part II — Implementation Plan

> Part I above is the architecture. This part turns it into a build plan engineers can execute.

## 16. Preamble

- **What we're building**: Conductor, an AI-driven workflow orchestration platform layered on a forked Claude Code agent runtime (Part I §1).
- **Reference codebase**: `/Users/karna/curiescious/collection-claude-code-source-code/claude-code-source-code` — we vendor ~12 subsystems listed in §13.
- **Stack recap**: TypeScript (Node 20+) · Temporal · NATS JetStream · Git-backed memory · Full transcript traces · Mocked-LLM dry-run (Part I §1.1).
- **Timeline**: 16 weeks to end of Phase 3 (multi-tenant platform); Phase 4 is ongoing.

---

## 17. Repository & monorepo structure

One monorepo (`conductor/`). `pnpm` workspaces + TurboRepo for task graph + Changesets for versioning.

```
conductor/
├── .changeset/
├── .github/workflows/
├── apps/
│   ├── console/                     # Next.js web console
│   ├── scheduler/                   # Temporal worker service
│   ├── ingest/                      # HTTP webhook + cron ingester
│   ├── trigger-router/              # NATS consumer → workflow match
│   ├── approval-broker/             # Slack/email/web gate broker
│   ├── marketplace/                 # Plugin registry + publisher API
│   └── cli/                         # `conductor` dev CLI
├── packages/
│   ├── agent-runtime/               # Forked Claude Code harness
│   ├── workflow-schema/             # YAML schema + validator + types
│   ├── trace-store/                 # JSONL writer/reader + object-store adapter
│   ├── memory-mgr/                  # Git-backed memory + tantivy bindings
│   ├── policy-engine/               # OPA wrapper
│   ├── event-bus/                   # NATS JetStream client abstraction
│   ├── coordinator/                 # Coordinator stage runner
│   ├── worktree-farm/               # Worktree pool client
│   ├── plugin-sdk/                  # Plugin author SDK
│   ├── telemetry/                   # OTel bootstrap, tracing helpers
│   ├── auth/                        # SSO/RBAC shared
│   └── testing/                     # Mock MCP, fixture utils, harness test kit
├── plugins/                         # Reference plugins (published separately)
│   ├── sre/ · security/ · release/ · comms/ · data-pipeline/
├── workflows-examples/
├── infra/
│   ├── helm/ · terraform/ · docker/
├── docs/
├── package.json · pnpm-workspace.yaml · turbo.json · tsconfig.base.json
```

**Dependency boundaries** (enforced via ESLint `import/no-restricted-paths`):
- `apps/*` may import only from `packages/*`.
- `packages/*` may not import from `apps/*`.
- `packages/agent-runtime` has **zero** Conductor-specific imports — it must remain embeddable standalone.

---

## 18. Tech stack matrix

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript 5.x, Node 20 LTS | Reuse harness; broad ecosystem |
| Package manager | `pnpm` workspaces | Correct hoisting for monorepo |
| Build orchestration | TurboRepo | Cache-aware task graph |
| Release | Changesets | Per-package semver, changelog gen |
| Web framework | Next.js 14 (App Router) | Console UI + server actions |
| Backend framework | Fastify | Low overhead for ingest/marketplace |
| Durable workflow | Temporal (self-hosted) via `@temporalio/client`/`worker` | §1.1 |
| Event bus | NATS JetStream via `nats.js` | §1.1 |
| Object store | S3 / MinIO via `@aws-sdk/client-s3` | Trace/fixture storage |
| Search index | tantivy (WASM) or lunr | In-process memory retrieval |
| Policy | OPA sidecar + `@open-policy-agent/opa-wasm` for inline eval | Dual-mode publish-time + runtime |
| DB (light) | Postgres 16 for app metadata | Simple, well-understood |
| Auth | Auth.js + WorkOS SSO | Production SSO fast |
| Testing — unit | Vitest | Fast, TS-native |
| Testing — integration | Testcontainers (Temporal, NATS, Postgres, MinIO) | Real services, no mocks |
| Testing — e2e | Playwright | Console + CLI scripted flows |
| Telemetry | OpenTelemetry → Tempo / Prometheus / Loki | Standard observability |
| Container | Docker + distroless | Small attack surface |
| Orchestration | Kubernetes (Helm) | Multi-tenant clusters |
| CI/CD | GitHub Actions | Native GitHub integration |
| Linter/formatter | ESLint + Prettier + `tsc --noEmit` | Standard |
| Secrets | HashiCorp Vault | Plugin secrets, OAuth tokens |

---

## 19. Local dev environment

One `docker-compose.yml` in `infra/docker/` brings up everything: Temporal + Temporal UI · NATS JetStream · Postgres · MinIO · Vault (dev mode) · OPA · OTel Collector · Tempo · Prometheus · Grafana.

A single `pnpm run dev` starts: compose stack → watch-mode builds → console on `:3000`, scheduler / ingest / trigger-router / approval-broker wired together.

Fixture LLM server: `packages/testing/src/mock-llm.ts` exposes an Anthropic-compatible endpoint that replays recorded traces. Activated by `CONDUCTOR_MOCK_LLM=1`.

---

## 20. Phase 0 — Harness extraction (weeks 0–3)

**Goal**: Ship `@conductor/agent-runtime` — an embeddable library wrapping the Claude Code harness.

### 20.1 Work breakdown

| # | Ticket | Detail | Dep | Est |
|---|---|---|---|---|
| P0-1 | Monorepo skeleton | `pnpm` workspaces, Turbo, tsconfig, ESLint, Prettier, Changesets, GH Actions skeleton | — | 2d |
| P0-2 | Vendor CC sources | Copy into `packages/agent-runtime/src/vendored/`: `src/QueryEngine.ts`, `src/Tool.ts`, `src/tools.ts`, `src/utils/toolSearch.ts`, `src/hooks/*`, `src/utils/hooks.ts`, `src/schemas/hooks.ts`, `src/services/mcp/*`, `src/utils/mcpWebSocketTransport.ts`, `src/utils/permissions/*`, `src/types/permissions.ts`, `src/utils/worktree.ts`, `src/memdir/*`, `src/coordinator/coordinatorMode.ts`, `src/tools/AgentTool/AgentTool.tsx`, `src/remote/RemoteSessionManager.ts`, `src/remote/SessionsWebSocket.ts`, `src/Task.ts`, `src/tasks/types.ts`, `src/state/*`, `src/entrypoints/sdk/coreTypes.ts` | P0-1 | 3d |
| P0-3 | Strip UI deps | Remove imports of `src/ink/*`, `src/components/*`, `src/main.tsx`, `src/interactiveHelpers.tsx`, `src/cli/print.ts`, `src/vim/*`, `src/voice/*`, `src/keybindings/*`. Stub any referenced-but-unused code. Verify via `tsc --noEmit`. Reuse `scripts/transform.mjs` + `scripts/stub-modules.mjs` from CC repo for Bun-intrinsic handling. | P0-2 | 3d |
| P0-4 | Runtime entry point | Export `runStage(opts): AsyncGenerator<StageEvent>` in `packages/agent-runtime/src/index.ts`. Signature: `{ profile, tools, memory, cwd, model, effort, abortSignal, onHook, mcpServers }`. Wraps `ask()` from `QueryEngine.ts`. | P0-2 | 4d |
| P0-5 | Mock MCP server | `packages/testing/src/mock-mcp.ts` — pluggable tool handler, stdio transport, fixture recording | P0-1 | 2d |
| P0-6 | Mock LLM server | `packages/testing/src/mock-llm.ts` — Anthropic-API-compatible, plays back JSONL fixtures | P0-1 | 3d |
| P0-7 | Unit tests | Tool registry, permission stack, hook bus. ≥ 80% line coverage on vendored code touched by `runStage`. | P0-4 | 3d |
| P0-8 | Integration test | `runStage()` against mock MCP + mock LLM; asserts file read, edit proposal, tool call, streamed events. | P0-5, P0-6, P0-7 | 2d |
| P0-9 | Build + publish pipeline | GH Actions: `pr-check.yml` + `release.yml` via Changesets → GH Releases + private npm. First internal release: `@conductor/agent-runtime@0.0.1`. | P0-1 | 2d |

### 20.2 Exit criteria

- `@conductor/agent-runtime@0.0.1` published to private npm.
- External consumer repo can `pnpm add` and run `runStage()` against mock MCP.
- CI green, coverage ≥ 80% on runtime package.
- Zero imports from `apps/*` into the package (lint-enforced).

### 20.3 Critical risks

- **Licence**: confirm Claude Code decompiled sources are legally usable before vendoring. Legal sign-off on day 1. Fallback: rebuild on official SDK.
- **Bun intrinsics**: `feature()` / `MACRO` / `bun:bundle` — use `scripts/build.mjs` + `scripts/transform.mjs` from the CC repo; budget 2 extra days for stub creation.

---

## 21. Phase 1 — MVP scheduler (weeks 3–6)

**Goal**: Incident-Commander workflow runs end-to-end, triggered by a synthetic PagerDuty webhook, with Temporal durability, a `plan_mode` gate, and a live trace in a minimal web console.

### 21.1 Work breakdown

| # | Ticket | Detail | Dep | Est |
|---|---|---|---|---|
| P1-1 | Workflow schema | `packages/workflow-schema` — Zod schemas for `apiVersion: conductor/v1`, generated TS types, published JSON Schema. | P0 done | 3d |
| P1-2 | Workflow validator | `pnpm conductor validate <file.yaml>` — schema + reference resolution + DAG integrity + policy envelope static checks. Errors carry line/col. | P1-1 | 3d |
| P1-3 | Dry-run engine | `pnpm conductor dry-run [--live\|--mock\|--record] <workflow> <event.json>` — walks DAG against mock LLM (`--mock`) / real LLM (`--live`) / record-to-fixture (`--record`). | P0-5, P0-6, P1-2 | 5d |
| P1-4 | Temporal workflow + activities | `apps/scheduler` — `ConductorWorkflow` (durable) orchestrates `runStageActivity` per stage. Gates pause via `waitForSignal`. Retry per stage. | P0-4 | 5d |
| P1-5 | Webhook ingest | `apps/ingest` — Fastify `/webhook/:source`. Normalizes PagerDuty/Jira/GitHub payloads to common `Event`. Signature verification. | P1-1 | 3d |
| P1-6 | Trigger matcher (v0) | Inline in ingest for P1: start Temporal workflow directly. Formal `trigger-router` arrives in P2. | P1-4, P1-5 | 2d |
| P1-7 | Plan-mode gate | `apps/approval-broker` — Next.js route `/gate/:runId/:stageId` renders plan, collects approve/reject, sends Temporal signal. | P1-4 | 3d |
| P1-8 | Trace store v0 | `packages/trace-store` — JSONL writer per `run_id/stage_id`, S3/MinIO adapter, reader API. | P0-4 | 3d |
| P1-9 | Web console v0 | `apps/console` — run list, run detail (stage timeline + transcript), gate-pending list. Magic-link auth for now. | P1-7, P1-8 | 5d |
| P1-10 | Reference plugin + workflow | `plugins/sre@0.1.0` (stub MCPs for PagerDuty/DataDog/k8s) + `workflows-examples/incident-triage.yaml` | P1-1 | 3d |
| P1-11 | E2E smoke test | Playwright + scripted PagerDuty payload → workflow completes through gate → postmortem; trace viewable in console. | P1-10, P1-9 | 3d |

### 21.2 Temporal workflow shape

```ts
// apps/scheduler/src/workflows/conductor-workflow.ts
export async function conductorWorkflow(input: WorkflowInput): Promise<WorkflowResult> {
  const manifest = await fetchManifest(input.workflowRef)
  const stages = topologicalOrder(manifest.stages)
  const outputs: Record<string, StageOutput> = {}
  for (const stage of stages) {
    if (stage.gate) {
      const decision = await waitForSignal(`gate:${stage.id}`, stage.gate.deadline)
      if (decision.action === 'reject') throw new StageRejected(stage.id)
    }
    outputs[stage.id] = await executeActivity(runStageActivity, {
      stage,
      upstream: outputs,
      workflowInputs: input.inputs,
    }, {
      startToCloseTimeout: stage.timeout ?? '10m',
      retry: { maximumAttempts: stage.retry?.max ?? 1 },
      heartbeatTimeout: '30s',
    })
  }
  return { outputs, runId: input.runId }
}
```

### 21.3 Exit criteria

- `curl -X POST /webhook/pagerduty -d @fixtures/sev1.json` starts a run.
- Run pauses at `mitigate` gate; web UI approves; run resumes.
- `pnpm conductor dry-run --mock` replays deterministically in CI.
- Killing the Temporal worker mid-run loses no state (integration-tested).
- Console shows full LLM transcript per stage.

---

## 22. Phase 2 — event bus, memory, coordinator (weeks 6–10)

**Goal**: event-driven triggering across many workflows, scoped memory with promotion, dynamic fan-out swarms.

### 22.1 Work breakdown

| # | Ticket | Detail | Dep | Est |
|---|---|---|---|---|
| P2-1 | NATS event bus abstraction | `packages/event-bus` — wraps `nats.js`, subject convention `conductor.<orgId>.events.<source>`, durable consumers, backpressure. | P1 done | 3d |
| P2-2 | Ingest → NATS | `apps/ingest` publishes normalized events to NATS (removes direct Temporal start from P1). | P2-1 | 2d |
| P2-3 | Trigger Router service | `apps/trigger-router` consumes NATS, matches events against registered triggers, starts Temporal workflows. Supports `event`, `cron` (Temporal schedules), `manual`, `chain`. | P2-1, P2-2 | 5d |
| P2-4 | Memory manager — git store | `packages/memory-mgr` — clone org memory repo, watch pushes via webhook, rebuild tantivy index, serve reads by scope. | P1 done | 5d |
| P2-5 | Memory manager — writes | `writeMemory({ scope, type, name, description, body })` → commits + pushes. Promotion API opens PR narrow → broader. | P2-4 | 4d |
| P2-6 | Memory relevance selector | Sonnet call per stage; top-K from indexed frontmatter; cached per run. | P2-4 | 3d |
| P2-7 | Memory in `runStage` | Wire `agent-runtime`'s memory API to `memory-mgr` per stage. | P0-4, P2-6 | 2d |
| P2-8 | Coordinator stage runner | `packages/coordinator` — stages of type `coordinator` get `TeamCreate` / `SendMessage` / `TeamDelete` / `SyntheticOutput`; each worker = child Temporal workflow. | P1 done | 5d |
| P2-9 | Worktree farm | `packages/worktree-farm` client + `infra/helm/worktree-pool` DaemonSet. Allocate/return worktree from pod-local bind mount. | P1 done | 5d |
| P2-10 | Hook types v1 | `command`, `prompt`, `http`, `agent` executors wired to all 27 `HOOK_EVENTS`. | P0-4 | 4d |
| P2-11 | Deferred tool loading | `ToolSearch` activated once plugin tool count pushes MCP descriptions past 10% context-window threshold. | P0-4 | 2d |
| P2-12 | Slack approval broker | Slack app, interactive-message button → Temporal signal. Replaces web-only gate in default flow. | P1-7 | 4d |
| P2-13 | Multi-tenant namespacing | Temporal namespace per org · NATS subjects per org · trace-store prefix per org · memory-repo per org. | P2-3 | 4d |
| P2-14 | Integration tests | P1 still green after Ingest→NATS; Slack gate works; coordinator spawns 3 workers in 3 worktrees without conflict; memory write in run A visible in run B after promotion. | all above | 4d |

### 22.2 Exit criteria

- Dynamic fan-out: coordinator stage receiving `affected_services: [a,b,c]` spawns 3 workers, isolated worktrees, aggregated results.
- Memory lifecycle: stage writes `project:payments` memory → another workflow reads it next run; promoted to `team:payments` via PR → team-wide.
- Slack button approves a gate in < 200ms end-to-end.
- 300-tool plugin demonstrably uses deferred loading.
- All P1 smoke tests still pass.

---

## 23. Phase 3 — Platform (weeks 10–16)

**Goal**: multi-tenant SaaS with marketplace, OPA policy, SSO/RBAC, polished trace UI, fleet-scale remote execution.

### 23.1 Work breakdown

| # | Ticket | Detail | Dep | Est |
|---|---|---|---|---|
| P3-1 | WorkOS SSO | `packages/auth` + Next.js middleware. SAML/OIDC/Google/Okta. | P2 done | 4d |
| P3-2 | RBAC | Org/Team/Project roles: owner/admin/developer/viewer. Enforced at API + UI. | P3-1 | 5d |
| P3-3 | Policy engine | `packages/policy-engine` — OPA sidecar (publish-time) + OPA-WASM (runtime). Rules in git per org. | P2 done | 7d |
| P3-4 | Marketplace service | `apps/marketplace` — signed-manifest publish, index, install API, auto-update. | P2 done | 6d |
| P3-5 | Plugin SDK | `packages/plugin-sdk` — scaffolder, typed manifest, local dev server, publish CLI. | P3-4 | 4d |
| P3-6 | Trace UI v1 | Full transcript viewer, stage timeline, cost/token attribution, two-run diff. | P2 done | 7d |
| P3-7 | Remote stage execution | Ephemeral runtime-pod fleet, autoscaled by queue depth. gRPC+TLS dispatch. Ports `RemoteSessionManager` patterns. | P2 done | 7d |
| P3-8 | Reference plugins (5) | `sre`, `security`, `release`, `comms`, `data-pipeline` — real MCP servers, agent profiles, ≥ 3 workflows each, tests. | P3-5 | parallel, ~6d each |
| P3-9 | Billing metering | Record stages / tokens / runs / LLM cost. Emit to billing pipe (no charges yet). | P2 done | 5d |
| P3-10 | Docs site | Docusaurus in `docs/`. Getting started · workflow authoring · plugin authoring · operator guide. | P3 done | 5d |
| P3-11 | Security review | External audit: auth, secret handling, policy-bypass paths, MCP isolation. | P3-1..P3-8 | external, 2w |

### 23.2 Exit criteria

- 10 design-partner orgs onboarded, each running ≥ 1 workflow daily.
- Marketplace has the 5 reference plugins installable via `conductor plugin install`.
- Policy engine blocks at least one documented misuse class in a tabletop.
- External security review has no unresolved criticals.
- Docs site live at public domain.

---

## 24. Phase 4 — Scale & intelligence (week 16+, ongoing)

Tracked as independent initiatives, not a fixed timeline:

- **Memory promotion automation** — usage stats + confidence scores trigger automatic PRs from narrow → broader scope.
- **Workflow authoring agent** — `conductor new workflow "triage Sentry errors"` produces a draft YAML.
- **Cost-aware scheduling** — cheaper model for low-risk read-only stages; Sonnet fallback on Opus budget exhaustion.
- **Workflow chaining marketplace** — buy/sell composable workflows with revenue share.
- **Multi-region execution** — regional Temporal clusters, NATS federation, memory-repo regional replicas.

---

## 25. Cross-cutting concerns

### 25.1 Testing strategy

| Layer | Tool | Where | Runs |
|---|---|---|---|
| Unit | Vitest | Each package | Every PR |
| Integration | Vitest + Testcontainers | `apps/*/tests/integ`, `packages/*/tests/integ` | Every PR |
| Workflow dry-run | `conductor dry-run --mock` | CI matrix on all `workflows-examples/` | Every PR |
| E2E | Playwright | `tests/e2e/` | Merge to `main` |
| Load | k6 | `tests/load/` (staging) | Nightly |
| Chaos | Toxiproxy + pumba | `tests/chaos/` (staging) | Weekly |

Coverage targets: packages ≥ 80%, apps ≥ 60%. E2E scenarios cover all six nouns.

### 25.2 CI/CD pipeline

`.github/workflows/`:
- `pr-check.yml` — typecheck, lint, unit, integ (Turbo-cached matrix)
- `e2e.yml` — full docker-compose stack + Playwright
- `release.yml` — on tag: publishes packages + Helm charts + Docker images + docs site
- `deploy-staging.yml` — auto-deploy `main` → staging
- `deploy-prod.yml` — manual-approval gate → prod

Images: distroless, signed with cosign, tagged by git SHA. Helm chart versions follow Changesets.

### 25.3 Observability

- OpenTelemetry SDK everywhere, auto-instrumented for HTTP/gRPC/Postgres/NATS.
- Custom spans: `stage.execute`, `gate.wait`, `memory.select`, `tool.call`, `plugin.mcp.roundtrip`.
- Temporal `runId` = OTel `trace_id` for end-to-end correlation (scheduler → runtime → MCP → external).
- Grafana dashboards: per-workflow run counts, p50/p95/p99 latency per stage, error rates, token cost.
- Structured JSON logs → Loki.

### 25.4 Security

| Concern | Control |
|---|---|
| Auth | SSO (SAML/OIDC); no local passwords in prod tenants |
| Secrets | Vault; never in env files; MCP servers get short-lived tokens per run |
| Supply chain | Containers cosign-signed; Helm charts signed; plugin manifests signed via Sigstore (Phase 3) |
| Transport | mTLS internal; TLS 1.3 external |
| Tenant isolation | Temporal namespace per org · NATS subject ACLs · S3 prefixes · K8s NetworkPolicies |
| Prompt injection | Tool-output sanitizer strips control sequences + flagged patterns; hooks observe for exfil attempts |
| Worktree escape | Read-only rootfs except worktree mount; seccomp denies `mount`/`ptrace`/`reboot` |
| PII | Optional pre-write redaction rules per org on trace store |

### 25.5 Documentation

- `docs/architecture/` — mirror of Part I.
- `docs/workflow-authoring/` — YAML reference, examples, template-expression guide.
- `docs/plugin-authoring/` — SDK docs, manifest reference, publishing guide.
- `docs/operator/` — deploy, scale, backup/restore, incident runbooks.
- ADRs in `docs/adr/NNNN-title.md`.

---

## 26. Team & roles

Minimum viable team to hit Phase 3 in 16 weeks:

| Role | Count | Focus |
|---|---|---|
| Tech lead / runtime engineer | 1 | Harness extraction, `agent-runtime`, agent semantics |
| Backend (Temporal + NATS) | 2 | Scheduler, trigger-router, ingest, approval-broker |
| Backend (data + memory) | 1 | Memory manager, trace store, policy engine |
| Frontend | 1 | Console, docs site |
| DevOps / platform | 1 | Helm, CI/CD, observability, security |
| Product / DX | 1 | Workflow YAML UX, CLI ergonomics, plugin SDK, docs |
| Design-partner engineer | 1 | Reference plugins (SRE/security/release), partner onboarding |

8 engineers. Legal + external security reviews are contracted as needed.

---

## 27. Risk register

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R-1 | Decompiled CC source not legally reusable | Blocks P0 | Legal review day 1; fallback = rebuild on `@anthropic-ai/claude-code-sdk` + MCP SDK |
| R-2 | Bun intrinsics break under Node/esbuild | 2–5d delay in P0 | Use existing `transform.mjs` + stub-modules script; buffer 2d |
| R-3 | Temporal learning curve | Slower P1 | Spike in week 1; bootcamp videos; reference sample apps |
| R-4 | MCP ecosystem gaps for target domains | Thin plugins | Open-source 5 reference MCPs ourselves; contribute to `modelcontextprotocol/servers` |
| R-5 | Prompt injection via MCP tool results | Security incident | Sanitizer in runtime + classifier hooks in P2 |
| R-6 | Cost overrun on full-transcript traces | Infra cost | Cold-tier to Glacier after 30d; per-org caps with alerts |
| R-7 | Memory repo write contention | Data loss | Memory writes serialized per scope via Temporal; git handles concurrent branches |
| R-8 | Worktree pod saturation | Workflow stalls | HPA on worktree DaemonSet; SLA on worktree-acquisition timeout |
| R-9 | OPA policy latency on hot path | Slow tool calls | OPA-WASM inline eval (sub-ms); cache keyed on `(tool, input-hash)` |
| R-10 | Design-partner churn from buggy gates | Lost feedback | Thorough P1 gate testing; high-fidelity Slack UX before invite |

---

## 28. Milestones

| Milestone | Offset from kickoff | External artifact |
|---|---|---|
| M0: Runtime library alpha | Week 3 | `@conductor/agent-runtime@0.0.1` on private npm |
| M1: Internal Incident-Commander demo | Week 6 | Video: webhook → gate → postmortem |
| M2: Design-partner preview | Week 10 | 3 partners running workflows in staging |
| M3: Public beta | Week 16 | Domain live, marketplace open, docs complete |
| M4: GA | Week 24 | SOC2 Type II in progress, SLAs published, Phase 4 active |

---

## 29. Day-one actions

1. Legal sign-off on vendoring decompiled CC source. If blocked → pivot to Anthropic SDK + MCP SDK (+1 week).
2. Provision: GitHub org, private npm (GitHub Packages), staging cluster (GKE/EKS), domains.
3. Create `conductor/` monorepo; land P0-1 skeleton within 48h.
4. Start P0-2 (vendoring), P0-5 (mock MCP), P0-6 (mock LLM) in parallel.
5. Weekly demos every Friday starting week 1; all-hands design review at end of each phase.

---

## 30. Global acceptance criteria

Conductor Phase 3 ships when:

1. A workflow author writes YAML, runs `dry-run --mock`, commits, and it auto-deploys.
2. An operator installs a marketplace plugin and immediately authors a workflow using its tools/agents.
3. A webhook-triggered workflow runs durably (survives worker restart) with a human-gated stage surfaced in Slack.
4. A coordinator stage fans out dynamically over N worktrees in parallel.
5. A memory written in workflow A's run is visible to workflow B's next run after promotion.
6. Every LLM turn of every run is retrievable from the trace store for ≥ 90 days.
7. Policy rules can block a specific tool call at runtime across all workflows in an org.
8. External security audit has zero unresolved criticals.

Until every box is checkable, we are pre-GA.

---

## 31. Cleanup note

During the drafting of this implementation plan I inadvertently wrote an earlier copy to `/Users/karna/.claude/plans/conductor-implementation-plan.md`. That stray file duplicates Part II and can be deleted once plan mode ends. No operational impact.
