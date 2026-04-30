export default function Home() {
  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Approval Broker</h2>
      <p>
        This service receives gate decisions from human reviewers and forwards them to the
        Conductor scheduler via Temporal signal.
      </p>
      <p>
        Gate-specific URLs follow the pattern{' '}
        <code>/gate/&lt;runId&gt;/&lt;stageId&gt;</code> and are sent to reviewers when a
        workflow stage with a <code>plan_mode</code> gate is reached.
      </p>
      <p style={{ color: '#666', fontSize: 13 }}>
        Phase-1 build. Pending-gate listing and Slack integration arrive in Phase 2.
      </p>
    </section>
  )
}
