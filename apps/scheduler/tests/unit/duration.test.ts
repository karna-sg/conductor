import { describe, expect, it } from 'vitest'
import { parseDurationMs } from '../../src/workflows/duration.js'

describe('parseDurationMs', () => {
  it('parses milliseconds', () => {
    expect(parseDurationMs('500ms')).toBe(500)
  })

  it('parses seconds, minutes, hours, days', () => {
    expect(parseDurationMs('30s')).toBe(30_000)
    expect(parseDurationMs('5m')).toBe(300_000)
    expect(parseDurationMs('2h')).toBe(7_200_000)
    expect(parseDurationMs('1d')).toBe(86_400_000)
  })

  it('parses fractional durations', () => {
    expect(parseDurationMs('1.5m')).toBe(90_000)
  })

  it('throws on invalid input', () => {
    expect(() => parseDurationMs('')).toThrow()
    expect(() => parseDurationMs('5')).toThrow()
    expect(() => parseDurationMs('5x')).toThrow()
    expect(() => parseDurationMs('abc')).toThrow()
  })
})
