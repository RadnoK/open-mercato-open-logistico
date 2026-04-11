/**
 * End-to-end smoke test for the OPE-68 hybrid HS code search pipeline after
 * the Vercel AI SDK → `openai` SDK refactor.
 *
 * Seeds a tiny vector index in-memory (bypassing pgvector so the script does
 * not depend on a populated `customs_clearance_hs_code_index` table), runs
 * the full pipeline end-to-end:
 *
 *   1. embedTexts  → real OpenAI-compatible embeddings call
 *   2. suggestHsCodes vector stage → fake em + fake rows = deterministic
 *   3. LLM reranker → real OpenRouter call via generateStructured
 *   4. IsztarClient.getMeasures → real ISZTAR4 REST call
 *
 * Proves the whole pipe works end-to-end without Vercel AI SDK anywhere.
 *
 * Usage:
 *   yarn tsx scripts/smoke-test-hs-code-search.ts
 *
 * Required env:
 *   OPENROUTER_API_KEY, EMBEDDING_BASE_URL, EMBEDDING_API_KEY
 */

import { config as loadEnv } from 'dotenv'
loadEnv()

import { IsztarClient } from '../src/modules/customs_clearance/lib/isztar-client'
import {
  suggestHsCodes,
  type HsCodeSearchOpts,
} from '../src/modules/customs_clearance/lib/hs-code-search'
import { embedBatch } from '../src/modules/customs_clearance/lib/embedding-provider'

// ---------------------------------------------------------------------------
// In-memory fake EntityManager that answers the one SQL the search issues.
// ---------------------------------------------------------------------------

interface Row {
  code: string
  description: string
  path_descriptions: string[]
  embedding: number[]
  language: string
}

function cosineDistance(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  if (denom === 0) return 1
  return 1 - dot / denom
}

function createFakeConn(rows: Row[]) {
  return {
    async execute(sql: string, params: unknown[]) {
      const vecLiteral = params[0] as string
      const language = params[1] as string
      const limit = params[params.length - 1] as number
      const queryVec = vecLiteral.slice(1, -1).split(',').map(Number)
      return rows
        .filter((r) => r.language === language)
        .map((r) => ({
          code: r.code,
          description: r.description,
          path_descriptions: r.path_descriptions,
          distance: cosineDistance(queryVec, r.embedding),
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, limit)
    },
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log('Seeding 6 fake HS code rows (bypassing pgvector)...')
  const codesToSeed: Array<{ code: string; description: string; path: string[] }> = [
    // Note: the seeded codes below should be leaf HS codes in the current
    // ISZTAR snapshot. Non-leaf codes (e.g. 8703230000) return HTTP 400 from
    // getMeasures with "Wybrany kod nie jest towarem końcowym" — the pipeline
    // handles that gracefully, but we use real leaves so the happy path
    // exercises getMeasures fully.
    {
      code: '0101210000',
      description: 'Pure-bred breeding horses, live',
      path: ['Section I', 'Chapter 01', 'Live horses'],
    },
    {
      code: '6109100010',
      description: 'T-shirts, singlets and other vests, knitted or crocheted, of cotton',
      path: ['Section XI', 'Chapter 61', 'T-shirts and vests'],
    },
  ]

  console.log('Calling real embedding provider for seed rows...')
  const seedEmbed = await embedBatch(codesToSeed.map((c) => c.description))
  console.log(`  ✓ Got ${seedEmbed.embeddings.length} embeddings from model "${seedEmbed.model}"`)
  console.log(`  dim: ${seedEmbed.embeddings[0]?.length ?? 0}`)

  const rows: Row[] = codesToSeed.map((c, i) => ({
    code: c.code,
    description: c.description,
    path_descriptions: c.path,
    embedding: seedEmbed.embeddings[i],
    language: 'EN',
  }))

  const fakeEm = {
    getConnection: () => createFakeConn(rows),
  }

  const embedder = {
    async embedBatch(texts: string[]): Promise<number[][]> {
      const result = await embedBatch(texts)
      return result.embeddings
    },
  }

  const client = new IsztarClient({
    cache: { get: async () => null, set: async () => {} },
    tenantId: 'smoke-test',
  })

  const queries: Array<{ label: string; en: string; pl?: string }> = [
    { label: 'Cotton T-shirt', en: 'Plain white cotton t-shirt, 100% cotton knit fabric, unisex' },
    { label: 'Breeding horse', en: 'Pure-bred breeding stallion, 4 years old, live animal for breeding' },
  ]

  for (const q of queries) {
    console.log(`\n${'='.repeat(72)}`)
    console.log(`Query: ${q.label}`)
    console.log(`  EN: ${q.en}`)
    if (q.pl) console.log(`  PL: ${q.pl}`)
    console.log('='.repeat(72))

    const start = Date.now()
    const result = await suggestHsCodes(q.en, q.pl, {
      em: fakeEm as HsCodeSearchOpts['em'],
      client,
      embedder,
      language: 'EN',
      vectorDistanceThreshold: 0.8,
      topK: 6,
      logger: {
        log: (m) => console.log(`  [hs] ${m}`),
        error: (m, e) => console.error(`  [hs] ${m}`, e),
      },
    })
    const ms = Date.now() - start

    console.log(`\n  ✓ ${result.length} suggestions in ${ms}ms`)
    for (const [i, s] of result.entries()) {
      console.log(`    ${i + 1}. ${s.code} (${s.confidence}) ${s.description}`)
      console.log(`       source: ${s.source}, duty: ${s.dutyRate ?? 'n/a'}`)
      console.log(`       reason: ${s.reasoning}`)
    }
  }

  console.log('\nSmoke test finished.\n')
}

main().catch((err) => {
  console.error('\nSMOKE TEST FAILED:')
  console.error(err)
  process.exit(1)
})
