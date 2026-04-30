/**
 * Zod schemas for Conductor workflow manifests (apiVersion: conductor/v1).
 *
 * Mirrors the shape documented in plan §9. Each sub-schema is exported so
 * consumers (CLI validators, registry publish, dry-run engine) can reuse the
 * partial types without re-parsing the whole manifest.
 */

import { z } from 'zod'

// ---- primitives ----

const SemverString = z
  .string()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/, 'must be semver')

const DurationString = z
  .string()
  .regex(/^\d+(?:\.\d+)?(?:ms|s|m|h|d)$/, 'must be a duration like "30s", "5m", "2h"')

const IdentifierString = z
  .string()
  .regex(
    /^[a-z][a-z0-9_-]*$/,
    'must be lowercase identifier (letters, digits, underscore, hyphen)',
  )

const ScopeRef = z
  .string()
  .regex(
    /^(?:user|team|service|workflow|org|run)(?::[A-Za-z0-9_.{}\-/]+)?$/,
    'must be a scope ref like "team:sre" or "service:{{inputs.service}}"',
  )

const CronExpression = z
  .string()
  .regex(/^(\S+\s+){4}\S+$/, 'must be a 5-field cron expression')

// ---- enums ----

export const ModelChoiceSchema = z.enum(['opus', 'sonnet', 'haiku'])
export const EffortLevelSchema = z.enum(['low', 'medium', 'high', 'max'])
export const IsolationSchema = z.enum(['worktree', 'none'])
export const OutputTypeSchema = z.enum(['string', 'number', 'boolean', 'object', 'list'])

// ---- input spec ----

export const InputSpecSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('string'),
    required: z.boolean().optional(),
    default: z.string().optional(),
    description: z.string().optional(),
  }),
  z.object({
    type: z.literal('number'),
    required: z.boolean().optional(),
    default: z.number().optional(),
    description: z.string().optional(),
  }),
  z.object({
    type: z.literal('boolean'),
    required: z.boolean().optional(),
    default: z.boolean().optional(),
    description: z.string().optional(),
  }),
  z.object({
    type: z.literal('enum'),
    values: z.array(z.string()).min(1),
    required: z.boolean().optional(),
    default: z.string().optional(),
    description: z.string().optional(),
  }),
  z.object({
    type: z.literal('object'),
    required: z.boolean().optional(),
    description: z.string().optional(),
  }),
  z.object({
    type: z.literal('list'),
    required: z.boolean().optional(),
    description: z.string().optional(),
  }),
])

// ---- trigger ----

const TriggerEventSchema = z.object({
  type: z.literal('event'),
  source: z.string().min(1),
  filter: z.string().optional(),
})

const TriggerCronSchema = z.object({
  type: z.literal('cron'),
  schedule: CronExpression,
  timezone: z.string().optional(),
})

const TriggerManualSchema = z.object({
  type: z.literal('manual'),
})

const TriggerChainSchema = z.object({
  type: z.literal('chain'),
  from: z.string().min(1),
  on: z.enum(['succeeded', 'failed', 'any']).optional().default('succeeded'),
})

export const TriggerSchema = z.discriminatedUnion('type', [
  TriggerEventSchema,
  TriggerCronSchema,
  TriggerManualSchema,
  TriggerChainSchema,
])

// ---- plugin use ----

export const PluginUseSchema = z.object({
  /** e.g. "conductor-plugin-sre@^1" */
  plugin: z.string().min(1),
  allow: z.array(z.string()).optional(),
  deny: z.array(z.string()).optional(),
})

// ---- memory ----

export const MemorySpecSchema = z.object({
  read: z.array(ScopeRef).optional().default([]),
  write: z.array(ScopeRef).optional().default([]),
})

// ---- policy envelope ----

export const PolicyEnvelopeSchema = z.object({
  allow: z.array(z.string()).optional().default([]),
  deny: z.array(z.string()).optional().default([]),
})

export const PolicySchema = z.object({
  envelope: PolicyEnvelopeSchema,
})

// ---- gate ----

const GatePlanModeSchema = z.object({
  type: z.literal('plan_mode'),
  approvers: z.string().min(1),
  deadline: DurationString.optional(),
  auto_approve_if: z.string().optional(),
})

const GateApprovalSchema = z.object({
  type: z.literal('approval'),
  approvers: z.string().min(1),
  deadline: DurationString.optional(),
})

const GatePolicyCheckSchema = z.object({
  type: z.literal('policy_check'),
  rule: z.string().min(1),
})

const GateDryRunSchema = z.object({
  type: z.literal('dry_run'),
})

const GateQuorumSchema = z.object({
  type: z.literal('quorum'),
  approvers: z.array(z.string()).min(1),
  required: z.number().int().positive(),
  deadline: DurationString.optional(),
})

export const GateSchema = z.discriminatedUnion('type', [
  GatePlanModeSchema,
  GateApprovalSchema,
  GatePolicyCheckSchema,
  GateDryRunSchema,
  GateQuorumSchema,
])

// ---- SLA ----

export const SlaSchema = z.object({
  max_duration: DurationString,
  on_breach: z.enum(['escalate_human', 'fail', 'continue_warn']),
})

// ---- stage hooks ----

const StageHookHttpSchema = z.object({
  type: z.literal('http'),
  url: z.string().url(),
  headers: z.record(z.string()).optional(),
  timeout: DurationString.optional(),
})

const StageHookCommandSchema = z.object({
  type: z.literal('command'),
  command: z.string().min(1),
  timeout: DurationString.optional(),
})

const StageHookAgentSchema = z.object({
  type: z.literal('agent'),
  agent: z.string().min(1),
  prompt: z.string().optional(),
})

export const StageHookSchema = z.discriminatedUnion('type', [
  StageHookHttpSchema,
  StageHookCommandSchema,
  StageHookAgentSchema,
])

// ---- retry policy ----

export const RetryPolicySchema = z.object({
  max: z.number().int().positive().optional().default(1),
  backoff: z.enum(['constant', 'linear', 'exponential']).optional().default('exponential'),
  initial_delay: DurationString.optional(),
})

// ---- stage ----

export const StageSchema = z.object({
  id: IdentifierString,
  agent: z.string().min(1),
  depends_on: z.array(IdentifierString).optional().default([]),
  model: ModelChoiceSchema.optional(),
  effort: EffortLevelSchema.optional(),
  readonly: z.boolean().optional().default(false),
  timeout: DurationString.optional(),
  tools: z.array(z.string()).optional().default([]),
  outputs: z.record(OutputTypeSchema).optional(),
  parallel: z.boolean().optional().default(false),
  isolation: IsolationSchema.optional(),
  gate: GateSchema.optional(),
  sla: SlaSchema.optional(),
  hooks: z
    .object({
      on_complete: z.array(StageHookSchema).optional(),
      on_failure: z.array(StageHookSchema).optional(),
    })
    .optional(),
  retry: RetryPolicySchema.optional(),
})

// ---- metadata ----

export const MetadataSchema = z.object({
  name: IdentifierString,
  version: SemverString,
  owners: z.array(z.string()).optional().default([]),
  description: z.string().optional(),
  labels: z.record(z.string()).optional(),
})

// ---- workflow (root) ----

export const WorkflowManifestSchema = z.object({
  apiVersion: z.literal('conductor/v1'),
  kind: z.literal('Workflow'),
  metadata: MetadataSchema,
  triggers: z.array(TriggerSchema).min(1),
  inputs: z.record(InputSpecSchema).optional().default({}),
  uses: z.array(PluginUseSchema).optional().default([]),
  memory: MemorySpecSchema.optional(),
  policy: PolicySchema.optional(),
  stages: z.array(StageSchema).min(1),
  on_failure: z.array(StageHookSchema).optional().default([]),
})

// ---- inferred types ----

export type ModelChoice = z.infer<typeof ModelChoiceSchema>
export type EffortLevel = z.infer<typeof EffortLevelSchema>
export type Isolation = z.infer<typeof IsolationSchema>
export type InputSpec = z.infer<typeof InputSpecSchema>
export type Trigger = z.infer<typeof TriggerSchema>
export type PluginUse = z.infer<typeof PluginUseSchema>
export type MemorySpec = z.infer<typeof MemorySpecSchema>
export type PolicyEnvelope = z.infer<typeof PolicyEnvelopeSchema>
export type Policy = z.infer<typeof PolicySchema>
export type Gate = z.infer<typeof GateSchema>
export type Sla = z.infer<typeof SlaSchema>
export type StageHook = z.infer<typeof StageHookSchema>
export type RetryPolicy = z.infer<typeof RetryPolicySchema>
export type Stage = z.infer<typeof StageSchema>
export type Metadata = z.infer<typeof MetadataSchema>
export type WorkflowManifest = z.infer<typeof WorkflowManifestSchema>
