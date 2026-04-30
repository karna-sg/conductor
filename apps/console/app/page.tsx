import Link from 'next/link'

export default function Home() {
  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Conductor Console</h2>
      <p>
        Read-side UI for Conductor — list runs, inspect per-stage transcripts, audit decisions.
        Pending gates live in the separate <code>@conductor/approval-broker</code> service.
      </p>
      <p>
        <Link href="/runs">Browse all runs →</Link>
      </p>
      <p style={{ color: '#666', fontSize: 13 }}>
        Reads from <code>{process.env['CONDUCTOR_TRACE_ROOT'] ?? '/tmp/conductor-traces'}</code>.
      </p>
    </section>
  )
}
