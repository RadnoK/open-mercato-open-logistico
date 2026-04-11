import { describe, it, expect } from 'vitest'
import {
  dedupeByCode,
  reindexHsCodes,
  toEmbedText,
} from '../hs-code-indexer'
import type { FlattenedNomenclatureEntry, IsztarCodesResponse } from '../isztar-client'
import { IsztarClient } from '../isztar-client'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const LEAF_FIXTURE: FlattenedNomenclatureEntry = {
  code: '0101210000',
  rawCode: '0101210000',
  description: '- - Pure-bred breeding animals',
  path: [
    'Section I - Live animals; animal products',
    'LIVE ANIMALS',
    'Live horses, asses, mules and hinnies',
    '- Horses',
    '- - Pure-bred breeding animals',
  ],
  chapter: '01',
  heading: '0101',
}

const LEAF_NO_PATH: FlattenedNomenclatureEntry = {
  code: '8703230000',
  rawCode: '8703230000',
  description: 'Passenger cars (1.5L–3.0L)',
  path: [],
  chapter: '87',
  heading: '8703',
}

// Tiny 3-leaf tree — used by the integration-style happy-path test.
const TINY_TREE: IsztarCodesResponse = {
  description: 'Section VII - Plastics',
  subgroup: [
    {
      description: 'Chapter 39 - Plastics',
      code: '39',
      subgroup: [
        { code: '3901100000', description: 'Polyethylene < 0.94' },
        { code: '3901200000', description: 'Polyethylene >= 0.94' },
        { code: '3901300000', description: 'Ethylene-vinyl acetate' },
      ],
    },
  ],
}

// ---------------------------------------------------------------------------
// toEmbedText
// ---------------------------------------------------------------------------

describe('toEmbedText', () => {
  it('joins the ancestor path with ` > ` and appends the leaf description', () => {
    expect(toEmbedText(LEAF_FIXTURE)).toBe(
      'Section I - Live animals; animal products > LIVE ANIMALS > Live horses, asses, mules and hinnies > - Horses > - - Pure-bred breeding animals — - - Pure-bred breeding animals',
    )
  })

  it('falls back to the raw description when the path is empty', () => {
    expect(toEmbedText(LEAF_NO_PATH)).toBe('Passenger cars (1.5L–3.0L)')
  })
})

// ---------------------------------------------------------------------------
// dedupeByCode
// ---------------------------------------------------------------------------

describe('dedupeByCode', () => {
  it('keeps the first occurrence and drops subsequent duplicates by 10-digit code', () => {
    const first: FlattenedNomenclatureEntry = { ...LEAF_FIXTURE, path: ['first'] }
    const dup: FlattenedNomenclatureEntry = { ...LEAF_FIXTURE, path: ['second'] }
    const other: FlattenedNomenclatureEntry = { ...LEAF_NO_PATH }
    const result = dedupeByCode([first, dup, other])
    expect(result).toHaveLength(2)
    expect(result[0].path).toEqual(['first'])
    expect(result[1].code).toBe('8703230000')
  })

  it('is a no-op on empty input', () => {
    expect(dedupeByCode([])).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// reindexHsCodes — integration with fake embedder + map-backed DB
// ---------------------------------------------------------------------------

type StoredRow = {
  code: string
  chapter: string
  heading: string
  description: string
  language: string
  source_date: string
  embedding_model: string
  embedding: string
  path_descriptions: string
  indexed_at: Date
}

/**
 * Map-backed fake of `em.getConnection()` that only implements the SQL
 * shapes the indexer uses:
 *   - `select "code" from ... where language=? and source_date=? and embedding_model=?`
 *   - `insert into ... on conflict do update`
 *   - `select distinct source_date ...`
 *   - `delete from ... where language=? and source_date = any(?)`
 */
function createFakeConn() {
  const rows = new Map<string, StoredRow>()
  const rowKey = (code: string, language: string, sourceDate: string) =>
    `${language}|${sourceDate}|${code}`

  const conn = {
    async execute<T = unknown>(sql: string, params?: unknown[]): Promise<T> {
      const normalized = sql.replace(/\s+/g, ' ').trim().toLowerCase()

      if (normalized.startsWith('select "code" from "customs_clearance_hs_code_index"')) {
        const [language, sourceDate, embeddingModel] = params as [string, string, string]
        const out: { code: string }[] = []
        for (const r of rows.values()) {
          if (
            r.language === language &&
            r.source_date === sourceDate &&
            r.embedding_model === embeddingModel
          ) {
            out.push({ code: r.code })
          }
        }
        return out as unknown as T
      }

      if (normalized.startsWith('insert into "customs_clearance_hs_code_index"')) {
        const [
          code,
          chapter,
          heading,
          description,
          pathJson,
          language,
          vec,
          embeddingModel,
          sourceDate,
        ] = params as [string, string, string, string, string, string, string, string, string]
        rows.set(rowKey(code, language, sourceDate), {
          code,
          chapter,
          heading,
          description,
          language,
          source_date: sourceDate,
          embedding_model: embeddingModel,
          embedding: vec,
          path_descriptions: pathJson,
          indexed_at: new Date(),
        })
        return undefined as unknown as T
      }

      if (normalized.startsWith('select distinct "source_date"')) {
        const [language] = params as [string]
        const dates = new Set<string>()
        for (const r of rows.values()) {
          if (r.language === language) dates.add(r.source_date)
        }
        const sorted = [...dates].sort().reverse()
        return sorted.map((d) => ({ source_date: d })) as unknown as T
      }

      if (normalized.startsWith('delete from "customs_clearance_hs_code_index"')) {
        const [language, toDrop] = params as [string, string[]]
        let affected = 0
        for (const [k, r] of [...rows.entries()]) {
          if (r.language === language && toDrop.includes(r.source_date)) {
            rows.delete(k)
            affected++
          }
        }
        return { affectedRows: affected } as unknown as T
      }

      throw new Error(`fake conn: unknown SQL: ${normalized}`)
    },
  }

  return { conn, rows }
}

function createFakeClient(tree: IsztarCodesResponse): IsztarClient {
  const client = Object.create(IsztarClient.prototype) as IsztarClient
  Object.defineProperty(client, 'iterateGoodsNomenclaturePages', {
    value: async function* () {
      yield { page: 1, tree }
    },
  })
  return client
}

function createFakeEmbedder(dim = 768) {
  const calls: string[][] = []
  const embedFn = async (texts: string[]) => {
    calls.push(texts)
    return texts.map((t) => {
      const vec = new Array<number>(dim).fill(0)
      // Deterministic: hash the first 8 chars into the first slot
      let h = 0
      for (let i = 0; i < Math.min(t.length, 16); i++) h = (h * 31 + t.charCodeAt(i)) & 0xffff
      vec[0] = h / 65535
      return vec
    })
  }
  return { embedFn, calls }
}

describe('reindexHsCodes', () => {
  it('ingests a tiny tree end-to-end with a fake embedder and map-backed DB', async () => {
    const { conn, rows } = createFakeConn()
    const client = createFakeClient(TINY_TREE)
    const { embedFn, calls } = createFakeEmbedder()

    const result = await reindexHsCodes(
      { language: 'EN', date: '2026-04-11' },
      {
        em: { getConnection: () => conn } as unknown as Parameters<typeof reindexHsCodes>[1]['em'],
        client,
        embedFn,
        embeddingModelOverride: 'fake-test',
      },
    )

    expect(result.total).toBe(3)
    expect(result.inserted).toBe(3)
    expect(result.skipped).toBe(0)
    expect(result.embeddingModel).toBe('fake-test')
    expect(rows.size).toBe(3)
    expect(rows.get('EN|2026-04-11|3901100000')?.description).toBe('Polyethylene < 0.94')
    // Embedder was called at least once (one first-row probe + batch of remaining)
    expect(calls.length).toBeGreaterThanOrEqual(1)
  })

  it('is a no-op on the second run with the same model (skips all entries)', async () => {
    const { conn, rows } = createFakeConn()
    const client = createFakeClient(TINY_TREE)
    const { embedFn } = createFakeEmbedder()

    await reindexHsCodes(
      { language: 'EN', date: '2026-04-11' },
      {
        em: { getConnection: () => conn } as unknown as Parameters<typeof reindexHsCodes>[1]['em'],
        client,
        embedFn,
        embeddingModelOverride: 'fake-test',
      },
    )

    const second = await reindexHsCodes(
      { language: 'EN', date: '2026-04-11' },
      {
        em: { getConnection: () => conn } as unknown as Parameters<typeof reindexHsCodes>[1]['em'],
        client,
        embedFn,
        embeddingModelOverride: 'fake-test',
      },
    )

    expect(rows.size).toBe(3)
    // First row is re-embedded unconditionally (the probe batch), but the
    // indexer still skips it from the upsert loop. Expect 0 net inserts.
    expect(second.inserted).toBe(0)
    expect(second.skipped).toBe(3)
  })

  it('re-embeds all entries when force=true', async () => {
    const { conn, rows } = createFakeConn()
    const client = createFakeClient(TINY_TREE)
    const { embedFn } = createFakeEmbedder()

    await reindexHsCodes(
      { language: 'EN', date: '2026-04-11' },
      {
        em: { getConnection: () => conn } as unknown as Parameters<typeof reindexHsCodes>[1]['em'],
        client,
        embedFn,
        embeddingModelOverride: 'fake-test',
      },
    )

    const forced = await reindexHsCodes(
      { language: 'EN', date: '2026-04-11', force: true },
      {
        em: { getConnection: () => conn } as unknown as Parameters<typeof reindexHsCodes>[1]['em'],
        client,
        embedFn,
        embeddingModelOverride: 'fake-test',
      },
    )

    expect(rows.size).toBe(3)
    expect(forced.inserted).toBe(3)
    expect(forced.skipped).toBe(0)
  })
})
