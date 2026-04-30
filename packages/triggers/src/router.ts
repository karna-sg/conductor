import type { MatchedTrigger, NormalizedEvent, TriggerRule } from './types.js'

/**
 * Return every trigger rule that matches the event.
 *
 * Matching:
 *   1. `source` equals `event.source`, AND
 *   2. `filter` absent OR JS expression evaluates truthy with
 *      `event` and `payload` in scope.
 */
export function matchWorkflowsForEvent(
  event: NormalizedEvent,
  triggers: readonly TriggerRule[],
): readonly MatchedTrigger[] {
  const out: MatchedTrigger[] = []
  for (const rule of triggers) {
    if (rule.source !== event.source) continue
    if (rule.filter && !evaluateFilter(rule.filter, event)) continue
    out.push({
      workflow: rule.workflow,
      ...(rule.inputs ? { inputs: rule.inputs } : {}),
    })
  }
  return out
}

function evaluateFilter(expr: string, event: NormalizedEvent): boolean {
  try {
    const fn = new Function('event', 'payload', `return (${expr})`)
    return Boolean(fn(event, event.payload))
  } catch {
    return false
  }
}
