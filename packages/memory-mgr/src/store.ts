import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { parseMarkdownMemory, serializeMarkdownMemory, type ParsedMemory } from './parse.js'
import type { MemoryEntry, MemoryWriteInput } from './types.js'

export interface MemoryStore {
  list(): Promise<readonly MemoryEntry[]>
  read(path: string): Promise<MemoryEntry | null>
  write(input: MemoryWriteInput): Promise<MemoryEntry>
}

/**
 * Filesystem-backed memory store. One markdown file per memory entry.
 * Scope is encoded as the directory path: `team:sre` → `team/sre/`.
 */
export class FilesystemMemoryStore implements MemoryStore {
  constructor(private readonly root: string) {}

  async list(): Promise<readonly MemoryEntry[]> {
    return walk(this.root, this.root)
  }

  async read(relPath: string): Promise<MemoryEntry | null> {
    const full = join(this.root, relPath)
    try {
      const raw = await readFile(full, 'utf8')
      const parsed = parseMarkdownMemory(raw, full)
      const stats = await stat(full)
      return entryOf(this.root, full, parsed, stats.mtimeMs)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw err
    }
  }

  async write(input: MemoryWriteInput): Promise<MemoryEntry> {
    const path = input.path ?? defaultRelPath(input.scope, input.name)
    const full = join(this.root, path)
    const fm = {
      name: input.name,
      description: input.description,
      type: input.type,
      scope: input.scope,
      ...(input.tags ? { tags: input.tags } : {}),
    }
    const raw = serializeMarkdownMemory(fm, input.body)
    await mkdir(dirname(full), { recursive: true })
    await writeFile(full, raw, 'utf8')
    const stats = await stat(full)
    return entryOf(this.root, full, parseMarkdownMemory(raw, full), stats.mtimeMs)
  }
}

function defaultRelPath(scope: string, name: string): string {
  return join(scopeToDir(scope), `${slugify(name)}.md`)
}

function scopeToDir(scope: string): string {
  return scope.split(':').join(sep)
}

function dirToScope(dir: string): string {
  if (dir === '.' || dir === '') return ''
  return dir.split(sep).join(':')
}

function slugify(s: string): string {
  const slug = s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-+|-+$)/g, '')
    .slice(0, 80)
  return slug || 'memory'
}

function entryOf(
  root: string,
  full: string,
  parsed: ParsedMemory,
  mtimeMs: number,
): MemoryEntry {
  const rel = relative(root, full)
  const inferred = dirToScope(dirname(rel))
  const scope = parsed.frontmatter.scope ?? inferred
  return {
    id: rel,
    path: rel,
    scope,
    type: parsed.frontmatter.type,
    name: parsed.frontmatter.name,
    description: parsed.frontmatter.description,
    body: parsed.body,
    ...(parsed.frontmatter.tags ? { tags: parsed.frontmatter.tags } : {}),
    modifiedAt: mtimeMs,
  }
}

async function walk(root: string, dir: string): Promise<readonly MemoryEntry[]> {
  const out: MemoryEntry[] = []
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
  for (const e of entries) {
    const full = join(dir, e.name)
    if (e.isDirectory()) {
      out.push(...(await walk(root, full)))
    } else if (e.isFile() && e.name.endsWith('.md') && e.name !== 'README.md') {
      try {
        const raw = await readFile(full, 'utf8')
        const parsed = parseMarkdownMemory(raw, full)
        const stats = await stat(full)
        out.push(entryOf(root, full, parsed, stats.mtimeMs))
      } catch {
        // Skip malformed memories — surfaced by `conductor validate-memory` (Phase 3) instead.
      }
    }
  }
  return out
}
