export { MissingApiKeyError, UnimplementedError, runStage } from './runStage.js'

export { OpenAiSession } from './llm/openai-session.js'
export type {
  OpenAiSessionOpts,
  RoundResult,
  ToolCall as OpenAiToolCall,
} from './llm/openai-session.js'

export { ToolBridge, toOpenAiName } from './llm/tool-bridge.js'
export type { OpenAiFunctionTool } from './llm/tool-bridge.js'

export { buildInitialUserMessage, buildSystemPrompt } from './llm/system-prompt.js'
export type { BuildSystemPromptArgs } from './llm/system-prompt.js'

export { McpClientPool, McpStdioClient } from './mcp/stdio-client.js'

export type {
  AgentProfile,
  EffortLevel,
  HookDecision,
  HookEvent,
  HookHandler,
  HookInvocation,
  MemoryEntry,
  MemoryHandle,
  ModelChoice,
  StageEvent,
  StageOptions,
  StageResult,
  ToolDescriptor,
  ToolTransport,
} from './types.js'
