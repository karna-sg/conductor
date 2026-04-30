import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, resolve } from 'node:path'
import { parse } from 'yaml'
import type { PluginManifest } from './types.js'

export async function loadManifest(
  manifestPath: string,
): Promise<{ manifest: PluginManifest; rootDir: string }> {
  const raw = await readFile(manifestPath, 'utf8')
  const parsed = parse(raw) as PluginManifest | null | undefined
  if (!parsed || typeof parsed.name !== 'string' || typeof parsed.version !== 'string') {
    throw new Error(`plugin manifest at ${manifestPath}: requires "name" and "version" strings`)
  }
  if (parsed.mcpServers) {
    for (const [k, v] of Object.entries(parsed.mcpServers)) {
      if (!v || v.type !== 'stdio' || typeof v.command !== 'string') {
        throw new Error(
          `plugin manifest at ${manifestPath}: mcpServers.${k} must be {type: stdio, command: string, ...}`,
        )
      }
    }
  }
  return { manifest: parsed, rootDir: dirname(manifestPath) }
}

/**
 * Resolve a path that may be relative to the plugin's rootDir.
 * Bare commands like `node` or `conductor-mock-mcp` are returned as-is.
 */
export function resolveRelative(rootDir: string, p: string): string {
  if (isAbsolute(p)) return p
  if (p.startsWith('./') || p.startsWith('../')) {
    return resolve(rootDir, p)
  }
  return p
}
