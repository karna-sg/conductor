# @conductor/agent-runtime

> The Claude Code agent harness, repackaged for Conductor.

The runtime exposes a single primitive: `runStage()`. Given a stage spec — profile, tools, memory handle, cwd, model, hooks — it runs a bounded agent session to completion, yielding events as they occur.

## Status

**Phase 0 stub.** `runStage()` throws `UnimplementedError`. The real implementation lands with **P0-2** (vendoring the Claude Code source into `src/vendored/`) and **P0-4** (wiring `runStage` through to `ask()`). See plan §20.

## API surface

```ts
import { runStage, type StageEvent, type StageOptions } from '@conductor/agent-runtime'

for await (const event of runStage(options)) {
  // persist event to trace store, forward to UI, react to tool calls, ...
}
```

See [`src/types.ts`](./src/types.ts) for the full contract.

## Invariants

1. **Zero Conductor-specific imports.** This package must remain embeddable in other agentic systems — the scheduler, dry-run CLI, and third-party consumers are all symmetric clients.
2. **Vendored code lives under `src/vendored/`.** It is typechecked but not linted (ESLint ignores it at the root). Any edits are documented in `src/vendored/README.md`.
3. **Public API is the narrow waist.** Do not re-export internal `QueryEngine` / `Tool` / `Task` types from `src/vendored/`; keep the contract in `src/types.ts`.

## Testing

- `pnpm test` — unit tests against the public API.
- `pnpm test:integ` — integration tests using `@conductor/testing` (mock MCP + mock LLM), once that package lands.
