import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MissingApiKeyError, runStage, type StageOptions } from '../../src/index.js'

const fakeOptions: StageOptions = {
  runId: 'test-run',
  stageId: 'test-stage',
  profile: { id: 'test', systemPrompt: 'You are a test agent.' },
  tools: [],
  memory: {
    read: async () => [],
    write: async () => {
      /* noop */
    },
  },
  cwd: '/tmp',
}

describe('runStage', () => {
  let savedKey: string | undefined

  beforeEach(() => {
    savedKey = process.env['OPENAI_API_KEY']
    delete process.env['OPENAI_API_KEY']
  })

  afterEach(() => {
    if (savedKey === undefined) delete process.env['OPENAI_API_KEY']
    else process.env['OPENAI_API_KEY'] = savedKey
  })

  it('throws MissingApiKeyError when OPENAI_API_KEY is not set', async () => {
    const gen = runStage(fakeOptions)
    await expect(gen.next()).rejects.toThrow(MissingApiKeyError)
  })

  it('error carries the expected name', async () => {
    try {
      const gen = runStage(fakeOptions)
      await gen.next()
      expect.fail('expected throw')
    } catch (err) {
      expect(err).toBeInstanceOf(MissingApiKeyError)
      expect((err as Error).name).toBe('MissingApiKeyError')
    }
  })
})
