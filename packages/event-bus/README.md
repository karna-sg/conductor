# @conductor/event-bus

> Event-bus abstraction for Conductor. NATS JetStream implementation for production; in-memory implementation for tests.

Plan ticket **P2-1**.

## Why

Phase-2 introduces an event-driven architecture: `apps/ingest` publishes normalized events, `apps/trigger-router` consumes them and starts workflows. The `EventBus` interface decouples these services from the transport (NATS today, Kafka or Redis Streams later).

## Subject convention

```
conductor.<orgId>.events.<source>
```

Examples:
- `conductor.acme.events.pagerduty`
- `conductor.acme.events.github`
- `conductor.default.events.cron`

The trigger-router subscribes to `conductor.<orgId>.events.>` (wildcard) and routes by examining the event's `source`.

## API

```ts
import { createNatsEventBus, type EventEnvelope } from '@conductor/event-bus'

const bus = await createNatsEventBus({ servers: 'nats://localhost:4222' })

await bus.publish('conductor.default.events.pagerduty', {
  id: 'evt_001',
  source: 'pagerduty',
  eventType: 'incident.triggered',
  publishedAt: new Date().toISOString(),
  payload: { /* ... */ },
})

const sub = await bus.subscribe(
  'conductor.default.events.>',
  async (envelope) => {
    // handle
  },
  { durable: 'trigger-router' },
)

// later
await sub.unsubscribe()
await bus.close()
```

For tests:

```ts
import { InMemoryEventBus } from '@conductor/event-bus'

const bus = new InMemoryEventBus()
await bus.publish('foo.bar', { /* envelope */ })
```

## Streams

The NATS impl auto-creates a JetStream stream per `conductor.<orgId>.events` subject prefix. Stream name is derived from the subject (`.` → `_`). Retention defaults to 7 days; tweak via `streamMaxAgeSeconds`.

## Phase-3 additions

- Per-tenant ACLs on subjects.
- Schema registry: enforce `EventEnvelope.payload` shape per `source`.
- Cross-region NATS clustering / leaf nodes.
