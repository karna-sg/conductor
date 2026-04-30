import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { AgentProfile, ToolDescriptor } from '@conductor/agent-runtime'
import { loadAgentProfile } from './agent-profile.js'
import { loadManifest, resolveRelative } from './manifest.js'
import { PluginRegistry } from './registry.js'
import { discoverServerTools } from './tool-discovery.js'
import type { LoadedPlugin, McpServerConfig } from './types.js'

/**
 * Load a single plugin: parse manifest, load every agent profile, spawn each
 * declared MCP server transiently to capture its tool schemas.
 */
export async function loadPlugin(manifestPath: string): Promise<LoadedPlugin> {
  const { manifest, rootDir } = await loadManifest(manifestPath)

  const agents = new Map<string, AgentProfile>()
  for (const relPath of manifest.agents ?? []) {
    const full = resolveRelative(rootDir, relPath)
    const profile = await loadAgentProfile(full)
    agents.set(profile.id, profile)
  }

  const tools = new Map<string, ToolDescriptor>()
  for (const [serverName, serverConfig] of Object.entries(manifest.mcpServers ?? {})) {
    const resolved = resolveServerConfig(serverConfig, rootDir)
    let discovered: readonly ToolDescriptor[]
    try {
      discovered = await discoverServerTools(resolved)
    } catch (err) {
      throw new Error(
        `plugin "${manifest.name}": failed to discover tools for mcpServer "${serverName}": ${(err as Error).message}`,
      )
    }
    for (const t of discovered) {
      tools.set(t.name, t)
    }
  }

  return { manifest, rootDir, agents, tools }
}

/** Load multiple plugins concurrently and assemble a registry. */
export async function loadPlugins(manifestPaths: readonly string[]): Promise<PluginRegistry> {
  const plugins = await Promise.all(manifestPaths.map((p) => loadPlugin(p)))
  return new PluginRegistry(plugins)
}

/**
 * Walk a directory looking for `<dir>/<name>/manifest.yaml` files. Used by
 * the scheduler activity to auto-discover plugins under a configurable root.
 */
export async function discoverManifestPaths(pluginsDir: string): Promise<readonly string[]> {
  let entries
  try {
    entries = await readdir(pluginsDir, { withFileTypes: true })
  } catch {
    return []
  }
  const out: string[] = []
  for (const e of entries) {
    if (!e.isDirectory()) continue
    const candidate = join(pluginsDir, e.name, 'manifest.yaml')
    try {
      const s = await stat(candidate)
      if (s.isFile()) out.push(candidate)
    } catch {
      /* no manifest in this directory */
    }
  }
  return out
}

function resolveServerConfig(server: McpServerConfig, rootDir: string): McpServerConfig {
  const args = (server.args ?? []).map((a) => resolveRelative(rootDir, a))
  return {
    type: 'stdio',
    command: server.command,
    args,
    ...(server.env ? { env: server.env } : {}),
  }
}
