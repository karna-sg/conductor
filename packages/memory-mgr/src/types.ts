export type MemoryType = 'user' | 'feedback' | 'project' | 'reference'

export interface MemoryFrontmatter {
  name: string
  description: string
  type: MemoryType
  /** Scope override; defaults to the directory path under the memory root. */
  scope?: string
  tags?: readonly string[]
}

export interface MemoryEntry {
  /** Stable id derived from the path under the memory root. */
  id: string
  /** Path relative to the memory root. */
  path: string
  scope: string
  type: MemoryType
  name: string
  description: string
  body: string
  tags?: readonly string[]
  /** Last modification time (epoch ms). */
  modifiedAt: number
}

export interface MemoryQuery {
  /** Scopes to search, in cascade order (most specific first). */
  scopes: readonly string[]
  /** Optional keyword search. */
  query?: string
  /** Optional type filter. */
  type?: MemoryType
  /** Cap on results (default 50). */
  limit?: number
}

export interface MemoryWriteInput {
  scope: string
  type: MemoryType
  name: string
  description: string
  body: string
  tags?: readonly string[]
  /** Optional explicit relative path; default derived from scope+slug(name). */
  path?: string
}
