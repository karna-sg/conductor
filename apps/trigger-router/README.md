# @conductor/trigger-router

> Conductor trigger router. Subscribes to the event bus, matches events against trigger rules, starts Temporal workflows.

Plan ticket **P2-3**.

## Pipeline

```
ingest  --publish-->  NATS  --subscribe-->  trigger-router  --start-->  Temporal
                              |
                              ▼
                         match against trigger-rules.yaml
                              |
                         load + validate workflow YAML
                              |
                         signal triggeredBy = { type: 'event', source }
```

## Configuration

`conductor-trigger-router.yaml` (or `CONDUCTOR_TRIGGER_CONFIG=path`):

```yaml
triggers:
  - source: pagerduty
    workflow: ./workflows-examples/incident-triage.yaml
    inputs:
      default_service: payments

  - source: github
    filter: 'event.eventType === "opened"'
    workflow: ./workflows-examples/pr-review.yaml
```

Field shape lives in `@conductor/triggers` — `TriggerConfig`/`TriggerRule`.

## Env vars

| Name | Default | Purpose |
|---|---|---|
| `CONDUCTOR_TRIGGER_CONFIG` | `conductor-trigger-router.yaml` | Path to the config file |
| `CONDUCTOR_ORG_ID` | `default` | Tenant — subscribes to `conductor.<orgId>.events.>` |
| `NATS_URL` | `nats://localhost:4222` | Event bus connection |
| `TEMPORAL_ADDRESS` | `localhost:7233` | Temporal frontend |
| `TEMPORAL_NAMESPACE` | `default` | Temporal namespace |
| `CONDUCTOR_TASK_QUEUE` | `conductor` | Temporal task queue |

## Run

```bash
NATS_URL=nats://localhost:4222 \
  TEMPORAL_ADDRESS=localhost:7233 \
  CONDUCTOR_TRIGGER_CONFIG=conductor-trigger-router.yaml \
  pnpm --filter @conductor/trigger-router start
```

## How it differs from old (P1) ingest

P1 ingest received webhooks AND matched-and-started workflows in one process. P2 splits this:

- `apps/ingest`: webhook → publish to NATS. Stateless. Easy to scale horizontally.
- `apps/trigger-router`: NATS → match → start Temporal. Stateful (durable consumer). Restartable; messages survive.
