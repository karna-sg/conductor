# infra/docker — Conductor local-dev stack

Brings up every backing service the platform depends on in Phase 1–2.

## What's inside

| Service | Purpose | Host port |
|---|---|---|
| **Temporal** + UI | Workflow durability (plan §1.1) | 7233 / 8233 |
| **NATS JetStream** | Event bus (plan §1.1) | 4222 / 8222 |
| **Postgres** | Temporal DB + app metadata | 5432 |
| **MinIO** | S3-compatible trace storage | 9000 / 9001 |
| **OPA** | Policy sidecar (plan P3-3) | 8181 |
| **OTel Collector** | Telemetry fan-out | 4317 / 4318 |
| **Tempo** | Traces backend | 3200 |
| **Prometheus** | Metrics backend | 9090 |
| **Loki** | Logs backend | 3100 |
| **Grafana** | Dashboards | 3000 |

## First run

```bash
cd infra/docker
cp .env.example .env
docker compose up -d
```

Watch logs: `docker compose logs -f temporal` (or any service name).

## Reset

```bash
docker compose down -v       # wipes volumes
```

## Using from Conductor apps

Apps read connection info from env. Sensible defaults:

```bash
export TEMPORAL_ADDRESS=localhost:7233
export NATS_URL=nats://localhost:4222
export POSTGRES_URL=postgres://conductor:conductor@localhost:5432/conductor
export S3_ENDPOINT=http://localhost:9000
export S3_ACCESS_KEY=conductor
export S3_SECRET_KEY=conductor
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
export OPA_URL=http://localhost:8181
```

A future `pnpm run dev` at the repo root will set these automatically and start `docker compose up` alongside watch-mode builds.

## Troubleshooting

- **Temporal fails with "connection refused"**: Postgres healthcheck hasn't passed yet. `docker compose logs postgres` to confirm.
- **Port clash on 5432 / 3000 / 9000**: edit `docker-compose.yml` to remap host ports.
- **OTel collector restart loop**: check `otel/otel-config.yaml` syntax — each exporter must match receivers it references.

## Planned additions (Phase 2+)

- **Vault** (dev mode) for plugin secrets.
- **Promtail** sidecar for structured log shipping (currently OTel handles logs).
- **Traefik** reverse proxy for friendlier URLs.
