/**
 * Local bootstrap script for the HS code vector index.
 *
 * Directly invokes `reindexHsCodes(...)` from
 * `src/modules/customs_clearance/lib/hs-code-indexer.ts` without going through
 * the queue consumer — convenient for local dev and first bootstrap, where
 * spinning up a full worker process is overkill.
 *
 * Initializes a minimal MikroORM instance with just the entities the
 * indexer needs (all queries are raw SQL through `em.getConnection()`, so
 * the ORM is only used for connection pooling, not entity hydration).
 *
 * Usage:
 *   yarn tsx scripts/reindex-hs-codes.ts
 *   yarn tsx scripts/reindex-hs-codes.ts --language EN --force
 *   yarn tsx scripts/reindex-hs-codes.ts --date 2026-04-01
 *
 * Required env:
 *   DATABASE_URL           Postgres connection string
 *   EMBEDDING_BASE_URL     OpenAI-compatible embedder endpoint
 *   EMBEDDING_API_KEY      Provider API key
 *   EMBEDDING_MODEL        Optional — defaults to 'text-embedding-3-small'
 *
 * No ISZTAR4 auth is required — it's a public government API.
 */

import 'dotenv/config'
import 'reflect-metadata'
import { MikroORM } from '@mikro-orm/core'
import { PostgreSqlDriver } from '@mikro-orm/postgresql'
import {
  HsCodeIndexEntry,
  ClearanceRequest,
  ClearanceDocument,
  ClearanceItem,
} from '../src/modules/customs_clearance/data/entities'
import { reindexHsCodes } from '../src/modules/customs_clearance/lib/hs-code-indexer'
import type { IsztarLanguage } from '../src/modules/customs_clearance/lib/isztar-client'

interface CliOptions {
  language: IsztarLanguage
  date?: string
  force: boolean
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = { language: 'EN', force: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    switch (arg) {
      case '--language':
      case '-l': {
        const value = argv[++i]
        if (value !== 'EN' && value !== 'PL' && value !== 'FR' && value !== 'DE') {
          throw new Error(`Invalid --language "${value}" (expected EN|PL|FR|DE)`)
        }
        opts.language = value
        break
      }
      case '--date':
      case '-d':
        opts.date = argv[++i]
        break
      case '--force':
      case '-f':
        opts.force = true
        break
      case '--help':
      case '-h':
        console.log(
          'Usage: yarn tsx scripts/reindex-hs-codes.ts [--language EN|PL|FR|DE] [--date YYYY-MM-DD] [--force]',
        )
        process.exit(0)
    }
  }
  return opts
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))

  const clientUrl = process.env.DATABASE_URL
  if (!clientUrl) throw new Error('DATABASE_URL is not set')

  console.log(
    `[reindex] connecting to database and starting ingest — language=${opts.language} date=${opts.date ?? '(today)'} force=${opts.force}`,
  )

  const orm = await MikroORM.init<PostgreSqlDriver>({
    driver: PostgreSqlDriver,
    clientUrl,
    entities: [HsCodeIndexEntry, ClearanceRequest, ClearanceDocument, ClearanceItem],
    debug: false,
  })

  try {
    const em = orm.em.fork() as unknown as Parameters<typeof reindexHsCodes>[1]['em']
    const result = await reindexHsCodes(
      {
        language: opts.language,
        date: opts.date,
        force: opts.force,
      },
      { em },
    )

    console.log('[reindex] done')
    console.log(JSON.stringify(result, null, 2))
  } finally {
    await orm.close(true)
  }
}

main().catch((err) => {
  console.error('[reindex] failed:', err)
  process.exit(1)
})
