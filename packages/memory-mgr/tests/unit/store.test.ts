import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  FilesystemMemoryStore,
  MemoryManager,
  selectRelevant,
  type MemoryEntry,
} from '../../src/index.js'

describe('FilesystemMemoryStore', () => {
  let root: string
  let store: FilesystemMemoryStore

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'cnd-mem-'))
    store = new FilesystemMemoryStore(root)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('writes to scope-derived path', async () => {
    const entry = await store.write({
      scope: 'team:sre',
      type: 'project',
      name: 'PINC-001 lessons',
      description: 'symptom + mitigation playbook',
      body: 'Symptoms: ...',
    })
    expect(entry.scope).toBe('team:sre')
    expect(entry.path).toMatch(/team\/sre\/.*\.md$/)
  })

  it('reads back what it writes', async () => {
    const written = await store.write({
      scope: 'team:sre',
      type: 'project',
      name: 'A',
      description: 'desc-a',
      body: 'body-a',
    })
    const reread = await store.read(written.path)
    expect(reread?.name).toBe('A')
    expect(reread?.description).toBe('desc-a')
    expect(reread?.body.trim()).toBe('body-a')
  })

  it('lists every memory under the root', async () => {
    await store.write({ scope: 'team:sre', type: 'project', name: 'A', description: '', body: '' })
    await store.write({
      scope: 'service:payments',
      type: 'reference',
      name: 'B',
      description: '',
      body: '',
    })
    const all = await store.list()
    expect(all).toHaveLength(2)
    expect(all.map((e) => e.scope).sort()).toEqual(['service:payments', 'team:sre'])
  })

  it('returns null for unknown read', async () => {
    const result = await store.read('does/not/exist.md')
    expect(result).toBeNull()
  })
})

describe('MemoryManager', () => {
  let root: string
  let mgr: MemoryManager

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'cnd-memm-'))
    mgr = new MemoryManager(new FilesystemMemoryStore(root))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('queries by scope cascade', async () => {
    await mgr.write({ scope: 'team:sre', type: 'project', name: 'x', description: 'sre x', body: '' })
    await mgr.write({
      scope: 'team:other',
      type: 'project',
      name: 'y',
      description: 'other y',
      body: '',
    })
    const result = await mgr.query({ scopes: ['team:sre'] })
    expect(result).toHaveLength(1)
    expect(result[0]?.scope).toBe('team:sre')
  })

  it('keyword filter ranks name matches higher than body matches', async () => {
    await mgr.write({
      scope: 'team:sre',
      type: 'project',
      name: 'payment timeout',
      description: 'p',
      body: 'cache',
    })
    await mgr.write({
      scope: 'team:sre',
      type: 'project',
      name: 'cache miss',
      description: 'q',
      body: 'payment',
    })
    const result = await mgr.query({ scopes: ['team:sre'], query: 'payment' })
    expect(result).toHaveLength(2)
    // Name match should outrank body match.
    expect(result[0]?.name).toBe('payment timeout')
  })

  it('promotes a memory to a broader scope', async () => {
    const written = await mgr.write({
      scope: 'team:sre',
      type: 'project',
      name: 'X',
      description: 'd',
      body: 'b',
    })
    const promoted = await mgr.promote(written.id, 'org:global')
    expect(promoted.scope).toBe('org:global')
    expect(promoted.path).toMatch(/^org\/global\//)
    const all = await mgr.listAll()
    expect(all).toHaveLength(2)
  })

  it('builds a runtime-compatible MemoryHandle', async () => {
    await mgr.write({
      scope: 'team:sre',
      type: 'project',
      name: 'X',
      description: 'a desc',
      body: '',
    })
    const handle = mgr.buildHandle({ defaultScopes: ['team:sre'] })

    // empty scopes — falls back to defaults
    const found = await handle.read([])
    expect(found).toHaveLength(1)
    expect(found[0]?.name).toBe('X')

    // explicit scope still works
    const explicit = await handle.read(['team:sre'])
    expect(explicit).toHaveLength(1)

    // unmatched scope yields nothing
    const empty = await handle.read(['team:other'])
    expect(empty).toEqual([])
  })

  it('handle.write persists via store', async () => {
    const handle = mgr.buildHandle()
    await handle.write({
      scope: 'team:sre',
      type: 'reference',
      name: 'runbook',
      description: 'd',
      body: 'b',
    })
    const all = await mgr.listAll()
    expect(all).toHaveLength(1)
  })
})

describe('selectRelevant', () => {
  function entry(over: Partial<MemoryEntry>): MemoryEntry {
    return {
      id: over.path ?? 'p',
      path: over.path ?? 'p',
      scope: over.scope ?? 'team:sre',
      type: over.type ?? 'project',
      name: over.name ?? 'name',
      description: over.description ?? 'desc',
      body: over.body ?? '',
      modifiedAt: over.modifiedAt ?? Date.now(),
      ...(over.tags ? { tags: over.tags } : {}),
    }
  }

  it('limits results', () => {
    const entries: MemoryEntry[] = []
    for (let i = 0; i < 100; i++) entries.push(entry({ path: `p${i}`, name: `n${i}` }))
    const result = selectRelevant(entries, { scopes: ['team:sre'], limit: 5 })
    expect(result).toHaveLength(5)
  })

  it('filters by type', () => {
    const entries = [
      entry({ name: 'p1', type: 'project' }),
      entry({ name: 'r1', type: 'reference' }),
    ]
    const result = selectRelevant(entries, { scopes: ['team:sre'], type: 'reference' })
    expect(result.map((e) => e.name)).toEqual(['r1'])
  })

  it('returns no matches when no token scores', () => {
    const result = selectRelevant([entry({ name: 'foo' })], {
      scopes: ['team:sre'],
      query: 'nonexistent',
    })
    expect(result).toEqual([])
  })
})
