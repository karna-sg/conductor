# infra/helm

Helm charts for staging / production Kubernetes deployment.

Planned charts (populated in Phase 2–3):

- `conductor-scheduler`
- `conductor-ingest`
- `conductor-trigger-router`
- `conductor-approval-broker`
- `conductor-console`
- `conductor-marketplace`
- `conductor-worktree-pool` (DaemonSet managing bind-mounted worktrees)

Each chart is versioned via Changesets alongside its source package.
