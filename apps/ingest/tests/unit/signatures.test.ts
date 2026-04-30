import { describe, expect, it } from 'vitest'
import { signPayload, verifySignature } from '../../src/signatures.js'

describe('signatures', () => {
  const secret = 's3cret'
  const body = '{"hello":"world"}'

  it('round-trips a valid signature', () => {
    const header = signPayload(body, secret)
    expect(verifySignature(body, header, secret)).toBe(true)
  })

  it('rejects mismatched body', () => {
    const header = signPayload(body, secret)
    expect(verifySignature('tampered', header, secret)).toBe(false)
  })

  it('rejects mismatched secret', () => {
    const header = signPayload(body, secret)
    expect(verifySignature(body, header, 'other')).toBe(false)
  })

  it('rejects missing algorithm prefix', () => {
    expect(verifySignature(body, 'deadbeef', secret)).toBe(false)
  })

  it('rejects wrong algorithm', () => {
    expect(verifySignature(body, 'sha1=deadbeef', secret)).toBe(false)
  })

  it('rejects non-hex payload', () => {
    expect(verifySignature(body, 'sha256=zzzznothex', secret)).toBe(false)
  })
})
