/**
 * Public types for @conductor/agent-runtime.
 *
 * The stable contract between the scheduler and the agent runtime.
 * Internal types (from the vendored Claude Code sources) are NOT
 * re-exported from here — this module is the narrow waist.
 */

export type ModelChoice = 'opus' | 'sonnet' | 'haiku'

export type EffortLevel = 'low' | 'medium' | 'high' | 'max'

/** A single tool the stage is permitted to invoke. */
export interface ToolDescriptor {
  /** Fully-qualified tool name, e.g. "datadog.query" or "kubectl.rollout.restart". */
  name: string
  /** Description surfaced to the model. */
  description: string
  /** JSON Schema for the tool input. */
  inputSchema: Record<string, unknown>
  /** True if the tool is side-effect-free (affects concurrency + permission defaults). */
  readOnly?: boolean
  /** Transport used to invoke the tool. */
  transport: ToolTransport
}

export type ToolTransport =
  | { kind: 'mcp-stdio'; command: string; args?: readonly string[]; env?: Record<string, string> }
  | { kind: 'mcp-http'; url: string; headers?: Record<string, string> }
  | { kind: 'mcp-ws'; url: string }
  | { kind: 'mcp-sse'; url: string }
  | { kind: 'native'; moduleId: string }

/** Handle the runtime uses to read/write scoped memory (see plan §8). */
export interface MemoryHandle {
  read(scopes: readonly string[]): Promise<readonly MemoryEntry[]>
  write(entry: MemoryEntry): Promise<void>
}

export interface MemoryEntry {
  /** Scope identifier, e.g. "team:sre", "service:payments", "workflow:incident-triage". */
  scope: string
  type: 'user' | 'feedback' | 'project' | 'reference'
  name: string
  description: string
  body: string
}

/** Reusable agent persona (see plan §3 noun 5). */
export interface AgentProfile {
  id: string
  systemPrompt: string
  defaultModel?: ModelChoice
  defaultEffort?: EffortLevel
  /** Tools the profile is always willing to use (final set is intersected with stage + policy). */
  defaultToolAllow?: readonly string[]
}

/** All 27 hook events, mirroring `src/entrypoints/sdk/coreTypes.ts:25–53` in the CC source. */
export type HookEvent =
  | 'PreToolUse'
  | 'PostToolUse'
  | 'PostToolUseFailure'
  | 'Notification'
  | 'UserPromptSubmit'
  | 'SessionStart'
  | 'SessionEnd'
  | 'Stop'
  | 'StopFailure'
  | 'SubagentStart'
  | 'SubagentStop'
  | 'PreCompact'
  | 'PostCompact'
  | 'PermissionRequest'
  | 'PermissionDenied'
  | 'Setup'
  | 'TeammateIdle'
  | 'TaskCreated'
  | 'TaskCompleted'
  | 'Elicitation'
  | 'ElicitationResult'
  | 'ConfigChange'
  | 'WorktreeCreate'
  | 'WorktreeRemove'
  | 'InstructionsLoaded'
  | 'CwdChanged'
  | 'FileChanged'

export interface HookInvocation {
  event: HookEvent
  payload: Record<string, unknown>
}

export interface HookDecision {
  /** If 'block', abort the triggering action. */
  decision?: 'allow' | 'block'
  /** Reason surfaced to the agent / operator. */
  reason?: string
  /** For PreToolUse: modified input to use instead. */
  updatedInput?: Record<string, unknown>
  /** For PostToolUse: modified output the agent will see. */
  updatedOutput?: unknown
}

export type HookHandler = (invocation: HookInvocation) => HookDecision | Promise<HookDecision>

/** Options passed to `runStage`. */
export interface StageOptions {
  /** Identifiers for trace correlation. */
  runId: string
  stageId: string

  /** The persona driving this stage. */
  profile: AgentProfile

  /** Tools available (profile × stage × policy intersection already applied). */
  tools: readonly ToolDescriptor[]

  /** Memory access scoped to this stage's declared read/write scopes. */
  memory: MemoryHandle

  /** Working directory for file tools — usually a worktree path. */
  cwd: string

  /** Override model + effort for this stage. */
  model?: ModelChoice
  effort?: EffortLevel

  /** Hook handlers active for the duration of this stage. */
  hooks?: Partial<Record<HookEvent, readonly HookHandler[]>>

  /** Scheduler-supplied workflow inputs, made visible in the system prompt. */
  workflowInputs?: Record<string, unknown>

  /** Outputs from upstream stages the agent may reference. */
  upstreamOutputs?: Record<string, unknown>

  /** Cancellation signal. */
  abortSignal?: AbortSignal

  /**
   * Dry-run: all mutating tool calls replaced with logging stubs
   * (`conductor dry-run --live`). Read-only tools still execute.
   */
  dryRun?: boolean
}

/** Events yielded during stage execution. Each mirrors one SDKMessage upstream. */
export type StageEvent =
  | { kind: 'assistant_text'; text: string }
  | { kind: 'assistant_thinking'; text: string }
  | { kind: 'tool_use'; toolName: string; input: unknown; toolUseId: string }
  | { kind: 'tool_result'; toolUseId: string; output: unknown; isError: boolean }
  | { kind: 'hook_invoked'; event: HookEvent; decision: HookDecision }
  | { kind: 'permission_request'; toolName: string; input: unknown }
  | { kind: 'memory_write'; entry: MemoryEntry }
  | { kind: 'stage_error'; error: { name: string; message: string; stack?: string } }

/** Terminal result of a stage. */
export interface StageResult {
  status: 'succeeded' | 'failed' | 'cancelled' | 'timed_out'
  /** Final free-form assistant output. */
  text?: string
  /** Structured outputs matching the stage's declared output schema. */
  outputs?: Record<string, unknown>
  /** Token usage + cost for billing / attribution. */
  usage?: {
    inputTokens: number
    outputTokens: number
    cachedTokens?: number
    costUsd?: number
  }
}
