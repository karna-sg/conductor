# Conductor — Workflow Catalog

A comprehensive index of recurring software-engineering work that's worth automating with a Conductor workflow. **Twelve categories, 70 workflows.**

This file is a **catalog**, not a tutorial. For full YAML examples and authoring guidance see [`user-guide.md`](./user-guide.md). For the platform pitch see [`pitch.md`](./pitch.md).

## How to read this catalog

Each entry has the same five fields:

- **Trigger** — what fires the workflow (cron / webhook / event / manual / chain)
- **What it does** — one-sentence description
- **Why it matters** — concrete pain it removes or value it adds
- **Stages** — the typical agent stages, in order
- **Status** — one of:
  - 🟢 **live** — full YAML in `workflows-examples/` and `user-guide.md` §8
  - 🟡 **example** — sketched in this catalog; YAML hasn't been written yet
  - ⚪ **concept** — known to be valuable; spec is open

## Status snapshot

| Live (full YAML in repo) | Example (catalog only) | Concept (spec open) |
|---|---|---|
| 1 (`incident-triage`) | 9 with full YAML in user-guide §8.2–§8.10 | ~60 in this catalog |

## Table of contents

1. [Incident & operations](#1-incident--operations) — 8 workflows
2. [Reliability & performance](#2-reliability--performance) — 6 workflows
3. [Release & deploy](#3-release--deploy) — 7 workflows
4. [Code & review](#4-code--review) — 6 workflows
5. [Security & compliance](#5-security--compliance) — 8 workflows
6. [Customer & support](#6-customer--support) — 5 workflows
7. [Cost & resource](#7-cost--resource) — 4 workflows
8. [Product & planning](#8-product--planning) — 5 workflows
9. [Communication & coordination](#9-communication--coordination) — 6 workflows
10. [Quality & testing](#10-quality--testing) — 5 workflows
11. [Data & pipelines](#11-data--pipelines) — 5 workflows
12. [Knowledge & onboarding](#12-knowledge--onboarding) — 5 workflows

---

## 1. Incident & operations

The 2-AM end of the engineering org. High frequency, high friction, high reward for automation.

### 1.1 Incident triage 🟢
- **Trigger**: PagerDuty `incident.triggered` (SEV1/SEV2)
- **What**: Gather signals → hypothesize → gated mitigation → comms → postmortem.
- **Why**: -36% MTTR; 17 minutes of manual context-gathering compressed to 90 seconds.
- **Stages**: gather · hypothesize · mitigate (gated) · communicate · draft_postmortem
- **YAML**: `workflows-examples/incident-triage.yaml`

### 1.2 On-call handoff 🟡
- **Trigger**: cron at shift-change (typically 9:00 + 17:00 daily)
- **What**: Compile open incidents, watch items, recent changes; write a structured handoff doc.
- **Why**: Outgoing on-call doesn't write the handoff by hand; incoming on-call gets consistent context.
- **Stages**: gather_state · write_handoff · post

### 1.3 Alerts triage ⚪
- **Trigger**: any new alert in PagerDuty / Opsgenie that hasn't been acknowledged in 5 minutes
- **What**: Read alert, check related dashboards, decide if it's actionable or alert-fatigue noise; auto-ack the latter with a justification logged.
- **Why**: Cuts alert fatigue. Alert ratio (real / total) becomes measurable.
- **Stages**: read_alert · classify · maybe_ack_or_escalate · log_decision

### 1.4 Incident retrospective ⚪
- **Trigger**: 5 days after an incident closes
- **What**: Re-read the postmortem draft, check action items, ping owners on overdue ones, draft a follow-up summary.
- **Why**: Action items get done, not just written.
- **Stages**: read_postmortem · check_action_items · drag_in_owners · summarize

### 1.5 Runbook execution ⚪
- **Trigger**: manual ("run runbook X for service Y")
- **What**: Walk a structured runbook step-by-step, executing tool calls per step, asking for human approval at risky steps.
- **Why**: Runbooks become executable, not bash-script-half-finished. Every execution is traced.
- **Stages**: load_runbook · per_step_execute (with gates as authored) · summarize

### 1.6 Service degradation investigator ⚪
- **Trigger**: SLO error-budget burn-rate > 2× target
- **What**: Pull traces + logs, find the slow span, name the responsible service / endpoint, file ticket.
- **Why**: Catches degradations before they become SEV1s.
- **Stages**: detect · trace_dive · localize · ticket

### 1.7 Disaster-recovery drill ⚪
- **Trigger**: quarterly cron + manual
- **What**: Execute a chaos scenario in the staging cluster, observe recovery, write a drill report.
- **Why**: DR drills get done quarterly with consistency rather than ad-hoc.
- **Stages**: prep · execute_chaos · observe · restore · write_report

### 1.8 Incident post-resolution comms ⚪
- **Trigger**: PagerDuty `incident.resolved`
- **What**: Update the public status page, post Slack resolution, update the customer-success channel.
- **Why**: Resolution comms ship as fast as the incident itself.
- **Stages**: classify_audience · update_statuspage · post_slack · cs_update

---

## 2. Reliability & performance

Steady-state quality of service work — distinct from incidents because it's proactive.

### 2.1 SLO sentinel ⚪
- **Trigger**: nightly cron + on-demand
- **What**: For each service's SLOs, compute current compliance, identify trending-down metrics, propose remediation owners.
- **Why**: SLO breaches caught early; quarterly SLO review becomes a 30-minute meeting.
- **Stages**: list_services · per_service_slo_compute · trends · propose

### 2.2 Performance regression detective ⚪
- **Trigger**: cron after each release; or webhook on benchmark-CI failure
- **What**: Compare current perf benchmarks to last release; localize regressions to commits; file owner ticket.
- **Why**: Perf regressions caught in days, not weeks.
- **Stages**: gather_benchmarks · diff_vs_baseline · git_bisect_logical · file_ticket

### 2.3 Capacity planner ⚪
- **Trigger**: monthly cron
- **What**: Read usage trends across services, forecast 90 days out, compare to provisioned capacity, file infra tickets where headroom < 30%.
- **Why**: No more "we ran out of database connections in production at 3 AM."
- **Stages**: gather_usage · forecast · compare · ticket

### 2.4 Auto-scaling tuner ⚪
- **Trigger**: weekly cron
- **What**: Per service, look at last week's autoscaling events; if scaling was thrashy or under/overprovisioned, propose threshold adjustments via PR.
- **Why**: Autoscaling configs stop being set-and-forget.
- **Stages**: gather_events · classify · propose_thresholds · open_pr

### 2.5 Saturation sweep ⚪
- **Trigger**: monthly cron
- **What**: Walk every service's CPU/memory/disk/connection-pool peaks; surface anything > 80%; file ticket with a proposed mitigation.
- **Why**: Catches the slow boil before it becomes a fire.
- **Stages**: per_service_peak_pull · classify · ticket

### 2.6 Latency budget review ⚪
- **Trigger**: monthly cron
- **What**: For services with declared latency budgets, compute spend per dependency hop, surface fat hops.
- **Why**: Architectural latency creep gets seen, not just felt.
- **Stages**: gather_traces · per_hop_aggregate · compare_to_budget · post

---

## 3. Release & deploy

The change-management spine. Most orgs have 5-10 manual steps that should be one workflow.

### 3.1 Release orchestration 🟡
- **Trigger**: git tag push matching `v*`
- **What**: Freeze check → tests → staging deploy → smoke → canary (gated) → full rollout (gated) → release notes.
- **Why**: Many manual steps become one YAML; release engineer becomes a reviewer, not an operator.
- **Stages**: freeze_check · test_matrix · staging_deploy (gate) · smoke · canary (gate) · full_rollout (gate) · notes
- See `user-guide.md` §8.8 for full YAML.

### 3.2 Dependency upgrade 🟡
- **Trigger**: weekly cron (typically Monday 9am)
- **What**: List services → coordinator fan-out → per-service upgrade in worktree → tests → PR → digest.
- **Why**: Continuous freshness without humans triaging Dependabot noise.
- **Stages**: list_services · coordinator_per_service_upgrade · digest

### 3.3 Canary analyzer ⚪
- **Trigger**: deployment platform canary-completion webhook
- **What**: Compare canary metrics to baseline (latency, error rate, business KPIs); decide promote / hold / rollback.
- **Why**: Canary decisions become data-driven, not gut-feel.
- **Stages**: gather_canary_metrics · gather_baseline · compare · decide

### 3.4 Rollback automator ⚪
- **Trigger**: SLO breach within 30 min of a deploy
- **What**: Identify the responsible deploy, propose rollback plan, gated approval, execute, comms.
- **Why**: Rollbacks happen in 2 min instead of 12.
- **Stages**: localize_deploy · rollback_plan (gate) · execute · comms

### 3.5 Feature-flag lifecycle ⚪
- **Trigger**: weekly cron
- **What**: List active feature flags, classify each as (in-rollout / fully-on / fully-off / abandoned); propose cleanup PRs for the abandoned ones.
- **Why**: Feature flags don't accumulate forever.
- **Stages**: list_flags · classify · propose_cleanup_prs

### 3.6 Migration coordinator ⚪
- **Trigger**: manual + chain-from `migration-prepared`
- **What**: For a multi-service breaking change, coordinate ordered rollout: deps update → wait for green → next batch.
- **Why**: Migrations stop being a Slack-thread saga.
- **Stages**: plan_phases · per_phase_rollout (gate per phase) · summary

### 3.7 Database migration runner ⚪
- **Trigger**: PR merge that touches `migrations/`
- **What**: Run migration in shadow DB, run impact tests, gated approval, run on staging, gated approval, run on production.
- **Why**: Schema changes get a structured rollout instead of a cowboy `psql -f`.
- **Stages**: shadow_run · impact_tests · staging_run (gate) · prod_run (gate) · backup_validate

---

## 4. Code & review

Where the IC engineer spends most of their day.

### 4.1 PR review 🟡
- **Trigger**: GitHub `opened` / `ready_for_review`
- **What**: Diff read → parallel security/style/test scans → aggregated review comment.
- **Why**: Every PR gets a fast-feedback first pass before a human reviewer wades in.
- **Stages**: read_diff · security_scan ‖ style_review ‖ test_coverage · synthesize
- See `user-guide.md` §8.2.

### 4.2 Code archaeology ⚪
- **Trigger**: manual (Slack mention "why does X exist?" or "what calls Y?")
- **What**: git blame + log walk, related-PR find, related-incident find; produce a one-page explainer with citations.
- **Why**: Eliminates the "ask the senior who's been here longest" tax.
- **Stages**: locate · git_walk · related_prs · related_incidents · synthesize

### 4.3 Refactor coordinator ⚪
- **Trigger**: manual ("rename foo to bar across the org")
- **What**: Find every callsite (across all repos), open per-repo PRs in worktree, run tests, manage rollout order so consumers update before producers (or vice versa).
- **Why**: Cross-repo refactors stop being a quarter-long project.
- **Stages**: scope · coordinator_per_repo_pr · order · digest

### 4.4 Test scaffold for new endpoint ⚪
- **Trigger**: PR opened that adds a route handler
- **What**: Generate unit + integration test scaffold for the new endpoint based on its signature, schema, and observed neighbour patterns.
- **Why**: New code ships with tests by default.
- **Stages**: detect_new_endpoint · read_neighbour_tests · generate_scaffold · attach_to_pr

### 4.5 Code-review SLA reminder ⚪
- **Trigger**: cron every 4 hours
- **What**: List PRs awaiting review > 24h; ping the reviewer with context.
- **Why**: PRs don't rot.
- **Stages**: list_pending · classify_urgency · ping

### 4.6 Bug-fix proposal generator ⚪
- **Trigger**: a Sentry issue crosses a frequency threshold
- **What**: Read the stack trace, locate the relevant code, propose a fix in a draft PR, run tests in worktree.
- **Why**: Many bugs are obvious from the stack trace alone — Conductor finds and proposes fixes; humans review.
- **Stages**: read_sentry · locate · propose_patch · run_tests_in_worktree · open_draft_pr

---

## 5. Security & compliance

The "we'd love to do this faster but never have time" bucket.

### 5.1 CVE response 🟡
- **Trigger**: GitHub Security Advisory or NVD feed for `severity in [high, critical]`
- **What**: SBOM scan → coordinator fan-out → per-service patch PR.
- **Why**: 2-4 days → 2-4 hours to ship CVE patches across an SBOM.
- **Stages**: scope · coordinator_per_service · track
- See `user-guide.md` §8.3.

### 5.2 Compliance evidence collection 🟡
- **Trigger**: cron 7d before audit + manual
- **What**: Pull deploy records / access reviews / change approvals / test attestations in parallel; write Confluence package.
- **Why**: 3 days of clicking → 30 minutes of review.
- **Stages**: collect_deploys ‖ collect_access ‖ collect_changes ‖ collect_tests · synthesize
- See `user-guide.md` §8.10.

### 5.3 Secret leak responder ⚪
- **Trigger**: GitHub secret-scanning push event; Doppler / Vault breach-detection webhook
- **What**: Revoke the leaked credential (gated), rotate it, find every commit / image / config that referenced it, patch repo history if recent, notify owner + SecOps.
- **Why**: Secret leaks get to remediation in minutes.
- **Stages**: validate · revoke (gate) · rotate · scan_referrers · purge_history (gate) · notify

### 5.4 Vulnerability backlog grooming ⚪
- **Trigger**: weekly cron
- **What**: Read vuln scanner output (Snyk / Trivy / Dependabot), prioritize by exploitability + reach, propose tickets to owning teams.
- **Why**: The vuln list stops being unmanageable.
- **Stages**: pull_scans · dedupe · prioritize · ticket

### 5.5 Security review of new service ⚪
- **Trigger**: new repo created with a `service.yaml` indicating it's user-facing
- **What**: Read code, check for OWASP top-10 patterns, verify auth/authz, IAM permissions, secrets handling, logging hygiene; produce a security-review doc with findings.
- **Why**: Security reviews stop being the bottleneck for new services.
- **Stages**: read_code · owasp_scan · auth_check · iam_check · secrets_check · synthesize

### 5.6 Audit log review ⚪
- **Trigger**: weekly cron
- **What**: Walk audit logs for unusual patterns (new IAM roles, off-hours admin access, mass data reads), surface anomalies.
- **Why**: Insider risk + breach detection without a SOC.
- **Stages**: pull_logs · classify_anomalies · file_alerts

### 5.7 IAM permission drift ⚪
- **Trigger**: monthly cron + new IAM grant webhook
- **What**: Compare current IAM grants against baseline policy; identify principals with broader permissions than they need; propose tightening.
- **Why**: Least-privilege stays least-privilege.
- **Stages**: list_grants · usage_diff · propose_tightening · pr

### 5.8 Supply chain monitor ⚪
- **Trigger**: daily cron
- **What**: For each direct dep, check (a) ownership change, (b) maintainer count change, (c) new advisory; flag anything suspicious.
- **Why**: SolarWinds / left-pad-style supply chain attacks have a chance of being caught.
- **Stages**: list_deps · per_dep_check · flag

---

## 6. Customer & support

The interface between engineering and the company's revenue.

### 6.1 Customer escalation triage 🟡
- **Trigger**: Zendesk priority `urgent` ticket created
- **What**: Read ticket → tenant diagnostics ‖ memory of similar past incidents → drafted reply for human send.
- **Why**: Surfaces prior incidents from team memory; pulls tenant logs.
- **Stages**: read_ticket · tenant_diagnostics ‖ memory_search · drafts
- See `user-guide.md` §8.6.

### 6.2 Bug-report reproducer ⚪
- **Trigger**: Linear / Jira ticket with label `bug`
- **What**: Read the report, attempt repro in a sandbox, attach repro steps + minimal failing test to the ticket.
- **Why**: Bug reports become actionable in minutes; eng time spent fixing, not investigating.
- **Stages**: read_report · sandbox_repro · attach_steps_and_test

### 6.3 Support ticket categorizer ⚪
- **Trigger**: every new support ticket
- **What**: Classify (bug / feature-request / how-to / billing / other), tag with owning team, route.
- **Why**: Routing latency drops to seconds; mis-routes drop dramatically.
- **Stages**: read_ticket · classify · route

### 6.4 Customer logs investigator ⚪
- **Trigger**: support agent triggers manually with `tenant_id` + `time_window`
- **What**: Pull tenant-scoped logs, find errors / anomalies in the window, summarize; reply to the support ticket with findings.
- **Why**: Support engineer doesn't context-switch into log-spelunking mode.
- **Stages**: pull_logs · classify · summarize · reply

### 6.5 Customer-impact estimator ⚪
- **Trigger**: chain from `incident-triage`
- **What**: For an incident, identify which customers are affected (tenant ID enumeration), estimate severity per customer, draft per-customer notification.
- **Why**: Customer comms during incidents become precise rather than blast-everyone.
- **Stages**: identify_affected_tenants · per_tenant_severity · draft_per_customer

---

## 7. Cost & resource

Bills don't stay flat; nobody owns "make sure we're not on fire financially."

### 7.1 Cost anomaly investigation 🟡
- **Trigger**: cloud-billing alert (daily spend > 1.5× rolling baseline)
- **What**: Cost breakdown → correlate with deploys / infra changes → owning-team Jira.
- **Why**: Names the culprit before the bill closes.
- **Stages**: cost_breakdown · correlate · file_ticket
- See `user-guide.md` §8.7.

### 7.2 Idle resource sweeper ⚪
- **Trigger**: weekly cron
- **What**: List EC2 instances / RDS / Redshift / EKS nodes with < 5% utilization for 7+ days; propose owner-approved decom.
- **Why**: Cloud bill goes down predictably without humans hunting.
- **Stages**: list_idle · classify · propose_decom (gate per resource) · execute

### 7.3 Reserved-instance optimizer ⚪
- **Trigger**: monthly cron
- **What**: Analyze last-month usage; propose RI / Savings Plan changes; quote the saving; gated execute.
- **Why**: RI optimization stops being an annual project.
- **Stages**: analyze_usage · propose · quote · execute (gate)

### 7.4 Storage tier mover ⚪
- **Trigger**: monthly cron
- **What**: Identify S3 / GCS objects untouched for > 90d; propose moving to cold storage tier.
- **Why**: Storage costs stop being O(time × growth).
- **Stages**: scan_objects · classify_age · propose_move (gate per bucket) · execute

---

## 8. Product & planning

The "we'd love to do this consistently but it's nobody's job" bucket.

### 8.1 RFC reviewer ⚪
- **Trigger**: new design doc / RFC published in Confluence / Notion
- **What**: Read related code, past ADRs, known constraints in memory; post structured critique to the RFC; schedule a review meeting with proposed agenda.
- **Why**: RFC reviews don't sit in someone's "to do" pile for two weeks.
- **Stages**: read_rfc · find_related · critique · schedule_meeting

### 8.2 ADR generator ⚪
- **Trigger**: PR merged with label `arch-decision`
- **What**: From the PR's body + linked discussions, draft an Architecture Decision Record; commit to `docs/adr/`.
- **Why**: ADRs get written; institutional memory survives turnover.
- **Stages**: read_pr · synthesize · commit_adr

### 8.3 Roadmap synthesizer ⚪
- **Trigger**: weekly cron
- **What**: Pull team's open epics + delivered features + customer asks; draft a roadmap update for the leadership channel.
- **Why**: Leadership has visibility without weekly status meetings.
- **Stages**: gather · classify · draft · post

### 8.4 OKR tracker ⚪
- **Trigger**: weekly cron
- **What**: For each OKR, query the source-of-truth metric, compute progress, surface at-risk ones.
- **Why**: OKR check-ins become 5 minutes, not 50.
- **Stages**: per_okr_pull · classify · surface_at_risk

### 8.5 Sprint planning prep ⚪
- **Trigger**: cron the day before sprint planning
- **What**: List candidate tickets ranked by priority + dependencies; draft a proposed sprint scope.
- **Why**: Planning meetings start with a draft, not a blank page.
- **Stages**: list_candidates · rank · draft_scope

---

## 9. Communication & coordination

The "I spent 2 hours writing a Slack post" bucket.

### 9.1 Standup prep 🟡
- **Trigger**: cron every weekday at 7:30am
- **What**: For each engineer, summarize yesterday's git / Jira / Slack activity into a draft standup message.
- **Why**: Replace humans-reading-Jira-and-Slack-each-morning.
- **Stages**: roster · per_engineer_summary · post
- See `user-guide.md` §8.5.

### 9.2 Weekly status update ⚪
- **Trigger**: cron Friday 4pm
- **What**: For the team, summarize: what shipped, what's blocked, what's coming. Post to leadership channel.
- **Why**: The weekly email goes out automatically, with consistency.
- **Stages**: gather_shipped · gather_blocked · gather_upcoming · synthesize · post

### 9.3 Slack escalation triage ⚪
- **Trigger**: bot mention in `#help-eng` or `#support`
- **What**: Read the question, search docs + codebase + memory for an answer; respond with a draft for the on-duty engineer to send (or auto-send for high-confidence cases).
- **Why**: Slack questions get a thoughtful first answer in seconds, not hours.
- **Stages**: read_question · search · draft_answer · maybe_send

### 9.4 Meeting prep ⚪
- **Trigger**: 30 minutes before a calendar event for the on-call architect
- **What**: For the meeting, find: attendees' recent activity, previous meeting notes if recurring, related docs; produce a one-page brief.
- **Why**: Architects walk into meetings prepared without 30 min of prep work.
- **Stages**: read_calendar · gather_context · synthesize_brief · DM_to_user

### 9.5 Action-item tracker ⚪
- **Trigger**: cron 24h after every meeting recording
- **What**: Read the recording transcript, extract action items + owners, create tickets, post to channel.
- **Why**: Action items don't get lost in transcripts.
- **Stages**: read_transcript · extract · create_tickets · post

### 9.6 1:1 prep ⚪
- **Trigger**: 1h before a recurring 1:1 calendar event
- **What**: Pull report's recent activity (PRs, incidents, Jira, Slack-mood-signal); draft talking points for the manager.
- **Why**: 1:1s start with concrete material, not "how's it going?"
- **Stages**: gather_report_activity · synthesize · DM_to_manager

---

## 10. Quality & testing

The compounding-debt bucket.

### 10.1 Test flake hunter ⚪
- **Trigger**: nightly cron analyzing the last week's CI runs
- **What**: Identify tests that intermittently fail (>5% flake rate); classify cause (timing / env / actually-broken); file owner ticket.
- **Why**: Flake doesn't get worse over time.
- **Stages**: analyze_ci · classify_flakes · per_flake_ticket

### 10.2 Coverage gap analysis ⚪
- **Trigger**: weekly cron + post-PR
- **What**: Identify code regions with < 60% coverage that have changed in last quarter; propose specific tests to write.
- **Why**: Coverage erosion gets caught and named.
- **Stages**: pull_coverage · cross_with_changes · propose_tests

### 10.3 E2E test maintainer ⚪
- **Trigger**: E2E suite failure
- **What**: Inspect the failing test; check whether (a) the app changed (test needs updating) or (b) the app actually broke; propose appropriate action.
- **Why**: E2E suite stays useful; failing tests don't get rubber-stamp re-run.
- **Stages**: analyze_failure · classify · propose_action

### 10.4 Mutation testing analyzer ⚪
- **Trigger**: weekly cron
- **What**: Run mutation testing on critical modules; identify mutants that survived (gaps in test quality); file tickets.
- **Why**: Test quality stops being assumed and becomes measured.
- **Stages**: run_mutations · find_survivors · ticket

### 10.5 Performance benchmark drift ⚪
- **Trigger**: nightly cron
- **What**: Run perf benchmarks; compare to last 7 days; flag any drift > 5%.
- **Why**: Perf regressions don't pile up between releases.
- **Stages**: run_benchmarks · compare · flag

---

## 11. Data & pipelines

The "data team" or "platform team" workload.

### 11.1 Data quality monitor ⚪
- **Trigger**: hourly cron
- **What**: For each tracked dataset, check freshness / null-rate / cardinality / schema drift; surface anomalies to the owning team.
- **Why**: Data quality issues caught upstream of the dashboard nobody-noticed-was-broken.
- **Stages**: per_dataset_check · classify · alert

### 11.2 ETL failure triage ⚪
- **Trigger**: ETL pipeline failure event (Airflow / Dagster / dbt)
- **What**: Read the failed task, gather upstream-dependency state, classify (transient / data-issue / code-bug); propose action.
- **Why**: Pipeline failures get triaged in minutes, not next-morning.
- **Stages**: read_failure · gather_upstream · classify · propose_action

### 11.3 Schema migration coordinator ⚪
- **Trigger**: PR opened with label `schema-change`
- **What**: Identify downstream consumers of the changing schema; check their compatibility; propose ordered rollout.
- **Why**: Producer-consumer schema breakage stops being a recurring incident.
- **Stages**: identify_consumers · per_consumer_compat_check · propose_ordering

### 11.4 Backfill orchestrator ⚪
- **Trigger**: manual ("backfill X from date A to date B")
- **What**: Plan the backfill in chunks, execute with checkpointing, monitor for failures, gated approval before destructive steps.
- **Why**: Backfills don't run for 18 hours and silently drop data.
- **Stages**: plan_chunks · per_chunk_execute · monitor · gate_destructive_steps

### 11.5 Data lineage investigator ⚪
- **Trigger**: manual ("where does column X come from?")
- **What**: Walk the lineage graph upstream + downstream from the column; produce a one-page report with citations.
- **Why**: Data archaeology stops being a multi-hour Slack thread.
- **Stages**: locate · upstream_walk · downstream_walk · synthesize

---

## 12. Knowledge & onboarding

Compounds with memory — every workflow run becomes future onboarding material.

### 12.1 Onboarding buddy ⚪
- **Trigger**: HRIS event (new engineer starts) → cron daily for first 30 days
- **What**: Assign graduated starter tasks; answer questions in DMs; flag stuck points to the assigned mentor.
- **Why**: Onboarding is consistent across hires; mentors aren't burdened with FAQ.
- **Stages**: per_day_check · gather_progress · assign_or_help

### 12.2 Codebase Q&A bot ⚪
- **Trigger**: bot mention in any engineering Slack channel
- **What**: Search code + docs + memory for an answer; respond with a citation-backed answer; learn from corrections.
- **Why**: New hires don't have to interrupt a senior 8 times a day.
- **Stages**: read_question · search · answer · learn_from_corrections

### 12.3 API documentation generator ⚪
- **Trigger**: PR merged that adds / changes a public API endpoint
- **What**: From the OpenAPI / GraphQL schema + handler code, generate updated docs; commit to docs site.
- **Why**: Docs stay in sync with code without docs being a chore.
- **Stages**: read_changes · generate_docs · commit

### 12.4 Internal wiki updater ⚪
- **Trigger**: monthly cron
- **What**: Scan internal wiki / Confluence for outdated pages (last edit > 1 year, references deprecated systems); propose deletions / updates to owners.
- **Why**: The wiki stops becoming a graveyard of half-true pages.
- **Stages**: scan_pages · classify_freshness · propose_actions

### 12.5 Design-doc synthesizer ⚪
- **Trigger**: meeting recording + meeting notes
- **What**: Synthesize a draft design doc with decisions, open questions, action items; link to related Confluence pages; post for review.
- **Why**: Meetings produce design docs automatically.
- **Stages**: read_recording · read_notes · synthesize · link_related · post_for_review

---

## Selecting your wedge

If you're looking at this catalog and wondering where to start with Conductor, **almost every team's highest-value first workflow is one of**:

| Persona | Best wedge | Why |
|---|---|---|
| SRE / on-call team | §1.1 incident triage | Highest-frequency pain; biggest measurable ROI (MTTR delta). |
| Platform engineering team | §3.1 release orchestration | Removes 8+ manual steps; touches every team eventually. |
| Security team | §5.1 CVE response | Compresses a 2-4 day cycle to hours; visible to leadership. |
| Customer success / support | §6.1 customer escalation triage | Each automated triage saves 30+ min of engineer time. |
| Engineering leader | §9.1 standup prep | Cheap to ship; daily-touch visibility for the leader; teams notice fast. |

After your first wedge lands and the team trusts the system, the natural expansion is into adjacent workflows in the same category — incident triage → on-call handoff → alerts triage, or release orchestration → dependency upgrade → canary analyzer.

---

## Adding a workflow

If you want to author a workflow from this catalog (or a new one), see:
- [`user-guide.md` §4](./user-guide.md#4-authoring-workflows) — the YAML shape
- [`user-guide.md` §5](./user-guide.md#5-authoring-plugins) — the plugin layout (agents + MCP servers)
- [`user-guide.md` §8](./user-guide.md#8-use-cases) — 10 worked YAML examples

If you want to contribute a workflow back, PRs are welcome at `workflows-examples/<name>.yaml` plus the corresponding plugin (or a note in the manifest that the workflow's plugin already exists).

---

*Catalog version 1.0 · last updated 2026-04-30 · 70 workflows across 12 categories.*
