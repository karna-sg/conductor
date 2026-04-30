import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { TraceEntry } from '@conductor/trace-store'
import { getReader } from '@/lib/trace-store'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: { runId: string; stageId: string }
}

export default async function StagePage({ params }: PageProps) {
  const reader = getReader()
  const meta = await reader.getStage(params.runId, params.stageId)
  if (!meta) notFound()

  const entries: TraceEntry[] = []
  for await (const e of reader.readStageEvents(params.runId, params.stageId)) {
    entries.push(e)
  }

  return (
    <section>
      <p>
        <Link href={`/runs/${params.runId}`}>← back to run</Link>
      </p>
      <h2>
        Stage <code>{params.stageId}</code>
      </h2>

      <dl style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '4px 12px', fontSize: 14 }}>
        <dt style={{ color: '#666' }}>Status</dt>
        <dd style={{ margin: 0 }}>
          <strong>{meta.status}</strong>
        </dd>
        <dt style={{ color: '#666' }}>Started</dt>
        <dd style={{ margin: 0 }}>{meta.startedAt}</dd>
        {meta.completedAt && (
          <>
            <dt style={{ color: '#666' }}>Completed</dt>
            <dd style={{ margin: 0 }}>{meta.completedAt}</dd>
          </>
        )}
        {meta.usage && (
          <>
            <dt style={{ color: '#666' }}>Tokens</dt>
            <dd style={{ margin: 0 }}>
              in {meta.usage.inputTokens} / out {meta.usage.outputTokens}
              {meta.usage.cachedTokens !== undefined ? ` (cached ${meta.usage.cachedTokens})` : ''}
            </dd>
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

      {meta.outputs && (
        <>
          <h3 style={{ marginTop: 24 }}>Outputs</h3>
          <pre style={preStyle}>{JSON.stringify(meta.outputs, null, 2)}</pre>
        </>
      )}

      <h3 style={{ marginTop: 24 }}>Transcript ({entries.length} event{entries.length === 1 ? '' : 's'})</h3>
      {entries.length === 0 ? (
        <p>No events recorded for this stage.</p>
      ) : (
        <ol style={{ paddingLeft: 20 }}>
          {entries.map((entry, idx) => (
            <li key={idx} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>
                <code>{entry.timestamp}</code> · <strong>{entry.event.kind}</strong>
              </div>
              <pre style={preStyle}>{JSON.stringify(entry.event, null, 2)}</pre>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

const preStyle: React.CSSProperties = {
  margin: 0,
  padding: 12,
  background: '#f6f8fa',
  border: '1px solid #d0d7de',
  borderRadius: 6,
  fontSize: 12,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  overflowX: 'auto',
}
