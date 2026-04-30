# apps

Runnable Conductor services. Each app is its own pnpm workspace package.

Planned apps (per plan §17):

| Path | Purpose |
|---|---|
| `console/`         | Next.js web console (run list, traces, gates, plugins) |
| `scheduler/`       | Temporal worker running `ConductorWorkflow` + activities |
| `ingest/`          | HTTP webhook + cron event ingester |
| `trigger-router/`  | NATS consumer → workflow matcher |
| `approval-broker/` | Slack/email/web gate delivery |
| `marketplace/`     | Plugin registry + publisher API |
| `cli/`             | `conductor` dev CLI (validate, dry-run, record) |

Apps may import from `packages/*`. `packages/*` must NOT import from `apps/*`
(enforced by ESLint `import/no-restricted-paths`).
