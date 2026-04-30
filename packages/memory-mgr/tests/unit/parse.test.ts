import { describe, expect, it } from 'vitest'
import { parseMarkdownMemory, serializeMarkdownMemory } from '../../src/index.js'

describe('parseMarkdownMemory', () => {
  it('parses valid frontmatter + body', () => {
    const raw = `---
name: test memory
description: a description
type: project
---

Body text here.
`
    const parsed = parseMarkdownMemory(raw, '/tmp/x.md')
    expect(parsed.frontmatter.name).toBe('test memory')
    expect(parsed.frontmatter.type).toBe('project')
    expect(parsed.body.trim()).toBe('Body text here.')
  })

  it('captures scope and tags when present', () => {
    const raw = `---
name: x
description: y
type: reference
scope: team:sre
tags: [incident, payments]
---

body
`
    const parsed = parseMarkdownMemory(raw, '/x')
    expect(parsed.frontmatter.scope).toBe('team:sre')
    expect(parsed.frontmatter.tags).toEqual(['incident', 'payments'])
  })

  it('rejects missing frontmatter', () => {
    expect(() => parseMarkdownMemory('no frontmatter', '/x')).toThrow(/frontmatter/)
  })

  it('rejects invalid type', () => {
    const raw = `---
name: x
description: y
type: bogus
---

b
`
    expect(() => parseMarkdownMemory(raw, '/x')).toThrow(/invalid "type"/)
  })

  it('rejects missing required fields', () => {
    const raw = `---
type: project
---

body
`
    expect(() => parseMarkdownMemory(raw, '/x')).toThrow()
  })

  it('round-trips via serializer', () => {
    const fm = {
      name: 'x',
      description: 'y',
      type: 'reference' as const,
      scope: 'team:sre',
      tags: ['a', 'b'],
    }
    const raw = serializeMarkdownMemory(fm, 'body content')
    const parsed = parseMarkdownMemory(raw, '/x')
    expect(parsed.frontmatter.name).toBe('x')
    expect(parsed.frontmatter.scope).toBe('team:sre')
    expect(parsed.frontmatter.tags).toEqual(['a', 'b'])
    expect(parsed.body.trim()).toBe('body content')
  })
})
