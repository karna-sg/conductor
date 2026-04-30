/**
 * Parse a DurationString (`/^\d+(?:\.\d+)?(ms|s|m|h|d)$/`) into milliseconds.
 * Duplicated here (rather than imported from workflow-schema) so that the
 * Temporal workflow sandbox doesn't pull in Zod at import time.
 */
export function parseDurationMs(d: string): number {
  const m = /^(\d+(?:\.\d+)?)(ms|s|m|h|d)$/.exec(d)
  if (!m || m[1] === undefined || m[2] === undefined) {
    throw new Error(`invalid duration: ${d}`)
  }
  const n = parseFloat(m[1])
  switch (m[2]) {
    case 'ms':
      return n
    case 's':
      return n * 1_000
    case 'm':
      return n * 60_000
    case 'h':
      return n * 3_600_000
    case 'd':
      return n * 86_400_000
    default:
      throw new Error(`invalid duration unit: ${m[2]}`)
  }
}
