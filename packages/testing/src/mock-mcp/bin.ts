#!/usr/bin/env node
import { MockMcpServer } from './server.js'
import { loadMcpFixture } from './fixture.js'

const fixturePath = process.argv[2]
if (!fixturePath) {
  process.stderr.write('usage: conductor-mock-mcp <fixture.json>\n')
  process.exit(64)
}

const config = await loadMcpFixture(fixturePath)
const server = new MockMcpServer(config)
await server.runStdio()
