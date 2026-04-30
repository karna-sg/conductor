import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const envPath = resolve(here, '../../../../.env.local')

try {
  // Node 20.12+; populates process.env from KEY=VALUE lines.
  process.loadEnvFile(envPath)
} catch {
  // .env.local missing; integ tests that need OPENAI_API_KEY will skip.
}
