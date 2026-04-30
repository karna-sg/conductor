# conductor-plugin-sre

> SRE tooling for Conductor — observability, diagnostics, deploy controls, postmortem authoring.

Phase-1 reference plugin (P1-10). MCP servers are currently stubbed via `@conductor/testing`'s `conductor-mock-mcp` driven by JSON fixtures. Production MCP server implementations land in P3-8.

## Bundles

- **MCP servers**: `datadog`, `sentry`, `kubectl`, `deploy_history`
- **Agent profiles**: `sre.triager`, `sre.debugger`, `sre.mitigator`, `sre.postmortem`
- **Workflows**: `incident-triage`
- **Permission defaults**: denies destructive k8s and production deploy operations

## Layout

```
plugins/sre/
├── manifest.yaml            # plugin manifest (entry point)
├── agents/                  # agent profile markdown
│   ├── triager.md
│   ├── debugger.md
│   ├── mitigator.md
│   └── postmortem.md
├── fixtures/                # mock MCP fixtures (replaced with real servers later)
│   ├── datadog.json
│   ├── sentry.json
│   ├── kubectl.json
│   └── deploy-history.json
└── README.md
```

## Status

Phase-1 stub. Agent prompts are real but tool servers are mocks. The `incident-triage` workflow exercises every primitive (memory scopes, plan-mode gate, isolation worktree, parallel comms, on-completion hook).

To go production-ready in Phase 3 (P3-8): replace each `mock-mcp` server with a real MCP server (DataDog, Sentry, k8s kubectl-proxy, deploy-history adapter).
