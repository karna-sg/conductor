import type { EventBus, Subscription } from '@conductor/event-bus'
import type { NormalizedEvent, TriggerRule } from '@conductor/triggers'
import { handleEvent, type HandleEventDeps, type RouterClient, type RouterLog } from './handler.js'

export interface StartServerOpts {
  bus: EventBus
  triggers: readonly TriggerRule[]
  client: RouterClient
  orgId?: string
  log?: RouterLog
  /** Test seam — override the workflow loader. */
  loadWorkflow?: HandleEventDeps['loadWorkflow']
  /** Durable name for the NATS consumer. Defaults to `conductor-trigger-router`. */
  durable?: string
}

export interface RunningServer {
  shutdown(): Promise<void>
  subject: string
}

/**
 * Subscribe to the configured event subject and route every envelope through
 * {@link handleEvent}. Returns a handle whose `shutdown()` unsubscribes from NATS.
 */
export async function startServer(opts: StartServerOpts): Promise<RunningServer> {
  const orgId = opts.orgId ?? 'default'
  const subject = `conductor.${orgId}.events.>`

  const sub: Subscription = await opts.bus.subscribe<NormalizedEvent>(
    subject,
    async (envelope) => {
      await handleEvent(envelope, {
        triggers: opts.triggers,
        client: opts.client,
        ...(opts.loadWorkflow ? { loadWorkflow: opts.loadWorkflow } : {}),
        ...(opts.log ? { log: opts.log } : {}),
      })
    },
    { durable: opts.durable ?? 'conductor-trigger-router' },
  )

  opts.log?.info({ msg: 'trigger-router subscribed', subject, orgId })

  return {
    subject,
    shutdown: async () => {
      await sub.unsubscribe()
    },
  }
}
