import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadAgentProfile } from '../../src/index.js'

describe('loadAgentProfile', () => {
  let dir: string
  let path: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cnd-ap-'))
    path = join(dir, 'agent.md')
  })

  afterEach(async () => {
    const { rm } = await import('node:fs/promises')
    await rm(dir, { recursive: true, force: true })
  })

  it('parses frontmatter and uses body as system prompt', async () => {
    await writeFile(
      path,
      `---
name: sre.triager
description: gathers signals
model: sonnet
effort: medium
allowed-tools:
  - datadog.query
  - sentry.search
---

# Role

You are an SRE triager. Do triage things.
`,
    )
    const profile = await loadAgentProfile(path)
    expect(profile.id).toBe('sre.triager')
    expect(profile.systemPrompt).toContain('# Role')
    expect(profile.systemPrompt).toContain('You are an SRE triager')
    expect(profile.defaultModel).toBe('sonnet')
    expect(profile.defaultEffort).toBe('medium')
    expect(profile.defaultToolAllow).toEqual(['datadog.query', 'sentry.search'])
  })

  it('rejects missing frontmatter', async () => {
    await writeFile(path, `Just a body, no frontmatter.\n`)
    await expect(loadAgentProfile(path)).rejects.toThrow(/frontmatter/)
  })

  it('rejects missing name', async () => {
    await writeFile(path, `---\nmodel: sonnet\n---\n\nbody\n`)
    await expect(loadAgentProfile(path)).rejects.toThrow(/name.*required/)
  })

  it('ignores invalid model / effort values silently', async () => {
    await writeFile(
      path,
      `---
name: x
model: bogus
effort: ridiculous
---

body
`,
    )
    const profile = await loadAgentProfile(path)
    expect(profile.defaultModel).toBeUndefined()
    expect(profile.defaultEffort).toBeUndefined()
  })
})
