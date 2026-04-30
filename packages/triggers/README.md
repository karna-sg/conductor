# @conductor/triggers

> Shared types + helpers for the event-driven trigger pipeline.

Used by:

- `apps/ingest` — webhook receiver. Normalizes raw payloads into `NormalizedEvent`, then publishes them as `EventEnvelope<NormalizedEvent>` on the bus.
- `apps/trigger-router` — NATS subscriber. Matches incoming events against `TriggerRule[]`, loads + validates the referenced workflow YAMLs, starts Temporal workflows.

## Surface

```ts
import {
  normalizeEvent,
  matchWorkflowsForEvent,
  loadTriggerConfig,
  type NormalizedEvent,
  type NormalizedEventEnvelope,
  type TriggerRule,
  type TriggerConfig,
  type MatchedTrigger,
} from '@conductor/triggers'
```

## Subject convention

`apps/ingest` publishes to:

```
conductor.<orgId>.events.<source>
```

`apps/trigger-router` subscribes to `conductor.<orgId>.events.>`.

## TriggerConfig YAML shape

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

## Filter expressions

The `filter` field is a JS expression evaluated with `{ event, payload }` in scope. Truthy = match. Operator-authored only — never user input. The Phase-2 Trigger Router runs filters in the same `new Function(...)` sandbox; Phase-3 swaps for a sandboxed expression language.
