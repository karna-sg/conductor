# @conductor/testing

> Mock MCP server + mock LLM server for Conductor integration testing.

Addresses plan tickets **P0-5** (Mock MCP server) and **P0-6** (Mock LLM server).

## Install inside the monorepo

```json
{ "devDependencies": { "@conductor/testing": "workspace:*" } }
```

## Mock MCP (P0-5)

JSON-RPC over newline-delimited JSON on stdio. Advertises a tool list, invokes handlers on `tools/call`. Records every call for assertions.

### Programmatic

```ts
import { MockMcpServer } from '@conductor/testing'

const server = new MockMcpServer({
  name: 'my-test-server',
  tools: [
    {
      name: 'add',
      description: 'Add two numbers',
      inputSchema: {
        type: 'object',
        properties: { a: { type: 'number' }, b: { type: 'number' } },
        required: ['a', 'b'],
      },
      handler: (input) => {
        const { a, b } = input as { a: number; b: number }
        return { sum: a + b }
      },
    },
  ],
})

// Option A: drive via method calls (in-process tests)
const response = await server.handleMessage({
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: { name: 'add', arguments: { a: 2, b: 3 } },
})

// Option B: run over stdio (real MCP client spawns it)
await server.runStdio()
```

### CLI — for real MCP clients that spawn via stdio

```bash
conductor-mock-mcp fixtures/my-fixture.json
```

Fixture shape lives in `src/mock-mcp/fixture.ts`. See `fixtures/example-mcp.json`.

## Mock LLM (P0-6)

Anthropic-compatible subset. `POST /v1/messages` streams SSE events from a JSONL fixture.

### Programmatic

```ts
import { MockLlmServer, loadLlmFixture } from '@conductor/testing'

const server = new MockLlmServer({
  fixture: await loadLlmFixture('./fixtures/sample.jsonl'),
  port: 4801,
})
const port = await server.start()
// point the Anthropic SDK / agent-runtime at http://127.0.0.1:${port}
```

### CLI

```bash
conductor-mock-llm fixtures/sample.jsonl 4801
```

Fixture is newline-delimited JSON — one `{ event, data }` per line. See `fixtures/example-llm.jsonl`.

## Recording real traffic

Fixtures are hand-authored today. Live-capture (`conductor dry-run --record`) lands in plan P1-3.
