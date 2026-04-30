import Link from 'next/link'
import type { RunMetadata } from '@conductor/trace-store'
import { getReader } from '@/lib/trace-store'

export const dynamic = 'force-dynamic'

export default async function RunsPage() {
  const reader = getReader()
  const ids = await reader.listRuns()

  const rows = await Promise.all(
    ids.map(async (id) => {
      const meta = await reader.getRun(id)
      return { id, meta }
    }),
  )
  rows.sort((a, b) => triggeredAt(b.meta).localeCompare(triggeredAt(a.meta)))

  if (rows.length === 0) {
    return (
      <section>
        <h2>Runs</h2>
        <p>No runs yet. Trigger one via the ingest webhook or start one with the CLI.</p>
      </section>
    )
  }

  return (
    <section>
      <h2>Runs</h2>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '2px solid #333' }}>
            <th style={{ padding: '6px 8px' }}>Run ID</th>
            <th style={{ padding: '6px 8px' }}>Workflow</th>
            <th style={{ padding: '6px 8px' }}>Status</th>
            <th style={{ padding: '6px 8px' }}>Triggered</th>
            <th style={{ padding: '6px 8px' }}>Source</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, meta }) => (
            <tr key={id} style={{ borderTop: '1px solid #eee' }}>
              <td style={{ padding: '6px 8px' }}>
                <Link href={`/runs/${id}`}>{id.slice(0, 8)}…</Link>
              </td>
              <td style={{ padding: '6px 8px' }}>
                {meta?.workflowName ?? '?'}@{meta?.workflowVersion ?? '?'}
              </td>
              <td style={{ padding: '6px 8px' }}>
                <StatusBadge status={meta?.status ?? 'unknown'} />
              </td>
              <td style={{ padding: '6px 8px', fontSize: 12 }}>{meta?.triggeredAt ?? '?'}</td>
              <td style={{ padding: '6px 8px', fontSize: 12 }}>
                {meta?.triggeredBy.type ?? '?'}
                {meta?.triggeredBy.source ? ` (${meta.triggeredBy.source})` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function triggeredAt(meta: RunMetadata | null): string {
  return meta?.triggeredAt ?? ''
}

function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLOR[status] ?? '#666'
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        background: color,
        color: 'white',
        borderRadius: 4,
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {status}
    </span>
  )
}

const STATUS_COLOR: Record<string, string> = {
  succeeded: '#1a7f37',
  failed: '#cf222e',
  cancelled: '#6e7781',
  running: '#0969da',
  pending: '#bf8700',
  timed_out: '#cf222e',
  rejected: '#6e7781',
}
