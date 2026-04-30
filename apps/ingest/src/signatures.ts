import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Verify an `X-Conductor-Signature: sha256=<hex>` header against a shared secret.
 * Returns false on any parse error, length mismatch, or cryptographic failure.
 */
export function verifySignature(rawBody: string, headerValue: string, secret: string): boolean {
  const eq = headerValue.indexOf('=')
  if (eq < 0) return false
  const algorithm = headerValue.slice(0, eq)
  if (algorithm !== 'sha256') return false
  const hex = headerValue.slice(eq + 1)
  if (!/^[0-9a-fA-F]+$/.test(hex)) return false

  const provided = Buffer.from(hex, 'hex')
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  if (provided.length !== expected.length) return false

  try {
    return timingSafeEqual(provided, expected)
  } catch {
    return false
  }
}

/** Produce the corresponding header value for a given body + secret. Useful in tests. */
export function signPayload(rawBody: string, secret: string): string {
  const mac = createHmac('sha256', secret).update(rawBody).digest('hex')
  return `sha256=${mac}`
}
