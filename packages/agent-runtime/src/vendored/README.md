# `src/vendored/` — Claude Code runtime subsystems

This directory will hold a curated, minimized fork of the Claude Code TypeScript source.

## Blocker: legal sign-off

**Do not populate this directory until legal sign-off lands** (plan risk R-1). If permanently blocked, we pivot to wrapping `@anthropic-ai/claude-code-sdk` + MCP SDK instead of copying — in which case this directory is renamed / removed.

## Files to import (per plan §20.1 / P0-2)

From `collection-claude-code-source-code/claude-code-source-code/`:

- `src/QueryEngine.ts`
- `src/Tool.ts`, `src/tools.ts`, `src/utils/toolSearch.ts`
- `src/hooks/*`, `src/utils/hooks.ts`, `src/schemas/hooks.ts`
- `src/services/mcp/*`, `src/utils/mcpWebSocketTransport.ts`
- `src/utils/permissions/*`, `src/types/permissions.ts`
- `src/utils/worktree.ts`
- `src/memdir/*`
- `src/coordinator/coordinatorMode.ts`
- `src/tools/AgentTool/AgentTool.tsx`
- `src/remote/RemoteSessionManager.ts`, `src/remote/SessionsWebSocket.ts`
- `src/Task.ts`, `src/tasks/types.ts`
- `src/state/*`
- `src/entrypoints/sdk/coreTypes.ts`

## Files to strip (per plan P0-3)

- `src/ink/*`, `src/components/*`, `src/main.tsx`
- `src/interactiveHelpers.tsx`
- `src/cli/print.ts`
- `src/vim/*`, `src/voice/*`, `src/keybindings/*`

## Bun intrinsics

The decompiled sources rely on Bun's `feature()` / `MACRO` / `bun:bundle`. Reuse `scripts/transform.mjs` + `scripts/stub-modules.mjs` from the CC source repo to compile under Node / esbuild (see the CC repo's `QUICKSTART.md`). Plan §20.3 budgets 2 additional days for stub creation.

## Lint / typecheck policy

- **Typechecked** by this package's `tsconfig.json`.
- **Not linted** — the root `eslint.config.js` ignores `packages/agent-runtime/src/vendored/**`.
- **Not published-source-of-truth** — changes to vendored files are recorded here with a dated note + upstream reference.

## Vendoring workflow

1. Copy the upstream file verbatim into `src/vendored/<original path>`.
2. Run `scripts/transform.mjs` to rewrite Bun intrinsics.
3. Iterate with `tsc --noEmit` until clean.
4. Export only what `runStage` needs via `src/vendored/index.ts` (the internal re-export barrel).
5. Any edit beyond auto-transforms must be noted in `CHANGES.md` in this directory.
