# workflows-examples

Reference workflow YAMLs that exercise Conductor features. Used as live fixtures by CI `conductor dry-run --mock`.

Each example ships with a `<name>.event.json` (synthetic trigger payload) and a `<name>.mock.json` (per-stage transcript fixture for deterministic `--mock` replay).

## Available examples

| File | Trigger | Plan ref |
|---|---|---|
| `incident-triage.yaml` | PagerDuty `incident.triggered` (SEV1/SEV2) | §9, P1-10 smoke |

## Try it

```bash
# Dry-run end-to-end against the fixture transcript:
pnpm --filter @conductor/cli exec conductor dry-run \
  workflows-examples/incident-triage.yaml \
  --mock workflows-examples/incident-triage.mock.json

# Trigger via the ingest service (requires Temporal + scheduler running):
curl -X POST http://localhost:4800/webhook/pagerduty \
  -H "Content-Type: application/json" \
  -d @workflows-examples/incident-triage.event.json
```

## Planned

- `release-orchestrator.yaml`
- `dependency-steward.yaml`
- `cve-response.yaml`
- `standup-prep.yaml`
