import { parse as parseYaml } from 'yaml'
import type { MemoryFrontmatter, MemoryType } from './types.js'

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/

export interface ParsedMemory {
  frontmatter: MemoryFrontmatter
  body: string
}

export function parseMarkdownMemory(raw: string, sourcePath: string): ParsedMemory {
  const m = FRONTMATTER_RE.exec(raw)
  if (!m || m[1] === undefined) {
    throw new Error(`memory at ${sourcePath} is missing YAML frontmatter`)
  }
  const fmRaw = parseYaml(m[1]) as Partial<MemoryFrontmatter> | null
  if (!fmRaw || typeof fmRaw.name !== 'string' || typeof fmRaw.description !== 'string') {
    throw new Error(
      `memory at ${sourcePath}: frontmatter must include "name" and "description" strings`,
    )
  }
  if (!isMemoryType(fmRaw.type)) {
    throw new Error(`memory at ${sourcePath}: invalid "type": ${String(fmRaw.type)}`)
  }
  const fm: MemoryFrontmatter = {
    name: fmRaw.name,
    description: fmRaw.description,
    type: fmRaw.type,
    ...(fmRaw.scope ? { scope: fmRaw.scope } : {}),
    ...(fmRaw.tags ? { tags: fmRaw.tags } : {}),
  }
  return { frontmatter: fm, body: m[2] ?? '' }
}

export function serializeMarkdownMemory(fm: MemoryFrontmatter, body: string): string {
  const lines: string[] = [
    '---',
    `name: ${quote(fm.name)}`,
    `description: ${quote(fm.description)}`,
    `type: ${fm.type}`,
  ]
  if (fm.scope) lines.push(`scope: ${quote(fm.scope)}`)
  if (fm.tags && fm.tags.length > 0) {
    lines.push(`tags: [${fm.tags.map(quote).join(', ')}]`)
  }
  lines.push('---', '', body.replace(/\s+$/, ''), '')
  return lines.join('\n')
}

function isMemoryType(s: unknown): s is MemoryType {
  return s === 'user' || s === 'feedback' || s === 'project' || s === 'reference'
}

function quote(s: string): string {
  // Use bare YAML where safe; otherwise JSON-style double-quoting.
  return /^[A-Za-z0-9_./:\- ]+$/.test(s) && !/^[-?:]/.test(s) ? s : JSON.stringify(s)
}
