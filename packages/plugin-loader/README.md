# @conductor/plugin-loader

> Loads Conductor plugins (manifest YAML + agent-profile markdown + MCP-server tool discovery) into a queryable `PluginRegistry`.

Consumed by `apps/scheduler` (per-stage activity resolves `stage.agent` and `stage.tools` through a registry built once at worker boot).

## Inputs

A plugin directory with this layout:

```
plugins/<name>/
├── manifest.yaml             # name, version, mcpServers, agents, …
├── agents/
│   ├── triager.md            # YAML frontmatter + role markdown
│   └── …
└── fixtures/                 # optional MCP-fixture data files
```

## API

```ts
import { discoverManifestPaths, loadPlugins, type PluginRegistry } from '@conductor/plugin-loader'

const paths = await discoverManifestPaths('/path/to/plugins')   // -> ['/.../sre/manifest.yaml', ...]
const registry: PluginRegistry = await loadPlugins(paths)

const profile = registry.getAgentProfile('sre.triager')         // AgentProfile | undefined
const tools = registry.resolveTools([
  'datadog.query',
  'kubectl.readonly.*',                                          // glob, expanded against discovered tools
])
```

## Tool discovery

For each `mcpServers[serverName]` entry, the loader spawns the configured stdio command transiently, calls MCP's `tools/list`, captures every tool's `{name, description, inputSchema}`, and constructs a `ToolDescriptor` with the live transport. The transient client is disconnected immediately after.

The activity later spawns its own MCP client(s) with the same transport for the actual `tools/call` round-trips — schemas are cached, processes are not.

## Globbing

`resolveTools()` accepts NATS-style patterns (`*` matches any chars including dots). Exact names are also supported.

## What this package does NOT do

- Validate plugin signatures (Phase 3 — Sigstore / org PKI).
- Maintain long-lived MCP connections (the agent runtime owns those).
- Enforce permission rules (Phase 3 — OPA).
- Reload plugins at runtime (process restart for now).
