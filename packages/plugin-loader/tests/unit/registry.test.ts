import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  PluginRegistry,
  discoverManifestPaths,
  loadPlugin,
  loadPlugins,
} from '../../src/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const conductorRoot = resolve(here, '../../../..')
const sreManifest = resolve(conductorRoot, 'plugins/sre/manifest.yaml')

describe('PluginRegistry — wired against plugins/sre', () => {
  it('discovers the sre plugin manifest from plugins/', async () => {
    const paths = await discoverManifestPaths(resolve(conductorRoot, 'plugins'))
    expect(paths).toContain(sreManifest)
  })

  it('loads sre and exposes every agent profile', async () => {
    const plugin = await loadPlugin(sreManifest)
    expect(plugin.manifest.name).toBe('conductor-plugin-sre')
    const agentNames = [...plugin.agents.keys()].sort()
    expect(agentNames).toContain('sre.triager')
    expect(agentNames).toContain('sre.debugger')
    expect(agentNames).toContain('sre.mitigator')
    expect(agentNames).toContain('sre.postmortem')
    expect(agentNames).toContain('comms.writer')
  })

  it('discovers tools across every mock MCP server', async () => {
    const plugin = await loadPlugin(sreManifest)
    const names = [...plugin.tools.keys()].sort()
    // From plugins/sre/fixtures/*.json
    expect(names).toContain('datadog.query')
    expect(names).toContain('sentry.search')
    expect(names).toContain('kubectl.readonly.get_pods')
    expect(names).toContain('kubectl.rollout.restart')
    expect(names).toContain('deploy_history.search')
    expect(names).toContain('slack.send')
    expect(names).toContain('statuspage.update')
    expect(names).toContain('jira.comment')
    expect(names).toContain('confluence.create_page')
  })

  it('builds a registry that resolves an exact tool name', async () => {
    const reg = await loadPlugins([sreManifest])
    const resolved = reg.resolveTools(['datadog.query'])
    expect(resolved).toHaveLength(1)
    expect(resolved[0]?.name).toBe('datadog.query')
  })

  it('expands a glob pattern (kubectl.readonly.*)', async () => {
    const reg = await loadPlugins([sreManifest])
    const resolved = reg.resolveTools(['kubectl.readonly.*'])
    expect(resolved.length).toBeGreaterThan(0)
    for (const t of resolved) expect(t.name).toMatch(/^kubectl\.readonly\./)
  })

  it('dedupes overlapping pattern matches', async () => {
    const reg = await loadPlugins([sreManifest])
    const resolved = reg.resolveTools(['kubectl.*', 'kubectl.readonly.*'])
    const names = resolved.map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('returns undefined for unknown agents', async () => {
    const reg = await loadPlugins([sreManifest])
    expect(reg.getAgentProfile('does.not.exist')).toBeUndefined()
  })

  it('listAllTools includes every discovered tool', async () => {
    const reg = await loadPlugins([sreManifest])
    expect(reg.listAllTools().length).toBeGreaterThanOrEqual(5)
  })

  it('empty registry resolves to empty list', () => {
    const reg = new PluginRegistry([])
    expect(reg.resolveTools(['anything.*'])).toEqual([])
    expect(reg.getAgentProfile('foo')).toBeUndefined()
  })
})
