# packages

Libraries consumed by one or more apps. Each package is its own pnpm workspace package and publishable to the private npm registry.

Planned packages (per plan §17):

| Path | Purpose |
|---|---|
| `agent-runtime/`   | Forked Claude Code harness — the `runStage()` entry point |
| `workflow-schema/` | YAML schema + Zod validator + TS types for `conductor/v1` |
| `trace-store/`     | JSONL writer/reader + object-store adapter |
| `memory-mgr/`      | Git-backed memory + tantivy/lunr index |
| `policy-engine/`   | OPA wrapper (sidecar + WASM) |
| `event-bus/`       | NATS JetStream client abstraction |
| `coordinator/`     | Coordinator stage runner |
| `worktree-farm/`   | Worktree pool client |
| `plugin-sdk/`      | Plugin-author SDK (scaffolder, manifest types) |
| `telemetry/`       | OTel bootstrap + tracing helpers |
| `auth/`            | Shared SSO/RBAC utilities |
| `testing/`         | Mock MCP, mock LLM, harness test kit |

`packages/agent-runtime` must remain embeddable standalone — zero Conductor-specific imports.
