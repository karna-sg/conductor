import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getReader } from '@/lib/trace-store'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: { runId: string }
}

export default async function RunPage({ params }: PageProps) {
  const reader = getReader()
  const meta = await reader.getRun(params.runId)
  if (!meta) notFound()

  const stageIds = await reader.listStages(params.runId)
  const stages = await Promise.all(
    stageIds.map(async (id) => ({
      id,
      meta: await reader.getStage(params.runId, id),
    })),
  )
  stages.sort((a, b) =>
    (a.meta?.startedAt ?? '').localeCompare(b.meta?.startedAt ?? ''),
  )

  return (
    <section>
      <p>
        <Link href="/runs">← all runs</Link>
      </p>
      <h2 style={{ marginBottom: 4 }}>
        <code>{meta.workflowName}</code>{' '}
        <span style={{ color: '#666', fontSize: 16 }}>@ {meta.workflowVersion}</span>
      </h2>
      <p style={{ fontSize: 13, color: '#666', marginTop: 0 }}>
        Run <code>{params.runId}</code>
      </p>

      <dl style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '4px 12px', fontSize: 14 }}>
        <dt style={{ color: '#666' }}>Status</dt>
        <dd style={{ margin: 0 }}>
          <strong>{meta.status}</strong>
        </dd>
        <dt style={{ color: '#666' }}>Triggered</dt>
        <dd style={{ margin: 0 }}>
          {meta.triggeredAt} ({meta.triggeredBy.type}
          {meta.triggeredBy.source ? ` from ${meta.triggeredBy.source}` : ''})
        </dd>
        {meta.completedAt && (
          <>
            <dt style={{ color: '#666' }}>Completed</dt>
            <dd style={{ margin: 0 }}>{meta.completedAt}</dd>
          </>
        )}
        {meta.error && (
          <>
            <dt style={{ color: '#666' }}>Error</dt>
            <dd style={{ margin: 0, color: '#cf222e' }}>
              <code>
                {meta.error.name}: {meta.error.message}
              </code>
            </dd>
          </>
        )}
      </dl>

      <h3 style={{ marginTop: 24 }}>Stages ({stages.length})</h3>
      {stages.length === 0 ? (
        <p>No stages recorded yet.</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '2px solid #333' }}>
              <th style={{ padding: '6px 8px' }}>Stage</th>
              <th style={{ padding: '6px 8px' }}>Status</th>
              <th style={{ padding: '6px 8px' }}>Started</th>
              <th style={{ padding: '6px 8px' }}>Completed</th>
              <th style={{ padding: '6px 8px' }}>Tokens (in / out)</th>
            </tr>
          </thead>
          <tbody>
            {stages.map(({ id, meta: stage }) => (
              <tr key={id} style={{ borderTop: '1px solid #eee' }}>
                <td style={{ padding: '6px 8px' }}>
                  <Link href={`/runs/${params.runId}/${id}`}>{id}</Link>
                </td>
                <td style={{ padding: '6px 8px' }}>{stage?.status ?? '?'}</td>
                <td style={{ padding: '6px 8px', fontSize: 12 }}>{stage?.startedAt ?? '?'}</td>
                <td style={{ padding: '6px 8px', fontSize: 12 }}>{stage?.completedAt ?? '—'}</td>
                <td style={{ padding: '6px 8px', fontSize: 12 }}>
                  {stage?.usage
                    ? `${stage.usage.inputTokens} / ${stage.usage.outputTokens}`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
