import type { AgentProfile, ToolDescriptor } from '@conductor/agent-runtime'

export interface McpServerConfig {
  type: 'stdio'
  command: string
  args?: readonly string[]
  env?: Record<string, string>
}

export interface PluginManifest {
  name: string
  version: string
  description?: string
  /** MCP servers provided by this plugin, keyed by short name. */
  mcpServers?: Record<string, McpServerConfig>
  /** Relative paths to agent-profile markdown files. */
  agents?: readonly string[]
  /** Relative paths to workflow YAMLs (informational; not loaded by this package). */
  workflows?: readonly string[]
  /** Static permission defaults the plugin recommends. Phase-2: informational. */
  permissionDefaults?: { allow?: readonly string[]; deny?: readonly string[] }
  /** Anything else a plugin author wants. */
  [key: string]: unknown
}

export interface LoadedPlugin {
  manifest: PluginManifest
  /** Absolute path to the directory containing manifest.yaml. */
  rootDir: string
  /** Agent profiles keyed by their `name` frontmatter field. */
  agents: Map<string, AgentProfile>
  /** Tool descriptors keyed by full conductor tool name. */
  tools: Map<string, ToolDescriptor>
}
