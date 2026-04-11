/**
 * Google Gemini smoke test for the customs_clearance pipeline.
 *
 * Proves end-to-end that Google's Gemini + text-embedding-004 work for the
 * three stages of the customs clearance flow, without touching any module code:
 *
 *   1. Embeddings    — cosine similarity ranking of free-text queries against
 *                      a small fixture of HS code descriptions.
 *   2. Parsing       — Bill of Lading PDF -> Gemini Flash -> structured Zod
 *                      output via `generateText` + `Output.object` (AI SDK v6).
 *   3. Full pipeline — parse PDF, embed each line item, rank against HS codes.
 *
 * Usage:
 *   export GOOGLE_GENERATIVE_AI_API_KEY=...
 *   yarn tsx scripts/test-google-ai.ts            # all three tests
 *   yarn tsx scripts/test-google-ai.ts embeddings # only Test 1
 *   yarn tsx scripts/test-google-ai.ts parsing    # only Test 2
 *   yarn tsx scripts/test-google-ai.ts pipeline   # only Test 3
 *
 * Requires:
 *   - GOOGLE_GENERATIVE_AI_API_KEY in the environment (see .env.example).
 *   - `@ai-sdk/google` and `pdf-parse` installed (added on this branch).
 *   - docs/set1-bl.pdf present (checked into the repo).
 *
 * Note: if no .env file exists, export the key directly in your shell.
 */

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { google } from '@ai-sdk/google'
import { cosineSimilarity, embedMany, generateText, Output } from 'ai'
import { z } from 'zod'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

type HsCode = { code: string; description: string }

// Mix of codes spanning chapters 01 (live horses — from isztar4-api.md PRD),
// 03 (fish), 09 (coffee), 87 (motor vehicles). The first three chapters give
// each query an obvious "winner".
const HS_CODES: readonly HsCode[] = [
  { code: '0101210000', description: 'Live pure-bred breeding horses' },
  { code: '0101291000', description: 'Live horses for slaughter, other than pure-bred breeding animals' },
  { code: '0304810000', description: 'Frozen fillets of Pacific salmon, Atlantic salmon and Danube salmon' },
  { code: '0304820000', description: 'Frozen fillets of trout' },
  { code: '0302140000', description: 'Fresh or chilled Atlantic salmon and Danube salmon, whole' },
  { code: '0901210000', description: 'Coffee, roasted, not decaffeinated' },
  { code: '0901220000', description: 'Coffee, roasted, decaffeinated' },
  { code: '0901110000', description: 'Coffee, not roasted, not decaffeinated (green coffee beans)' },
  { code: '8703320000', description: 'Motor cars with compression-ignition internal combustion piston engine (diesel), of a cylinder capacity exceeding 1500 cc but not exceeding 2500 cc, used' },
  { code: '8703330000', description: 'Motor cars with compression-ignition internal combustion piston engine (diesel), of a cylinder capacity exceeding 2500 cc, used' },
]

const TEST1_QUERIES: readonly string[] = [
  'used BMW X5 with diesel engine',
  'container of frozen Atlantic salmon fillets',
  '1000 kg of roasted ground coffee beans',
]

// Gemini model IDs. Flash is used for structured extraction. `gemini-2.5-flash`
// is the current stable Flash model.
//
// Embedding model: Google deprecated `text-embedding-004` on the v1beta API;
// calls now return 404 with "models/text-embedding-004 is not found for API
// version v1beta". The current stable embedding model is `gemini-embedding-001`
// (verified via `GET /v1beta/models?key=...` which lists 2 embedding-capable
// models: gemini-embedding-001 and gemini-embedding-2-preview). Default dim
// is 3072; supports shrinkage via the `outputDimensionality` parameter down
// to 768 for pgvector compatibility (left to OPE-90 ingest worker).
const FLASH_MODEL = 'gemini-2.5-flash'
const EMBEDDING_MODEL = 'gemini-embedding-001'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SET1_BL_PDF = path.join(REPO_ROOT, 'docs', 'set1-bl.pdf')

type HsRef = { code: string; description: string; vec: number[] }

const rankTopN = (
  queryVec: number[],
  refs: readonly HsRef[],
  n: number,
): { code: string; description: string; score: number }[] =>
  refs
    .map((r) => ({ code: r.code, description: r.description, score: cosineSimilarity(queryVec, r.vec) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)

const embedHsCodes = async (): Promise<HsRef[]> => {
  const { embeddings } = await embedMany({
    model: google.textEmbeddingModel(EMBEDDING_MODEL),
    values: HS_CODES.map((c) => c.description),
  })
  return HS_CODES.map((c, i) => ({ ...c, vec: embeddings[i] }))
}

const printRanking = (
  label: string,
  top: { code: string; description: string; score: number }[],
): void => {
  console.log(`\n  Query: ${label}`)
  for (const [i, row] of top.entries()) {
    const desc = row.description.length > 70 ? `${row.description.slice(0, 67)}...` : row.description
    console.log(`    ${i + 1}. [${row.score.toFixed(4)}] ${row.code}  ${desc}`)
  }
}

const sectionHeader = (title: string): void => {
  console.log(`\n${'='.repeat(72)}\n${title}\n${'='.repeat(72)}`)
}

// ---------------------------------------------------------------------------
// Test 1 — Embeddings smoke test
// ---------------------------------------------------------------------------

export const runTest1Embeddings = async (): Promise<void> => {
  sectionHeader('Test 1 — Embeddings + cosine similarity ranking')

  const [refs, { embeddings: queryEmbeddings }] = await Promise.all([
    embedHsCodes(),
    embedMany({
      model: google.textEmbeddingModel(EMBEDDING_MODEL),
      values: [...TEST1_QUERIES],
    }),
  ])

  for (const [i, query] of TEST1_QUERIES.entries()) {
    printRanking(query, rankTopN(queryEmbeddings[i], refs, 3))
  }
}

// ---------------------------------------------------------------------------
// Test 2 — Structured Bill of Lading extraction
// ---------------------------------------------------------------------------

const blSchema = z.object({
  blNumber: z.string().describe('Bill of Lading number / document reference'),
  shipper: z.object({ name: z.string().optional() }).optional(),
  consignee: z.object({ name: z.string().optional() }).optional(),
  vessel: z.string().optional().describe('Vessel / carrier name'),
  portOfLoading: z.string().optional(),
  portOfDischarge: z.string().optional(),
  totalPackages: z.number().int().nonnegative().optional(),
  grossWeightKg: z.number().nonnegative().optional(),
  goodsDescription: z.string().optional(),
})

export const runTest2Parsing = async (): Promise<void> => {
  sectionHeader('Test 2 — Gemini Flash structured Bill of Lading extraction')

  // Pass the PDF directly to Gemini as a file part — it handles OCR + layout
  // natively, and sidesteps pdf-parse (which crashes in Node 24 due to an
  // ancient webpack-bundled pdfjs inside it).
  const pdfBuf = await readFile(SET1_BL_PDF)
  console.log(`  Loaded ${SET1_BL_PDF} (${pdfBuf.length} bytes)`)

  const result = await generateText({
    model: google(FLASH_MODEL),
    output: Output.object({ schema: blSchema }),
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Extract Bill of Lading fields from this shipping document. Only populate fields you can find verbatim in the document; leave optional fields undefined when unsure.',
          },
          {
            type: 'file',
            data: pdfBuf,
            mediaType: 'application/pdf',
          },
        ],
      },
    ],
  })

  console.log('  Parsed BL:')
  console.log(JSON.stringify(result.output, null, 2).replace(/^/gm, '  '))
}

// ---------------------------------------------------------------------------
// Test 3 — Mini full pipeline: parse -> embed items -> rank HS codes
// ---------------------------------------------------------------------------

const blWithItemsSchema = blSchema.extend({
  items: z
    .array(
      z.object({
        description: z.string(),
        quantity: z.string().optional().describe('Free-text quantity, e.g. "10 pallets" or "1000 kg"'),
      }),
    )
    .default([]),
})

export const runTest3FullPipeline = async (): Promise<void> => {
  sectionHeader('Test 3 — Full pipeline: parse PDF -> embed items -> rank HS codes')

  const pdfBuf = await readFile(SET1_BL_PDF)

  const parsed = await generateText({
    model: google(FLASH_MODEL),
    output: Output.object({ schema: blWithItemsSchema }),
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Extract Bill of Lading fields from this shipping document including a list of line items. Each item should have a free-text `description` and optional `quantity`.',
          },
          { type: 'file', data: pdfBuf, mediaType: 'application/pdf' },
        ],
      },
    ],
  })

  const items = parsed.output.items ?? []
  console.log(`  Parsed ${items.length} line item(s) from ${path.basename(SET1_BL_PDF)}`)
  if (items.length === 0) {
    console.log('  (nothing to rank — the BL may not list discrete items)')
    return
  }

  const [refs, { embeddings: itemEmbeddings }] = await Promise.all([
    embedHsCodes(),
    embedMany({
      model: google.textEmbeddingModel(EMBEDDING_MODEL),
      values: items.map((item) => item.description),
    }),
  ])

  for (const [i, item] of items.entries()) {
    const label = item.quantity ? `${item.description} (${item.quantity})` : item.description
    printRanking(label, rankTopN(itemEmbeddings[i], refs, 3))
  }
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

type TestName = 'embeddings' | 'parsing' | 'pipeline'

const TESTS: Record<TestName, () => Promise<void>> = {
  embeddings: runTest1Embeddings,
  parsing: runTest2Parsing,
  pipeline: runTest3FullPipeline,
}

const main = async (): Promise<void> => {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    console.error(
      'GOOGLE_GENERATIVE_AI_API_KEY is not set. Export it before running this script:\n' +
        '  export GOOGLE_GENERATIVE_AI_API_KEY=your_key_here',
    )
    process.exit(1)
  }

  const arg = process.argv[2]?.toLowerCase()
  const selected: TestName[] = arg
    ? [arg as TestName]
    : ['embeddings', 'parsing', 'pipeline']

  for (const name of selected) {
    const run = TESTS[name]
    if (!run) {
      console.error(`Unknown test: ${arg}. Valid: embeddings | parsing | pipeline`)
      process.exit(1)
    }
    try {
      await run()
    } catch (err) {
      const msg = err instanceof Error ? err.stack ?? err.message : String(err)
      console.error(`\n[${name}] FAILED:\n${msg}`)
    }
  }

  console.log('\nDone.')
}

await main()
