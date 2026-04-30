#!/usr/bin/env node
import { createNatsEventBus } from '@conductor/event-bus'
import { createConductorClient, startConductorRun } from '@conductor/scheduler'
import { loadTriggerConfig } from '@conductor/triggers'
import { startServer } from './server.js'

async function main(): Promise<void> {
  const configPath = process.env['CONDUCTOR_TRIGGER_CONFIG'] ?? 'conductor-trigger-router.yaml'
  const orgId = process.env['CONDUCTOR_ORG_ID'] ?? 'default'
  const natsUrl = process.env['NATS_URL'] ?? 'nats://localhost:4222'

  const config = await loadTriggerConfig(configPath)
  const bus = await createNatsEventBus({ servers: natsUrl })
  const temporalClient = await createConductorClient()

  const log = consoleLog()

  const server = await startServer({
    bus,
    triggers: config.triggers,
    client: {
      startRun: (input) => startConductorRun(temporalClient, input),
    },
    orgId,
    log,
  })

  log.info({ msg: 'trigger-router started', subject: server.subject, configPath, natsUrl })

  const shutdown = async (sig: string): Promise<void> => {
    log.info({ msg: 'shutdown', sig })
    await server.shutdown()
    await bus.close()
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

function consoleLog() {
  const fmt = (level: string, payload: Record<string, unknown>): string =>
    JSON.stringify({ level, time: new Date().toISOString(), ...payload })
  return {
    info: (p: Record<string, unknown>) => process.stdout.write(fmt('info', p) + '\n'),
    warn: (p: Record<string, unknown>) => process.stdout.write(fmt('warn', p) + '\n'),
    error: (p: Record<string, unknown>) => process.stderr.write(fmt('error', p) + '\n'),
  }
}

await main()
