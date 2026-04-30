# @conductor/ingest

> Conductor HTTP webhook ingest. Normalizes incoming events and publishes them on the event bus.

Plan ticket **P2-2** (the post-refactor shape — Phase-1 ingest also did rule matching + workflow start; that responsibility now lives in `apps/trigger-router`).

## What it does

For every `POST /webhook/:source`:

1. (Optional) verifies an `X-Conductor-Signature: sha256=<hex>` HMAC header against `CONDUCTOR_WEBHOOK_SECRET_<SOURCE>` — skipped if the env var is unset.
2. Normalizes the payload via `@conductor/triggers` (`pagerduty`, `github`, `jira`, generic fallback).
3. Wraps in an `EventEnvelope<NormalizedEvent>` and publishes on `conductor.<orgId>.events.<source>` via `@conductor/event-bus`.

`apps/trigger-router` is the consumer that matches events to workflows and starts Temporal runs.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/webhook/:source` | Accept a raw payload, normalize, publish |
| `GET`  | `/health` | Liveness probe |

## Running

```bash
NATS_URL=nats://localhost:4222 \
  CONDUCTOR_ORG_ID=default \
  pnpm --filter @conductor/ingest start
```

Listens on `CONDUCTOR_INGEST_PORT` (default `4800`).

## Env vars

| Name | Default | Purpose |
|---|---|---|
| `CONDUCTOR_INGEST_PORT` | `4800` | Listen port |
| `CONDUCTOR_INGEST_HOST` | `0.0.0.0` | Listen host |
| `CONDUCTOR_ORG_ID` | `default` | Tenant namespace for the NATS subject |
| `NATS_URL` | `nats://localhost:4222` | NATS JetStream connection |
| `CONDUCTOR_WEBHOOK_SECRET_<SOURCE>` | unset | If set, requires HMAC-SHA256 sig header for that source |

## What ingest no longer does

After P2-2 ingest is intentionally minimal. It does **not**:

- Read or parse trigger rules — that's `apps/trigger-router` + `@conductor/triggers`.
- Validate workflow YAML — that's the trigger-router's responsibility.
- Talk to Temporal — same.
- Maintain a config file — config is env vars only.
