import { describe, expect, it } from 'vitest'
import {
  InMemoryEventBus,
  subjectMatches,
  type EventEnvelope,
} from '../../src/index.js'

function makeEnvelope<T>(payload: T, source = 'test'): EventEnvelope<T> {
  return {
    id: `e-${Math.random().toString(36).slice(2, 8)}`,
    source,
    eventType: 'unit.test',
    publishedAt: new Date().toISOString(),
    payload,
  }
}

describe('subjectMatches', () => {
  it('matches exact subjects', () => {
    expect(subjectMatches('foo.bar', 'foo.bar')).toBe(true)
    expect(subjectMatches('foo.bar', 'foo.baz')).toBe(false)
  })

  it('* matches a single token', () => {
    expect(subjectMatches('foo.*', 'foo.bar')).toBe(true)
    expect(subjectMatches('foo.*', 'foo.bar.baz')).toBe(false)
  })

  it('> matches one or more trailing tokens', () => {
    expect(subjectMatches('foo.>', 'foo.bar')).toBe(true)
    expect(subjectMatches('foo.>', 'foo.bar.baz.qux')).toBe(true)
    expect(subjectMatches('foo.>', 'foo')).toBe(false)
    expect(subjectMatches('foo.>', 'bar.foo')).toBe(false)
  })

  it('combines wildcards', () => {
    expect(subjectMatches('foo.*.events.>', 'foo.acme.events.pagerduty')).toBe(true)
    expect(subjectMatches('foo.*.events.>', 'foo.acme.events.pagerduty.x')).toBe(true)
    expect(subjectMatches('foo.*.events.>', 'foo.acme.metrics.x')).toBe(false)
  })
})

describe('InMemoryEventBus', () => {
  it('delivers a published event to a matching subscriber', async () => {
    const bus = new InMemoryEventBus()
    const seen: EventEnvelope<{ x: number }>[] = []
    await bus.subscribe<{ x: number }>('foo.bar', (env) => void seen.push(env))
    await bus.publish('foo.bar', makeEnvelope({ x: 1 }))
    await bus.publish('foo.bar', makeEnvelope({ x: 2 }))
    expect(seen).toHaveLength(2)
    expect(seen[0]?.payload.x).toBe(1)
    expect(seen[1]?.payload.x).toBe(2)
  })

  it('honours wildcard subscriptions', async () => {
    const bus = new InMemoryEventBus()
    const seen: string[] = []
    await bus.subscribe('conductor.default.events.>', (env) => {
      void seen.push(env.source)
    })
    await bus.publish('conductor.default.events.pagerduty', makeEnvelope({}, 'pagerduty'))
    await bus.publish('conductor.default.events.github', makeEnvelope({}, 'github'))
    await bus.publish('conductor.OTHER.events.x', makeEnvelope({}, 'x'))
    expect(seen.sort()).toEqual(['github', 'pagerduty'])
  })

  it('does not deliver to non-matching subscribers', async () => {
    const bus = new InMemoryEventBus()
    let count = 0
    await bus.subscribe('a.b', () => {
      count++
    })
    await bus.publish('a.c', makeEnvelope({}))
    expect(count).toBe(0)
  })

  it('unsubscribe stops further delivery', async () => {
    const bus = new InMemoryEventBus()
    const seen: number[] = []
    const sub = await bus.subscribe<{ n: number }>('x', (env) => {
      void seen.push(env.payload.n)
    })
    await bus.publish('x', makeEnvelope({ n: 1 }))
    await sub.unsubscribe()
    await bus.publish('x', makeEnvelope({ n: 2 }))
    expect(seen).toEqual([1])
  })

  it('records publish history for inspection', async () => {
    const bus = new InMemoryEventBus()
    await bus.publish('a', makeEnvelope({}))
    await bus.publish('b', makeEnvelope({}))
    expect(bus.history).toHaveLength(2)
  })

  it('close() drops subscribers', async () => {
    const bus = new InMemoryEventBus()
    let count = 0
    await bus.subscribe('y', () => {
      count++
    })
    await bus.close()
    await bus.publish('y', makeEnvelope({}))
    expect(count).toBe(0)
  })
})
