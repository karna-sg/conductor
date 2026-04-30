# infra

Deployment and local-dev infrastructure.

| Path | Purpose |
|---|---|
| `docker/`    | `docker-compose.yml` for local dev stack (Temporal, NATS, Postgres, MinIO, Vault, OPA, OTel, Grafana) |
| `helm/`      | Helm charts for staging / production Kubernetes deployment |
| `terraform/` | Cloud infra (object store buckets, secrets, DNS, load balancers) |

See plan §4 and §19 for the local-dev stack, §23.1 for prod deploy notes.
