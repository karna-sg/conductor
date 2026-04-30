# @conductor/workflow-schema

> Zod schemas + YAML loader + validator for Conductor workflow manifests (`conductor/v1`).

Addresses plan tickets **P1-1** (workflow schema) and **P1-2** (validator — schema + structural checks).

## Usage

```ts
import {
  validateWorkflow,
  parseWorkflowYaml,
  readWorkflowYaml,
} from '@conductor/workflow-schema'

const parsed = parseWorkflowYaml(yamlSource)
const result = validateWorkflow(parsed)

if (result.ok) {
  // result.value is a fully-typed WorkflowManifest
} else {
  for (const err of result.errors) {
    console.error(err.path.join('.'), err.message)
  }
}
```

## Validation layers

1. **Schema** — Zod (types, enums, required fields, shape).
2. **Structural** — unique stage ids, `depends_on` reachability, no cycles.
3. *(Phase 2)* **Reference** — resolve agent profiles / plugin tools / memory scopes against the registry.
4. *(Phase 3)* **Policy** — evaluate declared `policy.envelope` against OPA rules.

Layers 3 and 4 live outside this package (they need a registry + policy engine at hand).

## YAML shape

See plan §9 and `tests/fixtures/incident-triage.yaml` for the canonical example. The top-level shape is:

```yaml
apiVersion: conductor/v1
kind: Workflow
metadata:    { name, version, owners?, description?, labels? }
triggers:    [ Trigger, ... ]                 # event | cron | manual | chain
inputs:      { <name>: InputSpec, ... }       # typed workflow inputs
uses:        [ PluginUse, ... ]               # plugin semver-pinned deps
memory:      { read?: Scope[], write?: Scope[] }
policy:      { envelope: { allow[], deny[] } }
stages:      [ Stage, ... ]                   # the DAG
on_failure:  [ StageHook, ... ]
```

## JSON Schema emission

Not yet. Planned for Phase 3 when we publish to `json.schemastore.org` for IDE integration.
