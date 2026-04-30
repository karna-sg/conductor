import { readFile } from 'node:fs/promises'
import type { AgentProfile, EffortLevel, ModelChoice } from '@conductor/agent-runtime'
import { parse as parseYaml } from 'yaml'

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/

interface RawFrontmatter {
  name?: string
  description?: string
  model?: ModelChoice
  effort?: EffortLevel
  'allowed-tools'?: readonly string[]
}

const VALID_MODELS: ReadonlySet<ModelChoice> = new Set(['opus', 'sonnet', 'haiku'])
const VALID_EFFORTS: ReadonlySet<EffortLevel> = new Set(['low', 'medium', 'high', 'max'])

export async function loadAgentProfile(path: string): Promise<AgentProfile> {
  const raw = await readFile(path, 'utf8')
  const m = FRONTMATTER_RE.exec(raw)
  if (!m || m[1] === undefined) {
    throw new Error(`agent profile at ${path}: missing YAML frontmatter`)
  }
  const fm = (parseYaml(m[1]) ?? {}) as RawFrontmatter
  if (typeof fm.name !== 'string' || fm.name.length === 0) {
    throw new Error(`agent profile at ${path}: frontmatter "name" required`)
  }

  const body = (m[2] ?? '').trim()
  const profile: AgentProfile = {
    id: fm.name,
    systemPrompt: body,
  }
  if (fm.model && VALID_MODELS.has(fm.model)) profile.defaultModel = fm.model
  if (fm.effort && VALID_EFFORTS.has(fm.effort)) profile.defaultEffort = fm.effort
  if (Array.isArray(fm['allowed-tools']) && fm['allowed-tools'].length > 0) {
    profile.defaultToolAllow = fm['allowed-tools']
  }
  return profile
}
