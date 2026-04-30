#!/usr/bin/env node
import { MockLlmServer } from './server.js'
import { loadLlmFixture } from './fixture.js'

const fixturePath = process.argv[2]
const portArg = process.argv[3]
if (!fixturePath) {
  process.stderr.write('usage: conductor-mock-llm <fixture.jsonl> [port]\n')
  process.exit(64)
}

const fixture = await loadLlmFixture(fixturePath)
const server = new MockLlmServer({
  fixture,
  port: portArg ? Number(portArg) : 4801,
})
const port = await server.start()
process.stdout.write(`mock-llm listening on http://127.0.0.1:${port}/v1/messages\n`)

const shutdown = async (): Promise<void> => {
  await server.stop()
  process.exit(0)
}
process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
