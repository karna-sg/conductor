import Link from 'next/link'
import type { ReactNode } from 'react'

export const metadata = {
  title: 'Conductor — Console',
  description: 'Read-side UI for Conductor workflow runs.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily:
            'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
          maxWidth: 960,
          margin: '40px auto',
          padding: '0 16px',
          color: '#1c1c1c',
          background: '#fff',
        }}
      >
        <header
          style={{
            borderBottom: '1px solid #ddd',
            marginBottom: 24,
            paddingBottom: 16,
            display: 'flex',
            gap: 16,
            alignItems: 'baseline',
          }}
        >
          <h1 style={{ fontSize: 20, margin: 0 }}>
            <Link href="/" style={{ color: 'inherit', textDecoration: 'none' }}>
              Conductor / Console
            </Link>
          </h1>
          <nav style={{ display: 'flex', gap: 12, fontSize: 14 }}>
            <Link href="/runs">Runs</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  )
}
