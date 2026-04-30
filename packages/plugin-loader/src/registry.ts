import type { AgentProfile, ToolDescriptor } from '@conductor/agent-runtime'
import type { LoadedPlugin } from './types.js'

/**
 * Read-only registry assembled from one-or-more loaded plugins. The first
 * plugin to register a given agent or tool name wins; subsequent plugins
 * are silently shadowed (in load order).
 */
export class PluginRegistry {
  constructor(public readonly plugins: readonly LoadedPlugin[]) {}

  getAgentProfile(id: string): AgentProfile | undefined {
    for (const p of this.plugins) {
      const a = p.agents.get(id)
      if (a) return a
    }
    return undefined
  }

  /**
   * Expand a list of tool name patterns to the matching `ToolDescriptor`s
   * across every loaded plugin. Patterns may be exact (`datadog.query`) or
   * shell-style globs (`kubectl.readonly.*`). Order is preserved per pattern;
   * duplicates are deduped by tool name.
   */
  resolveTools(patterns: readonly string[]): readonly ToolDescriptor[] {
    const out: ToolDescriptor[] = []
    const seen = new Set<string>()
    for (const pattern of patterns) {
      const re = patternToRegex(pattern)
      for (const p of this.plugins) {
        for (const [name, tool] of p.tools) {
          if (!seen.has(name) && re.test(name)) {
            out.push(tool)
            seen.add(name)
          }
        }
      }
    }
    return out
  }

  /** All loaded tools across all plugins. Useful for diagnostics. */
  listAllTools(): readonly ToolDescriptor[] {
    const out: ToolDescriptor[] = []
    const seen = new Set<string>()
    for (const p of this.plugins) {
      for (const [name, tool] of p.tools) {
        if (!seen.has(name)) {
          out.push(tool)
          seen.add(name)
        }
      }
    }
    return out
  }
}

function patternToRegex(pattern: string): RegExp {
  // Escape regex specials except `*`, which we substitute for `.*`.
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${escaped}$`)
}
