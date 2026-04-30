# tests

Cross-repo test suites that span multiple packages/apps. Per-package unit and integration tests live alongside the code in `packages/*/tests/` and `apps/*/tests/`.

| Path | Purpose | Tool | Runs |
|---|---|---|---|
| `e2e/`   | End-to-end flows across the full stack | Playwright | On merge to main |
| `load/`  | Load tests against staging              | k6         | Nightly |
| `chaos/` | Chaos experiments (Temporal worker kill, NATS partition, …) | Toxiproxy + pumba | Weekly |

See plan §25.1 for the full testing strategy.
