# @conductor/memory-mgr

> Typed, scoped, persistent memory for Conductor agent stages.

Plan tickets **P2-4** (git store), **P2-5** (writes), **P2-6** (relevance selector), **P2-7** (wired into runStage).

This Phase-2 build delivers:

- **FilesystemMemoryStore** — markdown files at `<root>/<scope>/<slug>.md`, frontmatter holds typing.
- **MemoryManager** — high-level API with cascading reads, keyword-based relevance, scope-aware writes, and a runtime-compatible `buildHandle()`.

## Disk layout

```
<root>/
├── team/sre/pinc-001-lessons.md       # scope: team:sre
├── service/payments/cache-tuning.md   # scope: service:payments
└── workflow/incident-triage/...
```

Each `.md` file:

```markdown
---
name: PINC-001 lessons
description: Payment timeout regression — symptom + mitigation playbook
type: project
scope: team:sre
tags: [incident, payments, timeout]
---

Symptoms: ...
Detected via: ...
Root cause: ...
```

The **directory** path determines `scope` (e.g. `team/sre/...` → `team:sre`); the optional `scope:` frontmatter overrides this.

## API

```ts
import { FilesystemMemoryStore, MemoryManager } from '@conductor/memory-mgr'

const mgr = new MemoryManager(new FilesystemMemoryStore('/var/conductor/memory'))

// Query (cascading scopes, optional keyword filter, type filter, limit)
const matches = await mgr.query({
  scopes: ['workflow:incident-triage', 'team:sre', 'service:payments'],
  query: 'timeout',
  type: 'project',
  limit: 5,
})

// Write
await mgr.write({
  scope: 'team:sre',
  type: 'project',
  name: 'PINC-001 lessons',
  description: '...',
  body: '...',
})

// Promote a memory to a broader scope (Phase-2 simple impl: write to new path)
await mgr.promote('team/sre/pinc-001-lessons.md', 'org:global')

// Build a runtime-compatible MemoryHandle for `runStage`
const handle = mgr.buildHandle({ defaultScopes: ['team:sre'] })
```

## Phase-3 additions

- **Git integration**: clone/pull/commit/push instead of just file writes (plan §1.1).
- **Sonnet relevance**: replace the keyword scorer with an LLM-based selector (plan §22.1 P2-6 — naming kept the same so swapping is local).
- **Tantivy index**: in-process search index rebuilt on pull (today: linear scan).
- **Promotion via PR**: open a PR from narrow → broad branch instead of a direct write.
