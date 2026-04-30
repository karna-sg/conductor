# @conductor/cli

> The `conductor` dev CLI — validate workflows, dry-run them against fixtures.

Plan tickets **P1-2** (validate) and **P1-3** (dry-run, partial — `--mock` mode works now; `--live` depends on runtime vendoring).

## Install (within the monorepo)

```bash
pnpm --filter @conductor/cli build
pnpm --filter @conductor/cli exec conductor --help
```

Or, once the root `conductor` bin is globally linked, simply `conductor --help`.

## Commands

### validate

```bash
conductor validate <path-to-workflow.yaml>
```

Parses the YAML, applies the `conductor/v1` schema + structural checks (unique stage ids, `depends_on` reachability, no cycles). Exits non-zero on any error.

### dry-run

```bash
conductor dry-run <path-to-workflow.yaml> --mock <fixture.json>
conductor dry-run <path-to-workflow.yaml> --live            # blocked on P0-2/P0-4
```

Walks the workflow DAG in topological order. In `--mock` mode, each stage's transcript is replayed from the fixture via `@conductor/testing/createMockRunStage`. In `--live` mode, calls `runStage()` from `@conductor/agent-runtime` (currently stubbed).

Fixture format: see `@conductor/testing/mock-runstage` — one JSON file with `{ stages: [{ stage_id, events[], result, event_delay_ms? }] }`.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | success |
| 1 | validation error |
| 2 | runtime error during a stage |
| 64 | usage error |
