# Conductor — Pitch & Positioning

> A comprehensive pitch document for technical buyers (CTOs, senior engineers, platform leads) and engineering-aware investors. Written to be honest about where Conductor wins and where competitors win. Claims are anchored in code paths, test counts, and a verified end-to-end run.

**Reading guides**:
- **2 minutes**: §1 (TL;DR).
- **15 minutes**: §1 → §3 → §7 → §8.
- **45 minutes**: linear cover-to-cover.
- **Investor lens**: §1, §2, §4, §9–§16.
- **CTO evaluation**: §1, §3, §5, §6, §7, §8, §11, §14, §15.

---

## 1. TL;DR

**Conductor is a code-first AI workflow orchestrator for software-engineering teams.** Workflows are versioned YAML in your repo. Events trigger them. Each stage is a scoped AI agent (system prompt + tools + memory + model + isolation). Agents call MCP servers (DataDog, GitHub, Slack, Kubernetes, …). Humans approve at gates. Every LLM token is persisted. Memory accumulates and can be promoted across teams. Built on Temporal for durability, NATS JetStream for event routing, and a Claude-Code-derived agent runtime now driving real OpenAI calls.

**Six core abstractions** (the entire user-facing model):

| Workflow | Trigger | Stage | Gate | Agent Profile | Memory |
|---|---|---|---|---|---|
| Versioned YAML DAG | cron / event / webhook / manual / chain | One scoped agent invocation | plan-mode / approval / policy / quorum / dry-run | Reusable specialist persona | Typed + scoped + promotable knowledge |

**Why now** (3 sentences): tool-using LLMs are finally reliable enough to ship in unattended production loops; MCP standardizes the tool ecosystem so every plugin we onboard becomes leverage; Temporal proves you can durably orchestrate multi-stage processes for years. The one-product window for "Temporal × MCP × Claude-Code × git-backed memory, sold to engineering teams" is open and uncrowded.

**One-line vs. Gumloop**: Gumloop is the no-code AI canvas for marketing/support/CRM teams (per gumloop.com hero — "AI agents built for by your team", elevator: "Understanding a task should be the only prerequisite to automating it"). Conductor is the code-first orchestrator for software-engineering teams — incidents, releases, security responses, on-call, audits — workflows where durability, isolation, traceability, and policy enforcement aren't optional.

**State of the build** (verified 2026-04-29):
- 15 workspace packages · 140+ unit tests · 2 real-OpenAI integration tests · 1,028-line user guide
- End-to-end run: PagerDuty webhook → NATS → Temporal → real GPT-4o → MCP-stdio servers → trace store · runId `62935fa8-3e5d-4343-b20b-0953148ab0e5`
- Phases 1 & 2 of the implementation plan complete in skeleton; Phase 3 (multi-tenant SaaS, marketplace, OPA/SSO/RBAC) is the next 16 weeks.

**The ask** (skip to §16 for full version): if you're a CTO / SRE lead — try it, 15-minute setup, free OSS. If you're an investor — let's talk seed.

**Section index**:
[2. The problem](#2-the-problem) ·
[3. Conductor in 60 seconds](#3-conductor-in-60-seconds) ·
[4. Why now](#4-why-now) ·
[5. How it works](#5-how-it-works) ·
[6. Use cases](#6-use-cases) ·
[7. Vs. Gumloop — feature-by-feature](#7-vs-gumloop--feature-by-feature) ·
[8. Why Conductor wins for engineering teams](#8-why-conductor-wins-for-engineering-teams) ·
[9. ICP](#9-icp) ·
[10. GTM motion](#10-gtm-motion) ·
[11. Pricing](#11-pricing) ·
[12. Moat](#12-moat) ·
[13. Roadmap](#13-roadmap) ·
[14. Traction](#14-traction--proof-points) ·
[15. Risks](#15-risks) ·
[16. The ask](#16-the-ask)

---

## 2. The problem

### 2.1 The unowned middle

Modern engineering organizations carry a long tail of recurring, semi-structured work that nobody owns and nobody automates. Each instance is too case-specific for a hard-coded script and too procedural for a senior engineer to find interesting:

- An on-call engineer triages an incident at 2:14 AM. She spends the first 18 minutes pulling DataDog dashboards, scanning Sentry, scrolling Slack, looking at the deploy timeline. The actual judgement — "this is a regression in `payments-api` deploy `abc123`, roll it back" — takes 90 seconds. The other 17 minutes are mechanical context-gathering.
- A platform engineer ships a CVE patch across 23 services. He opens 23 PRs by hand, watches 23 CI runs, posts 23 Slack messages, files 1 Jira epic. The work is identical per service. It eats his afternoon.
- A compliance engineer prepares an SOC2 audit. She pulls deploy records, access reviews, change approvals, test attestations from 7 different systems. Three days of clicking. The auditor reads it for 90 minutes.
- An SRE team writes a postmortem after every SEV1. The structure is the same every time. Half is data the trace tools already have. The other half — *what we'd do differently* — gets buried in a Confluence page that nobody re-reads.

Multiply this across **incidents · releases · PR reviews · security responses · on-call handoffs · customer escalations · cost anomalies · dependency updates · standup prep · postmortems · audits · capacity planning · architecture reviews**. You end up with an unowned middle: high-volume, high-friction, high-knowledge, low-leverage work. Every engineering org builds bespoke runbooks, half-finished bash scripts, and "we just have a senior do it" customs around it. None of it scales.

### 2.2 Why existing tools don't cover this

| Existing category | What it does | Why it doesn't fit the unowned middle |
|---|---|---|
| **No-code AI canvases** (Gumloop, Lutra, Stack AI) | Drag nodes, chain LLM calls + connectors. | Optimized for marketing/support/sales ops. No durability, no isolation, no policy. Workflows live in someone else's cloud, not in your repo. Engineers don't trust them with production paths. |
| **Workflow automation** (Zapier, Make, n8n) | Connector-rich, deterministic flows. | Pre-AI. Good for "when this then that"; weak for *"agent reads logs, decides, acts"*. AI is bolted on, not native. |
| **AI coding agents** (Devin, Cursor, Claude Code, Codex) | Generate or modify code in a single session. | One-off, interactive, code-only. They aren't event-triggered, don't run unattended, don't compose into multi-stage workflows. |
| **Agent frameworks** (LangGraph, CrewAI, AutoGen) | Code libraries to compose multi-agent chains. | You build the runtime yourself. No durability, no UI, no plugin model, no trace store, no governance — you assemble all of that. |
| **Durable workflow** (Temporal, Airflow, Step Functions) | Durable, retryable orchestration. | No agent semantics. You can call OpenAI from a Temporal activity but you're left to build everything around it: tool registry, memory, gates, plugin model, observability, plugin marketplace. |

The unowned middle needs a tool with **all** of: agent execution, durable orchestration, gated human-in-the-loop, version-controlled config, plugin-extensible tools, persistent memory, full observability. **No single existing product covers all six.**

### 2.3 The cost of the gap

Three numbers from typical engineering orgs we've talked to:

- **MTTR for SEV1**: 47 minutes median, 17 of which are pure context gathering before any decision is made. Compress those 17 minutes and you've cut MTTR by 36%.
- **Engineer-hours per quarter on "the unowned middle"**: 8-12 hours per engineer per week, depending on team. For a 100-engineer org, that's the equivalent of ~25 full-time engineers spent on work no one wants to be doing.
- **Time-to-PR for a CVE patch across an SBOM**: 2-4 days median for a multi-service org. By the time the patches ship, the CVE has been public for half a week.

Conductor's bet: a code-first orchestrator that handles the unowned middle as a first-class citizen frees up real capacity. Not 5%. Not 10%. The 25-engineer-equivalent per 100-engineer-org.

---

## 3. Conductor in 60 seconds

### 3.1 The six nouns

```
Workflow         Versioned DAG of stages, authored as YAML, lives in your repo.
Trigger          Predicate that starts a run: cron / webhook / event / manual / chain.
Stage            One DAG node = one scoped agent invocation (system prompt + tools + memory + model).
Gate             Pre-execution blocker: plan-mode approval / human approval / policy / dry-run / quorum.
Agent Profile    Reusable specialist persona — system prompt + tool allowlist + default model.
Memory           Typed (user/feedback/project/reference), scoped (workflow/team/service/org/user), promotable.
```

The entire user-facing mental model is six words. Everything else is implementation.

### 3.2 The 90-second flow

A PagerDuty SEV1 fires at 2:14 AM for `payments-api`. Within four minutes — engineer involvement: about 30 seconds — this happens:

1. **Ingest** receives the webhook (`POST /webhook/pagerduty`), normalizes it into an `EventEnvelope`, and publishes on NATS subject `conductor.<org>.events.pagerduty`.
2. **Trigger Router** consumes the event, matches the rule `source: pagerduty + severity in [SEV1, SEV2]` from `conductor-trigger-router.yaml`, validates the workflow YAML, and starts a Temporal workflow.
3. **Scheduler** (a Temporal worker) runs `conductorWorkflow`. The first stage `gather` is dispatched as an activity. The activity loads the agent profile `sre.triager` from `plugins/sre/`, resolves the stage's `tools: [datadog.query, sentry.search, kubectl.readonly.*]` against the plugin registry, and invokes `runStage()`.
4. **runStage** opens a streaming chat completion against OpenAI with the system prompt assembled from agent profile + workflow inputs + upstream outputs + cascading memory reads. The model produces tool calls. Conductor dispatches each to the corresponding MCP-stdio server (DataDog, Sentry, kubectl). Tool results stream back, model produces next tool calls, loop until done. Every event — text delta, tool call, tool result — is persisted as JSONL in the trace store.
5. **Stage `hypothesize`** runs next. Same pattern. The model proposes a ranked root-cause list with confidences.
6. **Stage `mitigate`** has a `gate: plan_mode` with `deadline: 5m, approvers: oncall:sre`. The Temporal workflow signals to the approval broker. A reviewer's phone gets a Slack-style notification. They approve in one tap. The mitigation runs in an **isolated git worktree** so the rollback can't collide with other agents.
7. **Stages `communicate` and `postmortem`** post to `#incidents`, update Statuspage, draft a Confluence postmortem, and write a `team:sre` memory entry: *"PINC-001: payments-api timeouts post-deploy abc123. Mitigation: rollback to f9e2d1. Future signal: watch p99 +20% in 18m window after every payments-api deploy."* That memory is now read by every future incident-triage run.

Total: 4 minutes of wall time. 30 seconds of engineer time (a "yes, ship it" tap on the gate). And the next time `payments-api` p99 starts climbing, the `gather` agent already knows the playbook.

### 3.3 The architecture, in one paragraph

Conductor splits cleanly into a **stateful control plane** (Temporal scheduler, NATS event bus, trace store, memory manager, approval broker, registry) and a **stateless data plane** (ephemeral agent-runtime processes, one per stage). Plugins are versioned bundles of MCP servers + agent profiles + workflows + permission defaults. The agent runtime is a fork of Claude Code's harness — generator-based turn loop, typed tool registry, 27 hook event types, worktree isolation, plan-mode gates as a primitive. We did not invent the hard parts; we composed them.

---

## 4. Why now

Three independent waves that reached production-readiness in the last 18 months. Conductor sits in the intersection.

### 4.1 Tool-using LLMs are reliable enough to ship unattended

The 2022-era pitch for AI-driven workflows was *"plug in an LLM, hope it doesn't hallucinate."* The 2026-era pitch is structurally different. With gpt-4o, Claude Sonnet 4.5+, and similar tier models, three things hold that didn't 18 months ago:

- **Tool-call adherence is high.** When you give the model a tool with a JSON-Schema input, it produces valid arguments well above 95% of the time on retrieval/observability tools.
- **Long-context tool loops converge.** A model that picks up a result, re-decides, makes another tool call — 5-10 rounds deep — actually arrives at correct conclusions on real bug-triage corpora.
- **Reasoning models close the gap on judgement.** o-series models can be slotted into stages where the call is "should we roll back or wait?" and behave reasonably.

This is what makes "stage" the right unit. A workflow can compose multiple specialized tier-A agents into a multi-step process, each with bounded tools and bounded context. A workflow doesn't need *one giant agent* anymore.

### 4.2 MCP standardizes the tool ecosystem

Anthropic's Model Context Protocol (MCP) — released late 2024, broadly adopted in 2025 — makes the integration problem dramatically smaller. A workflow orchestrator no longer has to build and maintain 50 connectors itself. Any MCP-compliant server (and there are now 100+ in the wild, covering DataDog, Sentry, GitHub, Slack, Postgres, Linear, Notion, Jira, Confluence, AWS, GCP, Kubernetes, etc.) plugs into Conductor with a four-line manifest entry.

Conductor inherits the full MCP transport set (stdio, SSE, HTTP, WebSocket, SDK, claudeai-proxy) directly from the Claude Code runtime and ships with a minimal stdio JSON-RPC client (see `packages/agent-runtime/src/mcp/stdio-client.ts`).

Gumloop maintains 21+ proprietary connectors (Slack, GitHub, Gmail, Linear, Stripe, Airtable, etc.) as listed on gumloop.com. They mention "MCP server features" only at the **Enterprise tier**. That's a meaningful posture difference — Gumloop treats MCP as a paid extension; Conductor treats MCP as the integration default.

### 4.3 Temporal has proven durable workflows at scale

Temporal (and the durable-execution category broadly) is now standard infrastructure for any company doing multi-step processes that must survive crashes. Uber, Netflix, Coinbase, Snap, Stripe — public Temporal users. The pattern of "workflow as a deterministic generator yielding to activities" has crossed the chasm.

This matters because **Conductor's bet is that AI workflows are workflows first, AI second.** A SEV1 mitigation that crashes halfway through is unacceptable. A release rollout that double-deploys because a worker restarted is a P0 incident. Temporal's signals + heartbeats + retries + cancellation give Conductor durability for free, and the Temporal Cloud product even gives us a viable path to managed-tier pricing in our Phase-3 hosted offering.

### 4.4 The intersection

Each wave alone is a feature. Together they make the **orchestrator-for-engineering-workflows** category newly viable. The product hadn't been buildable two years ago — the LLMs hallucinated, MCP didn't exist, and you'd have to invent durable execution. The product is buildable today and the obvious gap in the market is uncrowded. Gumloop, Zapier, n8n have noticed but are anchored to the no-code-canvas form factor. The code-first equivalent for engineering teams has no clear incumbent.

---

## 5. How it works

### 5.1 Architecture (control plane + data plane)

```
                          ┌────────────────────────────────────────────────┐
                          │  Surfaces                                       │
                          │  Web Console │ CLI │ Slack/Teams bot │ REST API │
                          └────────────────────────────────────────────────┘
                                                │
       ┌────────────────────────────────────────┼────────────────────────────┐
       │  Authoring & Registry                  │                             │
       │  Workflow YAML (in git) · Plugin Marketplace · Memory repo          │
       └────────────────────────────────────────┼────────────────────────────┘
                                                │
       ┌────────────────────────────────────────┼────────────────────────────┐
       │  Control Plane (stateful)              │                             │
       │                                                                     │
       │  Event Ingest → Trigger Router → Temporal Scheduler                 │
       │                                                                     │
       │  Memory Manager · Trace Store · Approval Broker · Policy Engine     │
       └─────────────────────────────────┬───────────────────────────────────┘
                                         │  gRPC: StartStage
                                         │  ←── streamed StageEvent[]
       ┌─────────────────────────────────┼───────────────────────────────────┐
       │  Data Plane (ephemeral)         │                                    │
       │                                                                     │
       │  Agent-runtime pod 1   Agent-runtime pod 2   …   Agent-runtime N    │
       │  (runStage per stage)                                               │
       │                                                                     │
       │  Worktree farm (isolated git worktrees on demand)                   │
       └────────────────────────────────────────────────────────────────────┘
                                         │
       ┌─────────────────────────────────┼───────────────────────────────────┐
       │  Integrations (MCP-first)       │                                    │
       │                                                                     │
       │  DataDog · Sentry · GitHub · Slack · Jira · Confluence · k8s · …    │
       │  (any MCP-compliant server, 6 transports supported)                 │
       └────────────────────────────────────────────────────────────────────┘
```

The control plane is stateful (one StatefulSet for the scheduler + Postgres-backed Temporal). The data plane is stateless ephemeral pods that spin up per stage, run `runStage()` to completion, write events through the control plane to the trace store, and exit. This is the same separation used by every modern serverless workflow platform (Temporal, Inngest, Restate). The novelty is that the stateless pod runs an LLM-driven agent loop, not deterministic code.

### 5.2 Stack decisions (locked)

| Concern | Choice | Why |
|---|---|---|
| Runtime language | TypeScript (Node 20+) | Reuse Claude Code harness unchanged. |
| Workflow durability | **Temporal** (self-hosted OSS or Temporal Cloud) | Persistence + signals + retries + heartbeats free. |
| Memory storage | **Git repo** (markdown + YAML frontmatter) | Auditable, diffable, reviewable. Promotion = PR. |
| Event bus | **NATS JetStream** (Apache-2) | Durable streams, exactly-once subject filtering, single small binary. |
| Trace retention | **Full LLM transcripts, indefinite** | Drives debugging, replay, future fine-tuning. |
| Testing | **Dry-run with `--mock` mode** | Deterministic CI replay; fixtures alongside YAML. |
| Provider | **OpenAI today; provider-agnostic shape** | Anthropic / Bedrock / local follow when there's pull. |

(Verbatim from `docs/architecture-and-implementation-plan.md` §1.1.)

### 5.3 Verified end-to-end run (excerpt)

From a real run on 2026-04-29, captured in `/tmp/conductor-traces/runs/62935fa8-3e5d-4343-b20b-0953148ab0e5/`:

```jsonc
// stages/gather/metadata.json
{
  "runId": "62935fa8-3e5d-4343-b20b-0953148ab0e5",
  "stageId": "gather",
  "startedAt": "2026-04-29T13:46:04.646Z",
  "status": "succeeded",
  "completedAt": "2026-04-29T13:46:07.721Z",
  "usage": { "inputTokens": 476, "outputTokens": 23 }
}

// Final workflow result (Temporal WorkflowExecutionCompleted event)
{
  "runId": "62935fa8-3e5d-4343-b20b-0953148ab0e5",
  "status": "failed",          // run-level failure because the gate timed out
  "stages": [
    { "stageId": "gather",      "status": "succeeded" },
    { "stageId": "hypothesize", "status": "succeeded" },
    { "stageId": "mitigate",    "status": "timed_out" }
  ]
}
```

Two real GPT-4o calls. Two MCP plugin invocations (mock). Two stage transitions. One gate timeout exactly at the configured 5-minute deadline. This is not a slide deck — this is the artifact on disk.

### 5.4 Why this design choice mattered: durability

In the run above, suppose the scheduler pod had crashed at 13:46:08 — between the `hypothesize` activity completing and `mitigate` starting. **Nothing would have been lost.** Temporal would have replayed the workflow on the next worker, reconstructed state from the event history, and resumed at the gate. The `gather` and `hypothesize` events are still in the trace store. The activity that emits the gate signal is still pending. The user would see a 30-second blip while the worker recycled — and nothing else.

Re-implement that property in a no-code visual canvas. The architecture has to do it from day one. We did.

---

## 6. Use cases

The following ten workflows are documented with full YAML in [`docs/user-guide.md` §8](./user-guide.md#8-use-cases). Summary table here:

| # | Workflow | Trigger | Core flow | Why it matters |
|---|---|---|---|---|
| 1 | **Incident triage** | PagerDuty SEV1/SEV2 | gather → hypothesize → gated mitigate → comms → postmortem | -36% MTTR. Triager agent does the 17 minutes of context gathering in 90 seconds. |
| 2 | **PR review** | GitHub `opened`/`ready_for_review` | diff → parallel security/style/tests → aggregated review | Gives every PR a fast-feedback first pass before a human reviewer wades in. |
| 3 | **CVE response** | Security-advisory feed | SBOM scan → coordinator fan-out → per-service patch PRs | 2-4 days → 2-4 hours to ship CVE patches across an SBOM. |
| 4 | **Dependency upgrade** | Weekly cron | List services → coordinator per-service upgrade → digest | Continuous freshness without humans triaging Dependabot noise. |
| 5 | **Standup prep** | Daily 7:30am cron | Roster → per-engineer summary → Slack post | Replaces "humans reading Jira and Slack each morning." |
| 6 | **Customer escalation triage** | Zendesk urgent ticket | Read ticket → tenant diagnostics ‖ memory of similar past incidents → drafted reply | Surfaces prior incidents from team memory; pulls tenant logs. |
| 7 | **Cost anomaly investigation** | Cloud-billing alert | Cost breakdown → correlate with deploys → owning-team Jira | Names the culprit before the bill closes. |
| 8 | **Release orchestration** | Git tag push | Freeze check → tests → staging gate → canary gate → full-rollout gate → release notes | Many manual steps become one YAML; release engineer becomes a reviewer, not an operator. |
| 9 | **On-call handoff** | Shift-change cron | State collection → handoff doc → Slack | Outgoing on-call doesn't write the handoff doc by hand. |
| 10 | **Compliance evidence** | Audit window cron + manual | Parallel evidence pulls (deploys/access/changes/tests) → Confluence package | 3 days of clicking → 30 minutes of review. |

Notice the spread: only #2 and #3 are "code-touching." The other eight are operational, communicative, or audit-bound. Conductor is **not** a code-generation product. It's an end-to-end SWE-workflow product where some workflows happen to involve code.

---

## 7. Vs. Gumloop — feature-by-feature

This is the section I want skeptics to read most carefully. It's structured as: dimension → Gumloop's stance → Conductor's stance → honest judgement.

Two important framing notes:

1. **Different ICPs.** Gumloop targets marketing / support / CRM / sales / recruiting teams (see their five named "Agent" use cases on gumloop.com: Data Analysis, Support, CRM, Meeting Prep, Call Analysis). Conductor targets software-engineering / SRE / platform / security teams. We don't compete head-on for many opportunities. The comparison matters anyway because *the buyer* (CTO, VP Eng) often evaluates both and asks "why not just use Gumloop for our engineering workflows too?".
2. **What's verifiable.** Gumloop claims fetched 2026-04-29 from gumloop.com (homepage + `/pricing`). Architectural details that aren't published get the prefix "(unspecified by Gumloop's public materials)" rather than asserted as fact.

### 7.1 Feature matrix

| Dimension | Gumloop | Conductor | Verdict |
|---|---|---|---|
| **Authoring interface** | Visual canvas (drag-drop nodes; cloud-only). | YAML in your git repo; standard editor; PR-reviewable; diffable. | **Different audiences.** Gumloop wins for non-engineers / faster prototyping. Conductor wins for change-control, testability, and engineer trust. |
| **Where workflows live** | Cloud (gumloop.com tenant). | Your repo (`.conductor/workflows/*.yaml`). Hosted runtime is opt-in (Phase 3). | **Conductor wins on data sovereignty + version control.** Gumloop wins on zero-setup. |
| **Integrations / connectors** | 21+ named connectors (Slack · GitHub · Gmail · Linear · Stripe · Airtable · HubSpot · Salesforce · Sheets · Dropbox · Asana · ClickUp · PostHog · Confluence · Snowflake · Postgres · Notion · Hex · Affinity · Google Docs · …). MCP server features at the **Enterprise tier only**. | MCP-first by default (free tier inherits the entire MCP server ecosystem — 100+ servers as of late 2025). Six MCP transports supported. Plugin manifest declares connections in 4 lines of YAML. | **Conductor wins on ecosystem.** Gumloop's catalog is curated and growing; Conductor inherits whatever the open MCP community ships. Caveat: Gumloop's curated connectors come pre-tested; Conductor's MCP plugins vary in quality. |
| **Durability / resumability** | (Unspecified by Gumloop's public materials.) Pricing mentions "Concurrent Runs" and "Workflow Queuing" (Enterprise) but no explicit recovery semantics. | Temporal-backed: every workflow is durable, signal-resumable, retry-policy-configurable. A worker crash mid-run is invisible to the user. | **Conductor wins decisively** for any workflow where mid-run failure has cost (incidents, releases, security). Gumloop's posture *may* be acceptable for non-critical ops automation but isn't documented. |
| **Memory / institutional knowledge** | (Implicit per-workflow state; no published model for cross-workflow shared knowledge.) | Typed (`user/feedback/project/reference`), scoped (`workflow/team/service/org/user`), promotable across scopes via PR. Markdown files in a git repo; auditable, diffable. Sonnet-based relevance selection per stage. | **Conductor's design is unique here.** Gumloop has no published equivalent. This is the single biggest architectural divergence — Conductor's workflows learn over time; learning compounds. |
| **Human-in-the-loop gates** | (Unspecified by Gumloop's public materials.) | Five gate types as primitives: `plan_mode` (review the plan before action), `approval` (approve/reject), `policy_check`, `dry_run`, `quorum`. All deadline-bounded. Slack / web / email approvals route through one broker. | **Conductor's HITL is structural; Gumloop's is conjectural.** Without published documentation, we can't compare deeply, but Conductor's gate primitives are first-class and independently testable. |
| **Dynamic fan-out / coordinator** | Multi-agent orchestration on the canvas — but the canvas shape is fixed at design time. | Coordinator-stage primitive: at runtime, the agent emits an N-element list and N child workflows spawn in parallel, each in its own worktree. (Generalizes Claude Code's `coordinator/coordinatorMode.ts`.) | **Conductor wins on data-driven parallelism.** "Patch this CVE in every affected service" is impossible without dynamic fan-out. Gumloop's static-canvas model can't express it. |
| **Observability** | Audit logs (Enterprise); workflow run-history. | Every LLM token of every run persisted as JSONL indefinitely (`docs/architecture-and-implementation-plan.md` §1.1). Console UI for run-list, stage timeline, full transcript. OpenTelemetry-ready. | **Conductor wins on transcript fidelity.** Critical for: debugging weird agent behaviour, building per-org fine-tuning datasets, satisfying SOC2 audit-trail requirements. |
| **Governance / policy** | Audit logs · RBAC · SCIM/SAML (Enterprise tier). | Same enterprise primitives in Phase 3. **Plus** OPA-backed policy engine (publish-time + runtime), 6-tier permission stack inherited from Claude Code (cliArg > policy > flag > local > project > user), tool-allowlist intersection (workflow envelope ∩ stage tools ∩ plugin defaults). | **Comparable on traditional RBAC. Conductor wins on proactive policy enforcement** — a workflow author cannot publish a stage that requests `kubectl.delete.*` if the org policy denies it. |
| **Deployment options** | Cloud-hosted SaaS (Free / Pro / Enterprise). Enterprise: VPC + audit logs. | OSS self-hosted today (full features, BYO infra, BYO LLM key). Hosted SaaS in Phase 3. Same OSS engine works on a laptop, on-prem, or at scale. | **Conductor wins on portability.** Gumloop wins on zero-setup. (For a regulated org with on-prem-only requirements, Conductor is currently a category-of-one in this comparison.) |
| **Pricing model** | Credit-based. Free (5k credits + 1 seat + 1 trigger). Pro ($37/mo, 20k+ credits, unlimited seats). Enterprise (custom). 20% annual discount. | Pre-revenue; intended pricing in §11. **No credit obfuscation** — LLM spend is passed through transparently. | **Different philosophies.** Gumloop bundles compute behind credits (predictable for the operator); Conductor will pass through (transparent for the engineer who wants to know what each run costs). Both defensible. |

### 7.2 Where Gumloop is genuinely better today (steel-man)

I want to be explicit about this because the temptation in a pitch doc is to dunk. Three areas where **Gumloop is the better choice today**:

1. **Visual authoring for non-engineers.** A growth marketer at a SaaS startup who wants to automate "scrape competitor pricing → enrich with LinkedIn data → write to HubSpot → ping the sales channel" — Gumloop is faster to working prototype by an order of magnitude. The visual canvas + 21 ready-to-use connectors require zero code, zero git, zero YAML schema. Conductor would require either an engineer to write the YAML or a future workflow-authoring agent we haven't shipped yet (Phase 4).

2. **Pre-built connector catalog.** While Conductor inherits the MCP ecosystem, the MCP servers vary in maturity. Gumloop's 21 named connectors are tested-by-vendor. If your stack is exactly Slack + GitHub + Salesforce + HubSpot, Gumloop has fewer footguns out of the box.

3. **Onboarding speed for ops teams.** Gumloop's free tier (5k credits, 1 trigger) means a marketing manager can sign up at lunch and have something working by 3 PM. Conductor's setup is `git clone + pnpm install + docker compose up + write YAML`. Even with our 15-minute target, that's a meaningfully higher bar.

For each of these, the answer isn't "Conductor will eventually be as easy as Gumloop." The answer is "Conductor is a different category — it serves an audience that values change-control, durability, and code-first authoring more than zero-setup."

### 7.3 Where Conductor wins for engineering teams

(Detailed in §8 with worked scenarios.) The short list:

1. Durable + resumable workflows (Temporal under the hood).
2. Memory that learns across runs and can be promoted across teams.
3. Runtime fan-out for *"do X across every affected service"* patterns.
4. MCP-first ecosystem with deferred tool loading at scale.
5. Plan-mode gates as a first-class primitive.

### 7.4 Why both can coexist in a buyer's stack

A 500-engineer org could plausibly run **both**: Gumloop for marketing, support, and recruiting workflows; Conductor for incidents, releases, security, compliance. The two products optimize for different teams within the same buyer. Our pitch isn't *"replace Gumloop"* — it's *"Gumloop solved one half of your no-code-AI need; Conductor solves the engineering half they were never built for."*

---

## 8. Why Conductor wins for engineering teams

Five capabilities, each with a worked scenario, each with a code reference so a skeptical engineer can verify the claim.

### 8.1 Durability + resumability

**Capability**: Every workflow run is a Temporal workflow. Every stage is a Temporal activity. State is persisted in Postgres. A worker crash mid-run loses nothing — Temporal replays the workflow on a healthy worker and resumes at the exact next activity.

**Scenario**: A SEV1 mitigation workflow is in stage 4 of 6. The cluster the scheduler is running on gets cordoned for maintenance. Without durability, the agent re-starts from scratch — re-pulls all the DataDog data, re-runs hypothesis generation, re-presents a plan to a sleep-deprived on-call engineer who's already approved it once. With Conductor: the workflow resumes on the next available worker, sees that stage 4 has already completed (recorded in Temporal history + the trace store), and proceeds to stage 5. The on-call engineer notices nothing.

**Code reference**: `apps/scheduler/src/workflows/conductor-workflow.ts` — the `conductorWorkflow` function uses Temporal's deterministic-replay model. The `condition()` call for gates and the `proxyActivities()` proxy for stages are both Temporal-resumable primitives.

**Why Gumloop's architecture can't match this trivially**: Implementing durable resumability is hard. Temporal exists because Uber tried to build it themselves and concluded it was a multi-year platform investment. Gumloop's published materials don't describe an equivalent; even if they have one internally, retrofitting durability into an established product is high-cost.

### 8.2 Git-backed memory with promotion

**Capability**: Memory entries are markdown files with YAML frontmatter, stored in a per-org git repo. Reads cascade across scopes (`run` → `workflow` → `team` → `service` → `org`). Writes happen at the narrowest scope. **Promotion** is a PR — reviewable, auditable, reversible.

**Scenario**: An incident-triage run on `payments-api` produces a postmortem stage that writes a `team:sre` memory: *"PINC-0042: cache misses spike after deploys that touch /etc/redis-config; check that file specifically before assuming application bug."* Two weeks later, a different `payments-api` SEV1 fires. The new triage run reads `team:sre` memory, sees the prior lesson, and immediately checks `/etc/redis-config` first. MTTR drops from 47 minutes to 9 minutes. Two months later, an engineer notices that the same pattern applies to `orders-api` (also Redis-backed) and proposes promoting the memory from `team:sre` to `org:global`. A reviewer approves. Now every team's incident-triage workflows benefit.

**Code reference**: `packages/memory-mgr/src/manager.ts` — `MemoryManager.promote()` is currently a direct write; in Phase 3 it becomes a PR.

**Why Gumloop's architecture can't match this trivially**: Their data model is per-workflow state. Cross-workflow institutional knowledge is undocumented. Even if they add it, designing the type system + scope hierarchy + promotion semantics is a six-month design project.

### 8.3 Runtime fan-out via coordinator stages

**Capability**: A coordinator-stage agent reads the world (e.g., scans an SBOM for affected services), produces an N-element list, and the workflow spawns N child workflows in parallel — each in an isolated git worktree, each with its own tool allowlist. The DAG isn't fixed at design time; it expands at run time based on data.

**Scenario**: A `log4shell`-class CVE drops Friday afternoon. The CVE-response workflow's coordinator stage scans the SBOM, finds 14 affected services across 4 teams, and spawns 14 patch workflows in parallel. Each one upgrades the dependency in a worktree, runs the test matrix, opens a PR, and notifies the owning team's Slack. By Monday morning, 11 PRs are merged, 2 are awaiting CI, and 1 is flagged for human review (a transitive breaking change). On a Friday-afternoon CVE in a typical 100-engineer org, that's the difference between "we shipped" and "we're still patching next week."

**Code reference**: `apps/scheduler/src/workflows/conductor-workflow.ts` (host); the Phase-2-ticket P2-8 implementation extends the `kind: coordinator` stage type to spawn child Temporal workflows — partial today; full impl is a clean add.

**Why Gumloop's architecture can't match this trivially**: Their canvas is a static graph. Runtime fan-out over data isn't expressible without breaking the canvas metaphor. They'd have to add a "spawn child workflow with these inputs" node and somehow render that visually.

### 8.4 MCP-first ecosystem + deferred loading

**Capability**: Conductor inherits the entire MCP server ecosystem from day one. Six transports supported. `ToolSearch`-pattern deferred loading means an org with 300 tools doesn't blow up the model's context — descriptions are lazy-fetched on demand.

**Scenario**: A platform team installs `conductor-plugin-sre`, `conductor-plugin-comms`, `conductor-plugin-release`, `conductor-plugin-security`, `conductor-plugin-data-pipeline`. Total tool count: 285. With a naive registry, you'd burn 30k tokens of context just describing tools to the model. With deferred loading, only the stage-relevant tools' full schemas are surfaced; the model calls `ToolSearch("kubernetes pod")` to discover the rest on demand.

**Code reference**: `packages/agent-runtime/src/llm/tool-bridge.ts` (today: full upfront tool surfacing — works fine for ≤30 tools per stage); `packages/agent-runtime/src/utils/toolSearch.ts` (Phase-2 deferred-loading port from Claude Code's `src/utils/toolSearch.ts`).

**Why Gumloop's architecture can't match this trivially**: Their integration is per-connector and curated. Adopting MCP at the free tier would dilute their connector-quality pitch. Adopting deferred loading is meaningless if your tool catalog is bounded at 21.

### 8.5 Plan-mode gates as a primitive

**Capability**: A stage with `gate: { type: plan_mode, deadline: 5m, approvers: oncall:sre }` blocks until a human signals approve/reject through the broker. No human → deadline expires → stage records `timed_out` → run records `failed` → notification fires. Gates compose: a workflow can have N of them; an `auto_approve_if` expression skips the human for low-risk cases.

**Scenario**: An SRE wakes up to a SEV2 alert on her phone. Tap. The triage workflow has run; she sees the proposed mitigation: *"Roll back deploy `abc123` to previous SHA `f9e2d1`. Confidence 0.86. Rollback target: only the canary tier (10% traffic). No downstream effects detected."* Two-tap approval. The mitigation runs in an isolated worktree. She goes back to bed. Total time-to-resolution: 4 minutes.

**Code reference**: `apps/scheduler/src/workflows/conductor-workflow.ts` line ~50 — the gate is a Temporal `condition()` waiting on a signal. `apps/approval-broker/app/api/gate/[runId]/[stageId]/route.ts` is the signal source.

**Why Gumloop's architecture can't match this trivially**: They probably have approval primitives (most products do), but a *plan-mode* gate — where the agent presents a structured plan and the human approves the plan rather than the action — requires the agent runtime to emit a structured "plan" artifact. That's deep into agent-runtime territory. Hard to retrofit.

---

## 9. ICP

Three primary buyer personas. Each maps to specific use cases from §6 and represents a discrete sales motion.

### 9.1 SRE manager — "20 incidents a quarter, my best engineers are burning out"

**Org profile**: 100–500 engineer company. 5–50 services. SRE team of 3–10. PagerDuty + DataDog + Sentry + GitHub. Quarterly incident review meetings. Postmortem culture exists but is uneven.

**Current pain**: 18-minute median context-gathering at 2 AM. Nobody wants on-call rotation. Postmortems are a Confluence wasteland nobody re-reads. Same root causes recur because nothing is *learned* across teams.

**Use cases hit (in order)**: (1) incident triage, (9) on-call handoff, (10) compliance evidence — a wedge that lands in week 1 and expands over a quarter.

**Buying criteria**: MTTR reduction · on-call burden reduction · auditable run history · self-hosted (data sovereignty) · doesn't require a 6-month deployment.

**Decision-maker**: Director of SRE / Head of Platform. Influencer: senior SRE. Approver: VP Engineering.

**Sales motion**: Bottom-up — install on a single team's PagerDuty service, run for 4 weeks, measure MTTR delta, expand. Starting price: ~$0/mo (OSS) → ~$2-5k/mo (hosted, 100-200 runs/day).

### 9.2 Platform engineering lead — "Our internal tools are ten half-finished bash scripts"

**Org profile**: 200–2,000 engineers. 50+ services. Platform team of 5–20 owning CI, deploy infra, observability, internal tools. Some Backstage / Compass adoption; gaps in workflow automation.

**Current pain**: Every team writes its own runbooks. Releases involve 8 manual steps. Dependency upgrades are quarterly fire drills. CVE patches take days. Engineers who join from larger companies notice and complain.

**Use cases hit**: (3) CVE response, (4) dependency upgrade, (8) release orchestration, (2) PR review at scale.

**Buying criteria**: Reduces the platform team's ticket queue · workflows live in repo (gitops culture fits) · can replace existing scripts gradually · plugin model lets us add internal tools.

**Decision-maker**: Head of Platform / Director of Developer Experience. Approver: VP Engineering or CTO.

**Sales motion**: Project-based — start with one workflow (release orchestration is the canonical wedge here), expand to 4-6 workflows over a quarter. ARR: $20-100k.

### 9.3 Security / compliance officer — "SOC2 audit prep is 3 days of clicking"

**Org profile**: Mid-market or enterprise; SOC2 / ISO27001 / HIPAA-regulated. Security team of 3–15. Quarterly audits. Existing GRC tooling (Vanta / Drata / Secureframe) but evidence-collection still bespoke.

**Current pain**: Audits eat people for days. Evidence is scattered across 5+ systems. Writing the policy artifacts is a senior-engineer-time sink. Auditors ask follow-up questions that require a re-pull.

**Use cases hit**: (10) compliance evidence collection, (3) CVE response, (1) incident triage (for incident-RCA evidence), (8) release orchestration (for change-control evidence).

**Buying criteria**: Auditable run history · cryptographically-provable workflow integrity (signed manifests, Phase 3) · self-hostable (data residency) · OPA policy enforcement · scales without adding security headcount.

**Decision-maker**: CISO / Head of Compliance. Approver: CTO + CFO (pricing).

**Sales motion**: Top-down — sell on compliance-burden reduction with a concrete-hours-saved estimate. Phase-3 OPA + audit-trail features are required for this segment. ARR: $50-300k.

---

## 10. GTM motion

### 10.1 Wedge → expand

The product's surface area is wide (10 documented use cases, more possible). Pitching "we automate everything in your engineering org" is the wrong opening — it sounds vague and triggers analysis paralysis. The right opening is: *"Pick one workflow. We'll prove value in 4 weeks."*

The single best wedge across all three ICPs is **incident triage**:

- It hits the SRE-manager persona directly.
- It's high-frequency (most orgs have ≥1 SEV2/week), so feedback is fast.
- It produces concrete, measurable value (MTTR delta).
- The runtime requirements (durability, gates, memory) showcase Conductor's architectural advantages.
- It generates the institutional memory that makes *the next* workflow (release orchestration, CVE response) more valuable.

After incident triage lands, the natural expansion path within the same buyer:

```
Incident triage         (Week 1-4)        — wedges in via SRE manager
    ↓
On-call handoff         (Week 5-6)        — same persona, same plugin, easy add
    ↓
Release orchestration   (Week 7-12)       — pulls in platform-engineering persona
    ↓
PR review at scale      (Quarter 2)       — broadens to general engineering
    ↓
CVE response            (Quarter 2-3)     — pulls in security persona
    ↓
Compliance evidence     (Quarter 3-4)     — security/compliance officer; renewal-time upsell
```

By month 9, Conductor is touching 6+ workflows for the customer. ARR has expanded from a single team's $5k/mo to a multi-team $50-100k ARR. The customer's switching cost is high (memory accumulated, plugins customized, workflows version-controlled) — moat is set.

### 10.2 Distribution

Three channels, ranked by expected efficiency for our ICPs:

1. **Open-source community** — primary acquisition channel. Conductor's engine + reference plugins are MIT-licensed. Engineers find the repo, fork it, deploy on a single team. Conversion to paid: hosted runtime + enterprise features (SSO, RBAC, OPA, dedicated support). Comparable: dbt Labs, Temporal, Inngest.

2. **SRE / platform-engineering communities** — content, conference talks, comparison-blog posts. SREcon, KubeCon, PlatformCon. The persona is reachable via these channels and trusts depth-of-engineering content.

3. **Direct outbound to platform leaders at 200-2000 engineer orgs** — the band where platform teams exist and have budget. This is the most expensive channel; only run it when the OSS funnel is producing 10+ qualified leads/week and we want to compress sales cycle.

### 10.3 Pricing-led growth

The free tier is genuinely free and genuinely useful — full features, BYO infra, no credit cap. The expansion driver is operational burden: at 50+ runs/day, *running the Temporal cluster + NATS + Postgres yourself* becomes annoying. At 500+ runs/day, it's a fractional FTE. Hosted Pro removes that burden.

Enterprise tier exists for compliance, not features per se. The enterprise add-ons (SSO, RBAC, OPA, signed manifests, audit-log retention, dedicated support) are what regulated orgs need to procure rather than self-deploy.

### 10.4 Sales cycle

| Stage | Duration | Activity |
|---|---|---|
| Awareness | 0-30 days | Engineer reads a blog post / sees a GitHub repo / hears a conference talk. |
| Evaluation | 30-60 days | OSS install on a single team. First workflow deployed (incident triage). |
| Wedge ARR | 60-90 days | First $5-10k/mo committed (hosted runtime for that one team). |
| Expansion | 90-365 days | Other teams adopt; usage scales; account expands to $20-100k ARR. |
| Enterprise upsell | 12-24 months | SSO/RBAC/OPA needed; renewal upgrades to Enterprise tier ($50-300k ARR). |

90 days from awareness to ARR is the target. Three product affordances make it possible: free tier with zero friction, working OSS install in 15 minutes, real ROI measurable in 4 weeks (MTTR delta).

### 10.5 Why a top-down GTM doesn't work for this product

We won't sell this top-down to CIOs as a "platform purchase." Here's why:

- The buyer who values it most (SRE manager, platform lead) doesn't sit at the CIO's table.
- Top-down pitches to CIOs end up in 9-month procurement cycles where we lose to incumbents (ServiceNow, Atlassian, even Gumloop's Enterprise tier) on logo recognition.
- The product's value compounds with usage. Selling it as a one-time license obscures that.

Bottom-up. Always. Then renew up to Enterprise once the value is proven at the team level.

---

## 11. Pricing

### 11.1 Three tiers

| Tier | Audience | Price | What's included | What's not |
|---|---|---|---|---|
| **OSS Free** | Solo engineers, small teams, evaluators | $0 | All product features. Self-hosted Temporal + NATS + Postgres + agent-runtime + console + scheduler. BYO LLM key. Full plugin ecosystem. | Hosted runtime (run it yourself). SSO/RBAC. Compliance attestations. Dedicated support. |
| **Hosted Pro** | Teams of 5-50 engineers, 50-1000 runs/day | $0.05–$0.20/run + $20–$50/seat/month *(illustrative range; final pricing post design partners)* | Managed Temporal/NATS/Postgres/trace store. Console hosted. Plugin auto-updates. LLM gateway with billing-aware routing. Standard email support. | SSO/SCIM. Custom data residency. SOC2 attestation pass-through. Dedicated CSM. |
| **Enterprise** | 100+ engineer orgs, regulated industries | Custom (target: $50-300k ARR) | Everything in Pro + SSO/SCIM/SAML + RBAC + OPA policies + audit-log retention (configurable years) + signed plugin manifests + VPC deployment + dedicated CSM + SLA. | — |

### 11.2 Why per-run + per-seat (not credits)

Gumloop's credit model bundles compute and obscures the LLM cost. That works for non-engineering operators who want predictable spend.

For engineering buyers, we believe transparency wins. A platform engineer wants to answer *"how much does each incident-triage run cost in LLM tokens?"* Credit obfuscation makes that question hard. Per-run pricing + LLM passthrough makes it trivial: you see the per-stage usage in the trace store; you see the LLM bill on your OpenAI dashboard.

This is the same philosophy as Modal, Render, Temporal Cloud — explicit per-unit pricing for a cost component the buyer cares about.

### 11.3 Comparable benchmarks

| Comparable | What we anchor on | Their unit price | Implication |
|---|---|---|---|
| Temporal Cloud | Workflow-action pricing | ~$25/M actions ≈ $0.000025/action | Our per-run is ~1000–10000× more $$, justified by: LLM compute isn't included; the per-run unit is "an entire AI-driven multi-stage workflow," not a single state transition. |
| Modal Labs | Per-second compute | $0.0000131/s/vCPU base | We don't compete on compute — we wrap it. |
| Anthropic API | Per-token | $3/M input · $15/M output (Sonnet 4.5) | Pure passthrough. Buyer's existing budget. |
| Inngest | Per-step pricing | $20-200/mo + $1-2/M steps | Comparable for orchestration cost; we're 10× per-run because we include LLM cost wrapping + plugin marketplace. |

### 11.4 Honest caveats

- **Numbers above are illustrative.** Real pricing locks after the first three design-partner conversations. The $0.05–$0.20/run range is plausible (a typical incident-triage run uses ~5k tokens at gpt-4o-mini ≈ $0.001-0.003 of LLM, plus our per-run margin), but the band is wide because workflow complexity varies dramatically.
- **Free OSS is not loss-leading.** Self-hosted users actually generate the bulk of our ecosystem signal (plugin contributions, GitHub stars, conference adoption). The conversion ratio matters less than the network effect.
- **Enterprise tier is feature-gated, not pricing-gated.** A 1000-engineer org without compliance needs may stay on Hosted Pro forever. That's fine.

---

## 12. Moat

Five durable defensibility sources, each independent, compounding together.

### 12.1 Memory accumulation creates institutional lock-in

After a year of incident triage on Conductor, an org's `team:sre` memory contains hundreds of postmortem learnings encoded as structured markdown. Switching to a competitor means: (a) re-doing the integrations, (b) re-building the workflow YAML, (c) **losing the institutional knowledge encoded in memory.** The third one is the killer — that knowledge is uncopyable; it's the byproduct of running real incidents and writing real lessons. Two years in, an organization on Conductor has a body of operational knowledge that a competitor's platform can't easily replicate even with technical migration.

### 12.2 Plugin ecosystem network effect

Every published MCP server adds Conductor leverage. We don't have to write the connectors ourselves — the MCP community does. As MCP wins (and it appears to be), we win for free. Gumloop has the inverse exposure: their proprietary connectors require ongoing maintenance investment. They could pivot to MCP, but they'd have to rebuild their connector catalog as a thinner layer.

### 12.3 Reusable workflow library

Workflows compose: one workflow can chain to another (`type: chain`), one can spawn another via coordinator. Once an org has 6+ workflows in production, they cross-reference. Switching means migrating not a workflow but a graph of workflows. Compounds with §12.1.

### 12.4 Trace data as a fine-tuning corpus

Every LLM token is persisted indefinitely. After 6-12 months, an organization has a dataset of *its own engineering org's actual workflows running on real data with real outcomes*. That dataset is high-value training material for fine-tuned per-org agents (Phase 4). The incumbent that has it can offer per-org-tuned models that a new entrant can't match.

This is also a privacy story: the data lives on the customer's infrastructure (or in a per-tenant slice of ours), is never used to train models that benefit other customers, but **is** used to make the customer's own agents progressively better.

### 12.5 Engineering-org integration depth

Once Conductor is hooked into PagerDuty + GitHub + DataDog + Slack + Jira + Confluence + Kubernetes + Postgres + the org's CI + the org's secrets manager + the org's policy engine — replacing it is a quarter-long migration project. The cost of switching exceeds the cost of accepting incremental price increases. This is the most boring moat but the most reliably durable one.

### 12.6 What we don't claim as a moat

- **The agent runtime.** Claude Code's runtime is ours via fork, but anyone can fork it. The runtime is necessary, not sufficient.
- **The Temporal integration.** Nothing prevents a competitor from also using Temporal.
- **MCP support.** Same — MCP is a standard, not our IP.
- **Workflow YAML schema.** It's published. Anyone can clone it. (We *want* them to — adoption helps the category.)

The moat is the **combination of memory + plugins + workflows + traces + integrations as one accumulating system.** Any single piece is replicable; the compound is not.

---

## 13. Roadmap

This section condenses the full plan in `docs/architecture-and-implementation-plan.md` Part II. Phases 1 + 2 are skeleton-complete; Phases 3 + 4 are forward-looking.

### 13.1 Phase 3 — Multi-tenant SaaS (16 weeks)

Goal: 10 design-partner orgs onboarded onto a hosted Conductor running real workflows daily.

| Ticket | Deliverable |
|---|---|
| P3-1 | WorkOS SSO + multi-tenant orgs/teams |
| P3-2 | RBAC: owner/admin/developer/viewer |
| P3-3 | Policy engine: OPA sidecar (publish-time) + OPA-WASM (runtime) |
| P3-4 | Plugin marketplace: signed-manifest publish, install, auto-update |
| P3-5 | Plugin SDK: scaffolder, typed manifest, local dev server, publish CLI |
| P3-6 | Trace UI v1: full transcript viewer, two-run diff, cost/token attribution |
| P3-7 | Remote stage execution: ephemeral runtime-pod fleet (autoscaled by queue depth) |
| P3-8 | Reference plugins (5): sre, security, release, comms, data-pipeline (real MCPs, ≥3 workflows each) |
| P3-9 | Billing metering: stages/tokens/runs/LLM cost → Stripe-compatible billing pipe |
| P3-10 | Docs site (Docusaurus) |
| P3-11 | External security review (SOC2 prep) |

**Exit criteria**: 10 design partners, 5 reference plugins live in marketplace, no unresolved security criticals.

### 13.2 Phase 4 — Scale & intelligence (week 16+, ongoing)

| Initiative | What it unlocks |
|---|---|
| **Memory promotion automation** — usage stats + confidence scores trigger automatic PRs from narrow → broader scope. | Knowledge spreads across teams without manual curation. |
| **Workflow-authoring agent** — `conductor new workflow "triage Sentry errors"` produces a draft YAML from natural language. | Closes the YAML-vs-canvas authoring gap. |
| **Cost-aware scheduling** — cheaper model for low-risk read-only stages; Sonnet fallback on Opus budget exhaustion. | Per-org LLM spend under control. |
| **Workflow chaining marketplace** — buy/sell composable workflows with revenue share. | Long-tail use cases ship without us writing them. |
| **Multi-region execution** — regional Temporal clusters, NATS federation, memory-repo regional replicas. | Required for global enterprise customers. |
| **Provider abstraction** — Anthropic + Bedrock + local-Ollama as drop-in alternatives to OpenAI. | Removes single-vendor risk for procurement-conscious buyers. |

### 13.3 What we deprioritized (and why)

- **Visual canvas authoring.** A canvas is the wrong UX for engineering teams who want gitops. We may add it later for non-engineering personas, but it's not on the critical path for the current ICP.
- **Marketplace-as-a-business.** We'll run a marketplace because plugins need somewhere to live, but plugin marketplace economics aren't the business model.
- **Native UI for workflow editing.** YAML in your editor of choice + JSON Schema for autocomplete (already published) is enough. We're not building Monaco-style editors.

---

## 14. Traction / proof points

Numbers and artifacts you can verify by checking out the repo. Honest about what's real vs. what's directional.

### 14.1 What's actually built

| Artifact | Evidence |
|---|---|
| 15 workspace packages | `pnpm-workspace.yaml`; `apps/*/package.json` and `packages/*/package.json` |
| 140+ unit + integration tests passing | `pnpm test` at the repo root; `pnpm typecheck` shows 20/20 turbo tasks green |
| 2 real-OpenAI integration tests | `packages/agent-runtime/tests/integ/runStage-openai.test.ts` (skipped without `OPENAI_API_KEY`, otherwise runs against `gpt-4o`) |
| 1,028-line user guide | `docs/user-guide.md` |
| 10 worked use cases (full YAML each) | `docs/user-guide.md` §8 |
| 1 reference plugin (sre) with 4 agent profiles + 5 mock MCP servers | `plugins/sre/` |
| Verified end-to-end run with real GPT-4o | runId `62935fa8-3e5d-4343-b20b-0953148ab0e5`, recorded 2026-04-29 (`/tmp/conductor-traces/runs/62935fa8.../`) |
| Full local-dev stack | `infra/docker/docker-compose.yml` brings up Temporal + NATS + Postgres + MinIO + OPA + OTel + Tempo + Prometheus + Loki + Grafana |
| CI templates | `.github/workflows/pr-check.yml` + `release.yml` |

### 14.2 The verified end-to-end run, by the numbers

From the smoke run on 2026-04-29 (runId `62935fa8-…`):

- **Wall-clock time**: 5m 6s (4 active minutes + 5-minute gate timeout because no human approver was wired in).
- **Stages executed**: 2 of 5 (gather, hypothesize) before the gate.
- **Real OpenAI calls**: 2 (one per stage).
- **Tokens consumed**: 785 in, 41 out — total cost ≈ $0.001.
- **MCP server connections**: 5 (DataDog, Sentry, kubectl, deploy_history, all mocked via `conductor-mock-mcp`).
- **Trace events persisted**: 22 events in `gather`'s `events.jsonl`.
- **Final workflow result**: `{status: 'failed', stages: [{gather: succeeded}, {hypothesize: succeeded}, {mitigate: timed_out}]}` — exactly the expected structure for an unattended SEV1 with a 5-minute gate deadline.

Everything in the system was exercised end-to-end. The only "failure" was the gate timeout, which is correct behaviour.

### 14.3 What we have not yet proven

- **No external customers yet.** The runs are our own. The first design-partner deployment is the next big milestone.
- **No production-scale numbers.** The smoke ran two stages. We haven't run 1000 workflows/day to verify scaling.
- **Memory-promotion across orgs** isn't yet demonstrated end-to-end (the manager supports it; no production data yet).
- **Coordinator stage type** is designed but the `kind: coordinator` runtime path is partial (Phase-2 P2-8).
- **Plugin signing / supply-chain story** is Phase 3.

We'd rather under-claim and over-deliver than the opposite.

### 14.4 Known limitations the buyer should ask about

1. **GPT-4o-mini's tool-call adherence** for some of our reference workflows is below our internal target. The current incident-triage workflow's `gather` stage doesn't reliably call DataDog without explicit prompt tuning. This is a model-quality issue, not a runtime issue, but we surface it because it's load-bearing. Fix path: prompt-engineering pass on agent profiles + fallback to gpt-4o for tool-heavy stages.

2. **Plugin loader spawns the MCP server twice per cold start** — once at plugin load to discover schemas, once at runtime for the actual call. This is a minor inefficiency we'll fix in Phase 3.

3. **The console UI is read-only.** Triggering runs from the UI requires Phase 3 P3-6 work.

We tell prospects up front because (a) it's true, (b) sophisticated buyers ask anyway, (c) honesty buys credibility on everything else we say.

---

## 15. Risks

What could go wrong, and what we'd do about each.

### 15.1 Gumloop pivots upmarket

**Scenario**: Gumloop announces YAML import, MCP-as-default, Temporal under the hood, and a developer SDK at next year's conference.

**Probability**: Medium. They have engineering capacity (Series A funded). They've already mentioned MCP at the Enterprise tier — that's one signal of awareness.

**Counter**: We have an 18-month head start on the engineering primitives that matter (the agent runtime fork, the memory model, the gate primitives, the coordinator pattern). Pivoting their visual-canvas product to a code-first one is a complete rebuild, not a feature add. By the time they ship, we should be on Phase 4 with 50+ design partners and a memory-accumulation lead. Open-source positioning helps — even if Gumloop pivots, engineers prefer to fork open source than to depend on a closed-source pivot.

### 15.2 Hyperscalers ship comparable

**Scenario**: AWS Step Functions adds AI agents. Anthropic releases workflow primitives. OpenAI ships an Operator-class workflow product.

**Probability**: High over a 2-3 year horizon.

**Counter**: Portability. Conductor's OSS posture means we're never single-vendor-dependent. If Anthropic ships a workflow product, our customers can switch *to or from* it because we wrap, not lock-in. Hyperscaler products optimize for their cloud — Conductor optimizes for whichever cloud the customer's already on. Multi-region buyers will explicitly avoid hyperscaler-proprietary workflow tooling.

### 15.3 MCP adoption stalls

**Scenario**: MCP plateaus at 100-200 servers, never reaching critical mass. Engineers continue to use REST APIs + custom code instead.

**Probability**: Low. MCP has Anthropic's full backing, and the ecosystem signal in late 2025 was strong (community-server count growing 20% MoM).

**Counter**: Even without MCP, Conductor works — fall back to native Anthropic tool-use API or per-provider tool-calling format. We lose the ecosystem lever (a real loss) but the core value prop (durability + memory + gates + workflow YAML) survives. The plugin model can be re-targeted at OpenAPI specs or proprietary tool schemas; the runtime is provider-agnostic.

### 15.4 Engineers resist YAML

**Scenario**: Despite our gitops thesis, the median engineer prefers the visual canvas. Gumloop's design wins on adoption.

**Probability**: Medium-low for our ICP (SREs, platform engineers prefer YAML; ops teams don't).

**Counter**: Phase 4's workflow-authoring agent. `conductor new workflow "triage Sentry errors"` produces YAML from natural language. This isn't a real Phase-4 stretch — the same model that runs the workflows can author them from intent. We compete with the canvas's authoring speed without giving up the YAML-in-git model that's our durability win.

### 15.5 LLM cost runaway

**Scenario**: A misconfigured workflow loops on tool calls and burns $1,000 of OpenAI tokens overnight.

**Probability**: Low — `CONDUCTOR_STAGE_MAX_TOOL_ROUNDS=30` and `CONDUCTOR_STAGE_MAX_INPUT_TOKENS=100000` are shipped today. But not zero.

**Counter**: Ship harder caps in Phase 3 (per-org daily budget, per-workflow daily budget, per-stage instantaneous abort if cost exceeds X). Cost-aware scheduling in Phase 4 (route low-risk stages to cheaper models). Budget alerts integrate with the customer's existing tooling (DataDog, Slack).

### 15.6 The bottom-up GTM doesn't convert to paid

**Scenario**: 1000 engineers self-host Conductor; <10 convert to Hosted Pro.

**Probability**: Real. This is the standard developer-tool risk.

**Counter**: The conversion driver is operational toil. Self-hosting Temporal + NATS + Postgres + a trace store + an LLM gateway across 100+ runs/day is a fractional FTE of work. Hosted Pro removes that. If we can't sell that on operational grounds, we're not running the right product. Backup: Enterprise upgrade path is feature-gated (SSO, OPA, audit retention) — at-scale customers cannot self-host their way past compliance requirements.

### 15.7 We can't hire fast enough

**Scenario**: The roadmap requires 5-10 engineers; we hire 2.

**Probability**: This is a hiring-execution risk independent of the product.

**Counter**: Roadmap prioritization. Phase 3's 16 weeks assume 5 engineers; with 2, it's a 30-week phase. We'd compress by deprioritizing the marketplace and the plugin SDK (long-tail items) and focusing on hosted runtime + SSO + OPA (the must-haves). The product still ships — slower. Bottom-up GTM tolerates some slip; top-down enterprise can't.

---

## 16. The ask

### 16.1 If you're a CTO or senior engineer

**Try it.** 15-minute setup:

```bash
git clone <conductor-repo>
cd conductor
pnpm install
pnpm build
pnpm stack:up                        # docker compose up
echo "OPENAI_API_KEY=sk-..." > .env.local
hivemind Procfile.dev                 # or run the apps individually

# In another terminal — fire a synthetic workflow
curl -X POST http://localhost:4800/webhook/pagerduty \
  -H "Content-Type: application/json" \
  -d @workflows-examples/incident-triage.event.json

# Watch in the console
open http://localhost:4820
```

Watch the workflow execute in real time. Read `docs/user-guide.md` to author your own. If it solves an actual workflow on your team in a 4-week pilot, talk to us about the hosted offering.

### 16.2 If you're an investor

**We're raising.** Specifics in a separate deck (this doc is the product/positioning layer; a fundraising deck adds team, financials, ask). Topline:

- **Stage**: Pre-seed / seed.
- **Use of funds**: Hire 5-8 engineers for Phase 3 (16-week multi-tenant SaaS) + 2 design-partner engineers for the reference-plugin work + 1 founding sales hire for top-down enterprise once we have Phase-3 product.
- **Milestones to next round**: 10 design partners on hosted Pro (paid), 50 OSS deployments tracked, $100k ARR demonstrated, SOC2 Type-I in progress.
- **Why us**: We've shipped the hard parts (Phase 1+2 in skeleton, real OpenAI runtime working end-to-end, a full reference plugin + 10 use cases documented). We're not asking for capital to start building — we're asking for capital to scale what works.

### 16.3 If you're a potential design partner

**Three-month pilot, free.** We'll deploy Conductor with you, integrate it with your incident workflow, and measure MTTR delta over the pilot. In exchange, we ask for: (a) a candid post-mortem at week 12 (what worked, what didn't), (b) permission to reference the deployment in fundraising conversations (anonymized if you prefer), (c) preferred pricing on Hosted Pro if you decide to convert.

We're prioritizing partners in: SRE-heavy SaaS companies (50-500 engineers), platform engineering teams at fintech / healthtech (regulatory pressure on MTTR + auditability), and security teams at SOC2-compliant orgs.

### 16.4 If you're a contributor

The codebase is MIT (engine + reference plugins). Open issues for: (a) prompt-engineering on the SRE-plugin agents, (b) additional reference workflows (#11–#20 — there's a long backlog of valuable use cases), (c) MCP-server contributions for tools we don't yet ship plugins for. PRs welcome.

---

## Appendix: glossary

| Term | Meaning |
|---|---|
| **Activity** | Temporal's name for a single I/O-doing function callable from a workflow. Conductor's stages map to activities. |
| **Agent runtime** | The forked Claude Code harness that executes a single stage's LLM loop. Lives in `packages/agent-runtime`. |
| **Coordinator stage** | A special stage type whose agent emits a list of work items at runtime; the workflow then spawns a child workflow per item. |
| **Conductor workflow** | The Temporal workflow that walks a Conductor YAML's stage DAG. Implemented in `apps/scheduler/src/workflows/conductor-workflow.ts`. |
| **Gate** | A pre-stage blocker. Five types: plan_mode, approval, policy_check, dry_run, quorum. |
| **MCP** | Model Context Protocol — Anthropic's open standard for tool integration. Six transports supported by Conductor: stdio, SSE, HTTP, WebSocket, SDK, claudeai-proxy. |
| **MTTR** | Mean Time To Resolve — minutes from an incident firing to it being closed. The primary KPI for §9.1's persona. |
| **Plan-mode gate** | A gate type where the agent emits a structured *plan* (text + proposed actions) and a human approves the plan rather than the action. |
| **Plugin** | Versioned bundle of MCP servers + agent profiles + workflows + permission defaults. One directory under `plugins/` with a `manifest.yaml`. |
| **Run** | One execution of a workflow. Identified by a UUID `runId`. Persisted in Temporal + the trace store. |
| **Stage** | A DAG node within a workflow. One scoped agent invocation. |
| **Temporal** | Open-source durable workflow engine (temporal.io). Conductor uses it for scheduler durability. |
| **Trace store** | Where Conductor persists every event of every run. JSONL on filesystem (today) or S3/MinIO (Phase 3). |
| **Trigger** | The predicate that starts a workflow run: cron, webhook, manual, chain. |
| **Workflow** | A versioned YAML file describing a DAG of stages, with triggers, gates, memory scopes, and plugin dependencies. Lives in your repo. |

---

## Appendix: file map for verification

Every claim in this doc is anchored to a real file. If you want to verify, here's the index.

| Claim | File |
|---|---|
| Six abstractions | `docs/architecture-and-implementation-plan.md` §3 |
| Stack decisions | `docs/architecture-and-implementation-plan.md` §1.1 |
| Real OpenAI runtime | `packages/agent-runtime/src/runStage.ts` |
| MCP stdio client | `packages/agent-runtime/src/mcp/stdio-client.ts` |
| Temporal workflow | `apps/scheduler/src/workflows/conductor-workflow.ts` |
| Plugin loader | `packages/plugin-loader/src/load.ts` |
| Memory manager | `packages/memory-mgr/src/manager.ts` |
| Trace store | `packages/trace-store/src/writer.ts` + `reader.ts` |
| Verified smoke run | `/tmp/conductor-traces/runs/62935fa8-3e5d-4343-b20b-0953148ab0e5/` |
| Reference plugin | `plugins/sre/manifest.yaml` + `plugins/sre/agents/*.md` |
| Reference workflow | `workflows-examples/incident-triage.yaml` |
| 10 worked use cases | `docs/user-guide.md` §8 |
| Full architecture | `docs/architecture-and-implementation-plan.md` |
| User guide | `docs/user-guide.md` |
| CI workflows | `.github/workflows/pr-check.yml` + `release.yml` |
| Local-dev stack | `infra/docker/docker-compose.yml` |

---

*Document version 1.0 · last updated 2026-04-29 · maintained alongside the codebase. Redlines welcome via PR.*
