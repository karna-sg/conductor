import type { MemoryEntry, MemoryQuery } from './types.js'

/**
 * Phase-2 keyword + recency scorer. Phase-3 swaps for a Sonnet-driven selector
 * (plan §22.1 P2-6) — the function signature stays the same so swapping is local.
 */
export function selectRelevant(
  entries: readonly MemoryEntry[],
  query: MemoryQuery,
): readonly MemoryEntry[] {
  const filtered = entries.filter((e) => {
    if (query.type && e.type !== query.type) return false
    return query.scopes.includes(e.scope)
  })

  const limit = query.limit ?? 50

  if (!query.query) {
    return filtered.slice().sort((a, b) => b.modifiedAt - a.modifiedAt).slice(0, limit)
  }

  const tokens = tokenize(query.query)
  const scored = filtered
    .map((entry) => ({ entry, score: scoreEntry(entry, tokens) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.modifiedAt - a.entry.modifiedAt)
    .slice(0, limit)
  return scored.map((s) => s.entry)
}

function tokenize(s: string): readonly string[] {
  return s
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 1)
}

function scoreEntry(entry: MemoryEntry, tokens: readonly string[]): number {
  if (tokens.length === 0) return 0
  const haystack = [entry.name, entry.description, entry.body, ...(entry.tags ?? [])]
    .join(' ')
    .toLowerCase()
  const name = entry.name.toLowerCase()
  const desc = entry.description.toLowerCase()
  let score = 0
  for (const t of tokens) {
    if (haystack.includes(t)) score += 1
    if (name.includes(t)) score += 2
    if (desc.includes(t)) score += 1
  }
  return score
}
