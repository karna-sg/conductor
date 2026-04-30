# plugins

Reference plugins shipped with Conductor. Each plugin bundles MCP servers, agent profiles, workflows, hooks, and output styles (see plan §6).

Planned reference plugins (per plan §23.1 P3-8):

| Path | Scope |
|---|---|
| `sre/`           | SRE — PagerDuty, DataDog, k8s, Sentry |
| `security/`      | CVE response, secret leaks, audit evidence |
| `release/`       | Release orchestrator, dependency stewardship |
| `comms/`         | Slack, Statuspage, Jira comments, stakeholder drafts |
| `data-pipeline/` | Airflow/dbt/BigQuery diagnostics |

Plugins are published separately from the monorepo but live here for co-development during Phases 1–3. Post-GA they may move to their own repos.
