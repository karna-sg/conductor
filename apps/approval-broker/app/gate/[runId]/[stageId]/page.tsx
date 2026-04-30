'use client'

import { useState } from 'react'

interface PageProps {
  params: { runId: string; stageId: string }
}

type Status = 'idle' | 'submitting' | 'sent' | 'error'

export default function GatePage({ params }: PageProps) {
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [approvedBy, setApprovedBy] = useState('')

  async function submit(action: 'approve' | 'reject'): Promise<void> {
    setStatus('submitting')
    setError(null)
    try {
      const res = await fetch(`/api/gate/${params.runId}/${params.stageId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(reason ? { reason } : {}),
          ...(approvedBy ? { approvedBy } : {}),
        }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `${res.status} ${res.statusText}`)
      }
      setStatus('sent')
    } catch (err) {
      setError((err as Error).message)
      setStatus('error')
    }
  }

  if (status === 'sent') {
    return (
      <section>
        <h2>Decision sent</h2>
        <p>
          Workflow <code>{params.runId}</code>, stage <code>{params.stageId}</code> has been
          signalled.
        </p>
      </section>
    )
  }

  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Gate decision</h2>
      <p>
        Run: <code>{params.runId}</code>
        <br />
        Stage: <code>{params.stageId}</code>
      </p>

      <label style={{ display: 'block', marginBottom: 8 }}>
        Approver
        <input
          value={approvedBy}
          onChange={(e) => setApprovedBy(e.target.value)}
          placeholder="alice@example.com"
          style={{ display: 'block', width: '100%', padding: 8, marginTop: 4 }}
        />
      </label>

      <label style={{ display: 'block', marginBottom: 8 }}>
        Reason (optional)
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          style={{ display: 'block', width: '100%', padding: 8, marginTop: 4 }}
        />
      </label>

      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button
          type="button"
          disabled={status === 'submitting'}
          onClick={() => void submit('approve')}
          style={{
            padding: '8px 16px',
            background: '#1a7f37',
            color: 'white',
            border: 0,
            cursor: 'pointer',
            opacity: status === 'submitting' ? 0.6 : 1,
          }}
        >
          Approve
        </button>
        <button
          type="button"
          disabled={status === 'submitting'}
          onClick={() => void submit('reject')}
          style={{
            padding: '8px 16px',
            background: '#cf222e',
            color: 'white',
            border: 0,
            cursor: 'pointer',
            opacity: status === 'submitting' ? 0.6 : 1,
          }}
        >
          Reject
        </button>
      </div>

      {error && (
        <p style={{ color: '#cf222e', marginTop: 16 }}>
          Error: {error}
        </p>
      )}
    </section>
  )
}
