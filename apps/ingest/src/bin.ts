#!/usr/bin/env node
import { createNatsEventBus } from '@conductor/event-bus'
import { buildServer } from './server.js'

async function main(): Promise<void> {
  const port = Number(process.env['CONDUCTOR_INGEST_PORT'] ?? '4800')
  const host = process.env['CONDUCTOR_INGEST_HOST'] ?? '0.0.0.0'
  const orgId = process.env['CONDUCTOR_ORG_ID'] ?? 'default'
  const natsUrl = process.env['NATS_URL'] ?? 'nats://localhost:4222'

  const bus = await createNatsEventBus({ servers: natsUrl })
  const app = await buildServer({ bus, orgId, logger: true })

  const shutdown = async (sig: string): Promise<void> => {
    app.log.info({ sig }, 'shutdown')
    await app.close()
    await bus.close()
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))

  const addr = await app.listen({ port, host })
  app.log.info({ addr, orgId, natsUrl }, 'ingest listening')
}

await main()
