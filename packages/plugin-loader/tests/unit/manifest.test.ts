import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadManifest, resolveRelative } from '../../src/index.js'

describe('loadManifest', () => {
  let dir: string
  let path: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cnd-pl-mf-'))
    path = join(dir, 'manifest.yaml')
  })

  afterEach(async () => {
    const { rm } = await import('node:fs/promises')
    await rm(dir, { recursive: true, force: true })
  })

  it('parses a valid manifest', async () => {
    await writeFile(
      path,
      `name: test-plugin
version: 0.1.0
description: tester
mcpServers:
  fake:
    type: stdio
    command: echo
    args: ["hi"]
agents:
  - ./agents/x.md
`,
    )
    const { manifest, rootDir } = await loadManifest(path)
    expect(manifest.name).toBe('test-plugin')
    expect(manifest.version).toBe('0.1.0')
    expect(manifest.mcpServers?.['fake']?.command).toBe('echo')
    expect(rootDir).toBe(dir)
  })

  it('rejects manifest missing name', async () => {
    await writeFile(path, `version: 0.1.0\n`)
    await expect(loadManifest(path)).rejects.toThrow(/name.*version/)
  })

  it('rejects mcpServer with missing command', async () => {
    await writeFile(
      path,
      `name: x
version: 0.1.0
mcpServers:
  bad:
    type: stdio
`,
    )
    await expect(loadManifest(path)).rejects.toThrow(/mcpServers\.bad/)
  })
})

describe('resolveRelative', () => {
  it('resolves ./ paths against rootDir', () => {
    expect(resolveRelative('/p/root', './fixtures/x.json')).toBe('/p/root/fixtures/x.json')
  })

  it('resolves ../ paths against rootDir', () => {
    expect(resolveRelative('/p/root/sub', '../sibling/y.json')).toBe('/p/root/sibling/y.json')
  })

  it('passes absolute paths through', () => {
    expect(resolveRelative('/p/root', '/abs/path.json')).toBe('/abs/path.json')
  })

  it('passes bare command names through', () => {
    expect(resolveRelative('/p/root', 'node')).toBe('node')
    expect(resolveRelative('/p/root', 'conductor-mock-mcp')).toBe('conductor-mock-mcp')
  })
})
