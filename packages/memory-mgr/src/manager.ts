import type {
  MemoryEntry as RuntimeMemoryEntry,
  MemoryHandle,
} from '@conductor/agent-runtime'
import { selectRelevant } from './relevance.js'
import type { MemoryStore } from './store.js'
import type { MemoryEntry, MemoryQuery, MemoryWriteInput } from './types.js'

export interface BuildHandleOptions {
  /** Used when `runStage` calls memory.read([]) — fallback scopes. */
  defaultScopes?: readonly string[]
}

/**
 * High-level memory orchestrator. Combines a {@link MemoryStore} with a
 * relevance selector and exposes the API consumed by the agent runtime.
 */
export class MemoryManager {
  constructor(private readonly store: MemoryStore) {}

  async listAll(): Promise<readonly MemoryEntry[]> {
    return this.store.list()
  }

  async query(q: MemoryQuery): Promise<readonly MemoryEntry[]> {
    const all = await this.store.list()
    return selectRelevant(all, q)
  }

  async write(input: MemoryWriteInput): Promise<MemoryEntry> {
    return this.store.write(input)
  }

  /**
   * Promote a memory to a broader scope by writing a fresh entry there.
   * Phase-2: a direct write. Phase-3 swaps for a PR-based promotion.
   */
  async promote(entryId: string, toScope: string): Promise<MemoryEntry> {
    const all = await this.store.list()
    const entry = all.find((e) => e.id === entryId)
    if (!entry) throw new Error(`unknown memory id: ${entryId}`)
    return this.store.write({
      scope: toScope,
      type: entry.type,
      name: entry.name,
      description: entry.description,
      body: entry.body,
      ...(entry.tags ? { tags: entry.tags } : {}),
    })
  }

  /**
   * Build a `MemoryHandle` compatible with `@conductor/agent-runtime`'s
   * `StageOptions.memory`. Reads cascade across the requested scopes; writes
   * land at the narrowest scope passed by the caller.
   */
  buildHandle(opts: BuildHandleOptions = {}): MemoryHandle {
    const defaults = opts.defaultScopes ?? []
    return {
      read: async (scopes) => {
        const search = scopes.length > 0 ? scopes : defaults
        const found = await this.query({ scopes: search })
        return found.map(toRuntime)
      },
      write: async (entry) => {
        await this.write({
          scope: entry.scope,
          type: entry.type,
          name: entry.name,
          description: entry.description,
          body: entry.body,
        })
      },
    }
  }
}

function toRuntime(e: MemoryEntry): RuntimeMemoryEntry {
  return {
    scope: e.scope,
    type: e.type,
    name: e.name,
    description: e.description,
    body: e.body,
  }
}
