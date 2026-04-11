/**
 * Unit tests for lib/hs-code-search.ts (OPE-68).
 *
 * Uses vitest — matches the rest of the repo after the #44 Jest→Vitest
 * migration.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import type {
  FlattenedNomenclatureEntry,
  IsztarCodesResponse,
  IsztarMeasuresResponse,
} from '../isztar-client'
import { IsztarClient } from '../isztar-client'

// ---------------------------------------------------------------------------
// Mock ai-provider to avoid env var checks
// ---------------------------------------------------------------------------

vi.mock('../../../../lib/ai-provider', () => ({
  getRerankingModel: () => ({ client: {}, model: 'test/reranker-model' }),
}))

// ---------------------------------------------------------------------------
// Mock generateStructured — replaces the old `ai` SDK's generateObject.
// ---------------------------------------------------------------------------

const mockGenerateStructured = vi.fn()
vi.mock('../../../../lib/ai/structured-output', () => ({
  generateStructured: (...args: unknown[]) => mockGenerateStructured(...args),
}))

// Import after mocks are set up
import {
  buildQueryText,
  suggestHsCodes,
  type HsCodeSearchOpts,
} from '../hs-code-search'

// ---------------------------------------------------------------------------
// Shared fakes
// ---------------------------------------------------------------------------

type StoredRow = {
  code: string
  description: string
  path_descriptions: string[]
  chapter: string
  heading: string
  language: string
  source_date: string
  embedding_model: string
  embedding: number[]
}

/**
 * Map-backed fake of `em.getConnection()` that knows how to answer the
 * single SELECT the hs-code-search uses: cosine similarity ordered ASC.
 * We compute "distance" as `1 - dot(query, row)` for normalized vectors —
 * a cheap stand-in for the real pgvector `<=>` operator.
 */
function createFakeConn(rows: StoredRow[]) {
  const conn = {
    async execute<T = unknown>(sql: string, params?: unknown[]): Promise<T> {
      const normalized = sql.replace(/\s+/g, ' ').trim().toLowerCase()

      if (normalized.startsWith('select "code", "description"')) {
        const vecLiteral = params![0] as string
        const language = params![1] as string
        // Last param is always the limit.
        const limit = params![params!.length - 1] as number

        const queryVec = parseVectorLiteral(vecLiteral)
        const results = rows
          .filter((r) => r.language === language)
          .map((r) => ({
            code: r.code,
            description: r.description,
            path_descriptions: r.path_descriptions,
            distance: cosineDistance(queryVec, r.embedding),
          }))
          .sort((a, b) => a.distance - b.distance)
          .slice(0, limit)
        return results as unknown as T
      }

      throw new Error(`fake conn: unknown SQL: ${normalized}`)
    },
  }
  return { conn, rows }
}

function parseVectorLiteral(literal: string): number[] {
  return literal.slice(1, -1).split(',').map(Number)
}

function cosineDistance(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  if (denom === 0) return 1
  return 1 - dot / denom
}

/**
 * Deterministic embedder: spreads codepoints across the full vector so that
 * two texts with different content produce non-collinear vectors (cosine
 * distance > 0). A single-dimension embedder collapses all texts onto the
 * same ray and makes the threshold test vacuous.
 */
function hashToVector(text: string, dim: number): number[] {
  const vec = new Array<number>(dim).fill(0)
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    vec[code % dim] += 1
    vec[(code * 31) % dim] += 0.5
  }
  // Normalize to unit length so cosine distance is stable.
  let norm = 0
  for (const v of vec) norm += v * v
  norm = Math.sqrt(norm)
  if (norm > 0) for (let i = 0; i < dim; i++) vec[i] /= norm
  return vec
}

function createFakeEmbedder(dim = 768) {
  return {
    async embedBatch(texts: string[]): Promise<number[][]> {
      return texts.map((t) => hashToVector(t, dim))
    },
  }
}

/** Builds a stored row with a deterministic embedding matching the description. */
function makeRow(
  code: string,
  description: string,
  language: 'EN' | 'PL' = 'EN',
  dim = 768,
): StoredRow {
  const vec = hashToVector(description, dim)
  return {
    code,
    description,
    path_descriptions: ['Section', description],
    chapter: code.slice(0, 2),
    heading: code.slice(0, 4),
    language,
    source_date: '2026-04-11',
    embedding_model: 'fake-test',
    embedding: vec,
  }
}

/** Builds a fake IsztarClient that returns canned pages and measures. */
function createFakeClient(
  pages: IsztarCodesResponse[],
  measuresByCode: Record<string, IsztarMeasuresResponse>,
): IsztarClient {
  const client = Object.create(IsztarClient.prototype) as IsztarClient
  Object.defineProperty(client, 'iterateGoodsNomenclaturePages', {
    value: async function* () {
      for (let i = 0; i < pages.length; i++) {
        yield { page: i + 1, tree: pages[i] }
      }
    },
  })
  Object.defineProperty(client, 'getMeasures', {
    value: async (code: string) => {
      const padded = code.padEnd(10, '0')
      if (measuresByCode[padded]) return measuresByCode[padded]
      throw new Error(`no measures fixture for ${padded}`)
    },
  })
  return client
}

// Generic measures fixture — one tariff measure with a duty rate.
function measuresWithRate(code: string, duty: string): IsztarMeasuresResponse {
  return {
    nomenclature: { code, description: `Item ${code}` },
    tariffMeasures: [
      {
        country: { code: '1011', description: 'Erga omnes', group: true },
        description: 'Third country duty',
        dutyAmount: duty,
      },
    ],
  }
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TREE_FIXTURE: IsztarCodesResponse = {
  description: 'Section XVII - Vehicles',
  subgroup: [
    {
      description: 'Chapter 87 - Motor vehicles',
      code: '87',
      subgroup: [
        { code: '8703230000', description: 'Passenger cars 1.5L-3.0L diesel' },
        { code: '8703240000', description: 'Passenger cars > 3.0L diesel' },
        { code: '8703900000', description: 'Other vehicles' },
      ],
    },
  ],
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  mockGenerateStructured.mockReset()
})

describe('buildQueryText', () => {
  it('returns English only when Polish is missing', () => {
    expect(buildQueryText('Used diesel car')).toBe('Used diesel car')
  })

  it('concatenates EN and PL when both differ', () => {
    expect(buildQueryText('Used diesel car', 'Używany samochód diesel')).toBe(
      'Used diesel car — Używany samochód diesel',
    )
  })

  it('collapses duplicate descriptions', () => {
    expect(buildQueryText('Widget', 'Widget')).toBe('Widget')
  })

  it('trims whitespace on both sides', () => {
    expect(buildQueryText('  widget  ', '  gadżet  ')).toBe('widget — gadżet')
  })
})

describe('suggestHsCodes — vector branch', () => {
  it('uses the vector index when it has a close match and skips tree walk', async () => {
    const rows = [
      makeRow('8703230000', 'Passenger cars 1.5L-3.0L diesel'),
      makeRow('8703240000', 'Passenger cars > 3.0L diesel'),
    ]
    const { conn } = createFakeConn(rows)
    const client = createFakeClient([], {
      '8703230000': measuresWithRate('8703230000', '10.00%'),
    })

    // Reranker returns one suggestion.
    mockGenerateStructured.mockResolvedValueOnce({
      object: {
        suggestions: [
          {
            code: '8703230000',
            description: 'Passenger cars 1.5L-3.0L diesel',
            confidence: 'high',
            reasoning: 'Matches diesel 2.0L description',
          },
        ],
      },
    })

    const result = await suggestHsCodes(
      'Passenger cars 1.5L-3.0L diesel',
      undefined,
      {
        em: { getConnection: () => conn } as unknown as HsCodeSearchOpts['em'],
        client,
        embedder: createFakeEmbedder(),
        language: 'EN',
        vectorDistanceThreshold: 0.5,
        topK: 5,
      },
    )

    expect(result).toHaveLength(1)
    expect(result[0].code).toBe('8703230000')
    expect(result[0].source).toBe('vector')
    expect(result[0].dutyRate).toBe('10.00%')
    // The reranker was called exactly once — no tree-walk chapter pick.
    expect(mockGenerateStructured).toHaveBeenCalledTimes(1)
  })

  it('falls back to tree walk when vector index is empty', async () => {
    const { conn } = createFakeConn([]) // empty index
    const client = createFakeClient([TREE_FIXTURE], {
      '8703230000': measuresWithRate('8703230000', '10.00%'),
    })

    // First call = chapter pick, second = reranker
    mockGenerateStructured
      .mockResolvedValueOnce({ object: { chapter: '87', reasoning: 'Vehicles' } })
      .mockResolvedValueOnce({
        object: {
          suggestions: [
            {
              code: '8703230000',
              description: 'Passenger cars 1.5L-3.0L diesel',
              confidence: 'medium',
              reasoning: 'Best match from chapter 87',
            },
          ],
        },
      })

    const result = await suggestHsCodes('Used diesel car', undefined, {
      em: { getConnection: () => conn } as unknown as HsCodeSearchOpts['em'],
      client,
      embedder: createFakeEmbedder(),
      language: 'EN',
      topK: 5,
    })

    expect(result).toHaveLength(1)
    expect(result[0].source).toBe('tree-walk')
    expect(result[0].code).toBe('8703230000')
    expect(mockGenerateStructured).toHaveBeenCalledTimes(2)
  })

  it('falls back to tree walk when top distance exceeds threshold', async () => {
    // Rows are present but with descriptions that produce very different
    // embeddings from the query, pushing the top distance above 0.01.
    const rows = [
      makeRow('9999999999', 'Unrelated widget XYZ'),
      makeRow('9999888888', 'Another unrelated thing'),
    ]
    const { conn } = createFakeConn(rows)
    const client = createFakeClient([TREE_FIXTURE], {
      '8703230000': measuresWithRate('8703230000', '10.00%'),
    })

    mockGenerateStructured
      .mockResolvedValueOnce({ object: { chapter: '87', reasoning: 'Vehicles' } })
      .mockResolvedValueOnce({
        object: {
          suggestions: [
            {
              code: '8703230000',
              description: 'Passenger cars 1.5L-3.0L diesel',
              confidence: 'medium',
              reasoning: 'Chapter 87 best fit',
            },
          ],
        },
      })

    const result = await suggestHsCodes('Used diesel car', undefined, {
      em: { getConnection: () => conn } as unknown as HsCodeSearchOpts['em'],
      client,
      embedder: createFakeEmbedder(),
      language: 'EN',
      // Very strict threshold forces fallback even when rows exist.
      vectorDistanceThreshold: 0.0000001,
      topK: 5,
    })

    expect(result).toHaveLength(1)
    expect(result[0].source).toBe('tree-walk')
  })
})

describe('suggestHsCodes — reranker degradation', () => {
  it('returns raw candidates with low confidence when reranker throws', async () => {
    const rows = [
      makeRow('8703230000', 'Passenger cars 1.5L-3.0L diesel'),
      makeRow('8703240000', 'Passenger cars > 3.0L diesel'),
    ]
    const { conn } = createFakeConn(rows)
    const client = createFakeClient([], {
      '8703230000': measuresWithRate('8703230000', '10.00%'),
      '8703240000': measuresWithRate('8703240000', '10.00%'),
    })

    mockGenerateStructured.mockRejectedValueOnce(new Error('LLM timeout'))

    const result = await suggestHsCodes(
      'Passenger cars 1.5L-3.0L diesel',
      undefined,
      {
        em: { getConnection: () => conn } as unknown as HsCodeSearchOpts['em'],
        client,
        embedder: createFakeEmbedder(),
        language: 'EN',
        vectorDistanceThreshold: 0.5,
        topK: 5,
        logger: { log: () => undefined, error: () => undefined },
      },
    )

    expect(result.length).toBeGreaterThan(0)
    expect(result.every((r) => r.confidence === 'low')).toBe(true)
    expect(result.every((r) => r.reasoning.includes('Reranker unavailable'))).toBe(true)
  })
})

describe('suggestHsCodes — enrichment resilience', () => {
  it('returns suggestions without dutyRate when getMeasures fails per-code', async () => {
    const rows = [makeRow('8703230000', 'Passenger cars 1.5L-3.0L diesel')]
    const { conn } = createFakeConn(rows)

    // Client's getMeasures throws for this code (no fixture).
    const client = createFakeClient([], {})

    mockGenerateStructured.mockResolvedValueOnce({
      object: {
        suggestions: [
          {
            code: '8703230000',
            description: 'Passenger cars 1.5L-3.0L diesel',
            confidence: 'high',
            reasoning: 'Match',
          },
        ],
      },
    })

    const result = await suggestHsCodes(
      'Passenger cars 1.5L-3.0L diesel',
      undefined,
      {
        em: { getConnection: () => conn } as unknown as HsCodeSearchOpts['em'],
        client,
        embedder: createFakeEmbedder(),
        language: 'EN',
        vectorDistanceThreshold: 0.5,
        topK: 5,
        logger: { log: () => undefined, error: () => undefined },
      },
    )

    expect(result).toHaveLength(1)
    expect(result[0].code).toBe('8703230000')
    expect(result[0].dutyRate).toBeUndefined()
    expect(result[0].measures).toBeUndefined()
  })
})

describe('suggestHsCodes — cold start', () => {
  it('returns an empty array when neither branch finds anything', async () => {
    const { conn } = createFakeConn([])
    const client = createFakeClient([], {})

    // Chapter pick returns nothing usable — simulate LLM failure.
    mockGenerateStructured.mockRejectedValueOnce(new Error('LLM down'))

    const result = await suggestHsCodes('Random widget', undefined, {
      em: { getConnection: () => conn } as unknown as HsCodeSearchOpts['em'],
      client,
      embedder: createFakeEmbedder(),
      language: 'EN',
      logger: { log: () => undefined, error: () => undefined },
    })

    expect(result).toEqual([])
  })

  it('returns [] when item description is empty', async () => {
    const { conn } = createFakeConn([])
    const client = createFakeClient([], {})

    const result = await suggestHsCodes('', undefined, {
      em: { getConnection: () => conn } as unknown as HsCodeSearchOpts['em'],
      client,
      embedder: createFakeEmbedder(),
      logger: { log: () => undefined, error: () => undefined },
    })

    expect(result).toEqual([])
  })
})
