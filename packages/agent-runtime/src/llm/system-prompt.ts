import type { AgentProfile, MemoryEntry } from '../types.js'

export interface BuildSystemPromptArgs {
  profile: AgentProfile
  workflowInputs?: Record<string, unknown>
  upstreamOutputs?: Record<string, unknown>
  memory: readonly MemoryEntry[]
}

/**
 * Compose the system prompt sent to the LLM for a stage. Sections in order:
 *   1. The agent profile's role / behaviour markdown.
 *   2. Workflow inputs (JSON).
 *   3. Upstream stage outputs (JSON).
 *   4. Relevant memory entries (rendered as markdown).
 *
 * Empty sections are omitted. Sections are separated by a horizontal rule so
 * the model can clearly attribute information to its source.
 */
export function buildSystemPrompt(args: BuildSystemPromptArgs): string {
  const sections: string[] = []

  if (args.profile.systemPrompt.trim()) {
    sections.push(args.profile.systemPrompt.trim())
  }

  if (args.workflowInputs && Object.keys(args.workflowInputs).length > 0) {
    sections.push(`## Workflow inputs\n\n${formatJson(args.workflowInputs)}`)
  }

  if (args.upstreamOutputs && Object.keys(args.upstreamOutputs).length > 0) {
    sections.push(`## Upstream stage outputs\n\n${formatJson(args.upstreamOutputs)}`)
  }

  if (args.memory.length > 0) {
    const rendered = args.memory
      .map((m) => `### ${m.name} (type: ${m.type}, scope: ${m.scope})\n${m.description}\n\n${m.body.trim()}`)
      .join('\n\n')
    sections.push(`## Relevant memory\n\n${rendered}`)
  }

  return sections.join('\n\n---\n\n')
}

/**
 * Build the user message kicked off the stage. Conveys the concrete task
 * params (workflow inputs + upstream outputs) so the model has them in the
 * conversation rather than only in system context.
 */
export function buildInitialUserMessage(args: {
  workflowInputs?: Record<string, unknown>
  upstreamOutputs?: Record<string, unknown>
}): string {
  const parts: string[] = []
  if (args.workflowInputs && Object.keys(args.workflowInputs).length > 0) {
    parts.push(`Workflow inputs:\n${formatJson(args.workflowInputs)}`)
  }
  if (args.upstreamOutputs && Object.keys(args.upstreamOutputs).length > 0) {
    parts.push(`Upstream stage outputs:\n${formatJson(args.upstreamOutputs)}`)
  }
  if (parts.length === 0) return 'Begin.'
  return parts.join('\n\n') + '\n\nExecute this stage now and produce the structured output described in your role.'
}

function formatJson(obj: unknown): string {
  return '```json\n' + JSON.stringify(obj, null, 2) + '\n```'
}
