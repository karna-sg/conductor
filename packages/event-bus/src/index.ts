export { InMemoryEventBus, subjectMatches } from './in-memory.js'
export { NatsEventBus, createNatsEventBus } from './nats.js'
export type { NatsBusConfig } from './nats.js'
export type {
  ConsumerOptions,
  EventBus,
  EventEnvelope,
  EventHandler,
  Subscription,
} from './types.js'
