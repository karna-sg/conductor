import { FilesystemStore, TraceReader } from '@conductor/trace-store'

let reader: TraceReader | null = null

export function getReader(): TraceReader {
  if (reader) return reader
  const root = process.env['CONDUCTOR_TRACE_ROOT'] ?? '/tmp/conductor-traces'
  reader = new TraceReader(new FilesystemStore(root))
  return reader
}
