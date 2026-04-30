import type { ReactNode } from 'react'

export const metadata = {
  title: 'Conductor — Approval Broker',
  description: 'Human-in-the-loop gates for Conductor workflow stages.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily:
            'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
          maxWidth: 720,
          margin: '40px auto',
          padding: '0 16px',
          color: '#1c1c1c',
          background: '#fff',
        }}
      >
        <header style={{ borderBottom: '1px solid #ddd', marginBottom: 24, paddingBottom: 16 }}>
          <h1 style={{ fontSize: 20, margin: 0 }}>Conductor / Approval Broker</h1>
        </header>
        <main>{children}</main>
      </body>
    </html>
  )
}
