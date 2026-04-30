# @conductor/trace-store

> JSONL-based trace store for Conductor runs (filesystem adapter today; S3/MinIO adapter in Phase 2).

Addresses plan ticket **P1-8** — full LLM-transcript retention (plan §1.1) is realized by `TraceWriter` writing one `events.jsonl` per stage plus JSON metadata per run and stage.

## Layout on disk

```
<root>/runs/<runId>/metadata.json
<root>/runs/<runId>/stages/<stageId>/metadata.json
<root>/runs/<runId>/stages/<stageId>/events.jsonl
```

## API

```ts
import { FilesystemStore, TraceWriter, TraceReader } from '@conductor/trace-store'

const store = new FilesystemStore('/var/conductor/traces')
const writer = new TraceWriter(store)
const reader = new TraceReader(store)

await writer.startRun({
  runId,
  workflowName: 'incident-triage',
  workflowVersion: '1.3.0',
  triggeredBy: { type: 'event', source: 'pagerduty' },
})
await writer.startStage(runId, 'gather')
await writer.writeEvent(runId, 'gather', { kind: 'assistant_text', text: '…' })
await writer.finishStage(runId, 'gather', { status: 'succeeded', outputs: { /* … */ } })
await writer.finishRun(runId, 'succeeded')

for await (const entry of reader.readStageEvents(runId, 'gather')) {
  // stream replay
}
```

## Pluggable store

`TraceStore` is an interface. Today we ship `FilesystemStore` (dev default). Plan P2/P3 adds an `S3Store` adapter.

## Retention

Plan §1.1 locks indefinite retention. Phase 3 adds optional cold-tiering + per-org PII redaction at write time.
