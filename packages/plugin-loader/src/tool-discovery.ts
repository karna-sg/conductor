import { McpStdioClient } from '@conductor/agent-runtime'
import type { ToolDescriptor, ToolTransport } from '@conductor/agent-runtime'
import type { McpServerConfig } from './types.js'

/**
 * Connect to an MCP stdio server transiently, list its tools, capture each
 * tool's schema, and disconnect. Each tool is emitted with the originating
 * transport so the agent runtime can re-spawn the server when it actually
 * needs to call the tool.
 */
export async function discoverServerTools(
  serverConfig: McpServerConfig,
): Promise<readonly ToolDescriptor[]> {
  const args = [...(serverConfig.args ?? [])]
  const env = serverConfig.env ?? {}
  const transport: ToolTransport = {
    kind: 'mcp-stdio',
    command: serverConfig.command,
    args,
    ...(Object.keys(env).length > 0 ? { env } : {}),
  }

  const client = new McpStdioClient(serverConfig.command, args, env)
  try {
    await client.connect()
    const tools = await client.listTools()
    return tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      transport,
    }))
  } finally {
    await client.disconnect()
  }
}
