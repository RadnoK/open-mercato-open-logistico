/**
 * Hybrid HS code search for customs clearance (OPE-68).
 *
 * Flow:
 *   1. Embed the item description (EN + PL concatenated) and run a cosine
 *      similarity query against `customs_clearance_hs_code_index` (populated
 *      by OPE-90). Returns up to `topK` vector candidates.
 *   2. Fall back to the legacy LLM "tree walk" when the vector branch is
 *      unusable — either the index is empty for the requested language, the
 *      top distance is above `vectorDistanceThreshold` (no good semantic
 *      match), or the DB query itself fails. Tree walk: LLM picks a 2-digit
 *      chapter → `getGoodsNomenclatureCodes` → `flattenNomenclatureTree` →
 *      filter leaves under that chapter.
 *   3. Pass the top `topK` candidates through an LLM reranker that picks the
 *      top 5 with `confidence` and `reasoning`.
 *   4. Enrich each ranked candidate with `getMeasures()` (duty rates). Per-
 *      code failures are isolated — one missing measure doesn't break the
 *      whole result.
 *
 * Design rules:
 *   - DI-free. All deps come via `opts` so the API route (OPE-69) can resolve
 *     them from its own DI container and pass them in, and unit tests can
 *     substitute fakes without touching a container.
 *   - Cold-start safe. When neither branch finds anything, return `[]`. The
 *     caller decides how to present "no suggestions" to the agent.
 *   - Graceful degradation. Any single branch failure logs and moves on; the
 *     function throws only for programmer-error conditions (missing deps).
 */

import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import { getRerankingModel } from '../../../lib/ai-provider'
import { generateStructured } from '../../../lib/ai/structured-output'
import {
  IsztarClient,
  flattenNomenclatureTree,
  type IsztarLanguage,
  type IsztarTariffMeasure,
} from './isztar-client'

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface HsCodeSuggestion {
  /** 10-digit padded ISZTAR4 code. */
  code: string
  description: string
  confidence: 'high' | 'medium' | 'low'
  reasoning: string
  dutyRate?: string
  measures?: IsztarTariffMeasure[]
  /** Debug: which branch surfaced this candidate. */
  source: 'vector' | 'tree-walk'
}

export interface HsCodeSearchOpts {
  em: Pick<EntityManager, 'getConnection'>
  client: IsztarClient
  embedder: { embedBatch(texts: string[]): Promise<number[][]> }
  language?: IsztarLanguage
  /** Cosine distance above which the vector branch is considered "no match". */
  vectorDistanceThreshold?: number
  /** How many candidates to feed to the reranker. */
  topK?: number
  /** Override for the snapshot date filter. Defaults to "latest per language". */
  sourceDate?: string
  /**
   * Override for the embedding model filter. Leave undefined to match any
   * model present in the table — useful in tests and during model rollouts.
   */
  embeddingModel?: string
  logger?: {
    log: (msg: string) => void
    error: (msg: string, err?: unknown) => void
  }
}

const DEFAULT_VECTOR_DISTANCE_THRESHOLD = 0.45
const DEFAULT_TOP_K = 20
const FINAL_TOP_N = 5

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface Candidate {
  code: string
  description: string
  path: string[]
  /** Cosine distance (lower is better) for vector candidates; undefined for tree-walk. */
  distance?: number
  source: 'vector' | 'tree-walk'
}

interface RerankedCandidate {
  code: string
  description: string
  confidence: 'high' | 'medium' | 'low'
  reasoning: string
}

// ---------------------------------------------------------------------------
// Reranker LLM schema (local — the validators.ts `hsCodeSuggestionSchema` has
// a looser shape than what we need for structured LLM output).
// ---------------------------------------------------------------------------

const rerankerOutputSchema = z.object({
  suggestions: z
    .array(
      z.object({
        code: z.string(),
        description: z.string(),
        confidence: z.enum(['high', 'medium', 'low']),
        reasoning: z.string(),
      }),
    )
    .max(FINAL_TOP_N),
})

const chapterPickSchema = z.object({
  chapter: z
    .string()
    .regex(/^\d{2}$/, 'chapter must be a 2-digit string (ISZTAR4 chapter code)'),
  reasoning: z.string(),
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function defaultLogger(): NonNullable<HsCodeSearchOpts['logger']> {
  return {
    log: (msg: string) => {
      // eslint-disable-next-line no-console
      console.log(`[customs_clearance:hs-code-search] ${msg}`)
    },
    error: (msg: string, err?: unknown) => {
      // eslint-disable-next-line no-console
      console.error(`[customs_clearance:hs-code-search] ${msg}`, err)
    },
  }
}

/**
 * Concatenate the English and Polish descriptions into a single query text.
 * Duplicated descriptions are collapsed so we don't dilute the embedding
 * signal when the agent typed the same text twice.
 */
export function buildQueryText(en: string, pl?: string): string {
  const enTrim = en.trim()
  const plTrim = pl?.trim() ?? ''
  if (!plTrim || plTrim === enTrim) return enTrim
  return `${enTrim} — ${plTrim}`
}

/** pgvector literal format: `[0.1,0.2,...]`. Mirrors `hs-code-indexer.ts`. */
function toVectorLiteral(vec: number[]): string {
  return `[${vec.join(',')}]`
}

// ---------------------------------------------------------------------------
// Stage 1 — Vector search
// ---------------------------------------------------------------------------

interface VectorRow {
  code: string
  description: string
  path_descriptions: unknown
  distance: string | number
}

async function vectorSearch(
  queryText: string,
  opts: HsCodeSearchOpts,
  logger: NonNullable<HsCodeSearchOpts['logger']>,
): Promise<Candidate[]> {
  const topK = opts.topK ?? DEFAULT_TOP_K
  const language = opts.language ?? 'EN'

  let embedding: number[]
  try {
    const [first] = await opts.embedder.embedBatch([queryText])
    if (!first) {
      logger.log('vector: embedder returned no vectors')
      return []
    }
    embedding = first
  } catch (err) {
    logger.error('vector: embedding call failed', err)
    return []
  }

  const vecLiteral = toVectorLiteral(embedding)
  const conn = opts.em.getConnection()

  try {
    const params: unknown[] = [vecLiteral, language]
    let sql =
      `select "code", "description", "path_descriptions", ` +
      `("embedding" <=> ?::vector) as "distance" ` +
      `from "customs_clearance_hs_code_index" ` +
      `where "language" = ?`
    if (opts.sourceDate) {
      sql += ` and "source_date" = ?`
      params.push(opts.sourceDate)
    }
    if (opts.embeddingModel) {
      sql += ` and "embedding_model" = ?`
      params.push(opts.embeddingModel)
    }
    sql += ` order by "distance" asc limit ?`
    params.push(topK)

    const rows = await conn.execute<VectorRow[]>(sql, params)
    return rows.map((row) => ({
      code: row.code,
      description: row.description,
      path: Array.isArray(row.path_descriptions)
        ? (row.path_descriptions as string[])
        : [],
      distance: typeof row.distance === 'string' ? Number(row.distance) : row.distance,
      source: 'vector' as const,
    }))
  } catch (err) {
    logger.error('vector: similarity query failed', err)
    return []
  }
}

// ---------------------------------------------------------------------------
// Stage 2 — Legacy LLM tree walk fallback
// ---------------------------------------------------------------------------

const CHAPTER_PICK_SYSTEM = `You are a customs tariff expert. Given a product description, pick the single most likely 2-digit ISZTAR4 chapter code (01–99) that this product belongs to. Respond with the chapter code as a zero-padded 2-digit string and a short reasoning.`

async function pickChapter(
  queryText: string,
  logger: NonNullable<HsCodeSearchOpts['logger']>,
): Promise<string | null> {
  try {
    const result = await generateStructured({
      model: getRerankingModel(),
      schema: chapterPickSchema,
      schemaName: 'hs_chapter_pick',
      system: CHAPTER_PICK_SYSTEM,
      prompt: `Product description: ${queryText}\n\nReturn the 2-digit chapter code most likely to contain this product.`,
    })
    return result.object.chapter
  } catch (err) {
    logger.error('tree-walk: chapter pick failed', err)
    return null
  }
}

async function treeWalk(
  queryText: string,
  opts: HsCodeSearchOpts,
  logger: NonNullable<HsCodeSearchOpts['logger']>,
): Promise<Candidate[]> {
  const chapter = await pickChapter(queryText, logger)
  if (!chapter) return []

  const language = opts.language ?? 'EN'
  const topK = opts.topK ?? DEFAULT_TOP_K

  // ISZTAR4 pages are organized by section, not by chapter — we walk pages
  // until we find leaves whose heading starts with the chapter digits, then
  // stop. With `topK` around 20 this converges in 1–2 pages for most products.
  const collected: Candidate[] = []
  try {
    for await (const { tree } of opts.client.iterateGoodsNomenclaturePages(
      language,
      opts.sourceDate,
    )) {
      const leaves = flattenNomenclatureTree(tree, { leavesOnly: true })
      for (const leaf of leaves) {
        if (leaf.chapter !== chapter) continue
        collected.push({
          code: leaf.code,
          description: leaf.description,
          path: leaf.path,
          source: 'tree-walk',
        })
        if (collected.length >= topK) break
      }
      if (collected.length >= topK) break
    }
  } catch (err) {
    logger.error('tree-walk: page iteration failed', err)
  }
  return collected
}

// ---------------------------------------------------------------------------
// Stage 3 — LLM reranker
// ---------------------------------------------------------------------------

const RERANKER_SYSTEM = `You are a customs tariff expert. Given a product description and a list of candidate HS tariff codes from ISZTAR4, pick the top ${FINAL_TOP_N} codes that best match the product. For each pick, assign a confidence (high/medium/low) and a short reasoning explaining why it fits (or why it's a best-effort guess). Prefer specific codes over generic "Other" catch-alls unless the generic code is genuinely the best fit.`

function formatCandidateForPrompt(c: Candidate, idx: number): string {
  const pathStr = c.path.length > 0 ? ` (${c.path.join(' > ')})` : ''
  return `${idx + 1}. ${c.code} — ${c.description}${pathStr}`
}

async function rerankWithLlm(
  candidates: Candidate[],
  itemDescription: string,
  itemDescriptionPl: string | undefined,
  logger: NonNullable<HsCodeSearchOpts['logger']>,
): Promise<RerankedCandidate[]> {
  if (candidates.length === 0) return []

  const candidateLines = candidates.map(formatCandidateForPrompt).join('\n')
  const plLine = itemDescriptionPl ? `\nPolish: ${itemDescriptionPl}` : ''
  const prompt =
    `Product description: ${itemDescription}${plLine}\n\n` +
    `Candidate HS codes:\n${candidateLines}\n\n` +
    `Pick the top ${FINAL_TOP_N} most relevant codes.`

  try {
    const result = await generateStructured({
      model: getRerankingModel(),
      schema: rerankerOutputSchema,
      schemaName: 'hs_rerank',
      system: RERANKER_SYSTEM,
      prompt,
    })
    return result.object.suggestions
  } catch (err) {
    logger.error('rerank: LLM call failed, falling back to top candidates', err)
    // Return the first FINAL_TOP_N candidates with a low confidence so the
    // caller still shows something. The reasoning makes the degraded state
    // obvious.
    return candidates.slice(0, FINAL_TOP_N).map((c) => ({
      code: c.code,
      description: c.description,
      confidence: 'low' as const,
      reasoning: 'Reranker unavailable — showing raw candidate without LLM ranking.',
    }))
  }
}

// ---------------------------------------------------------------------------
// Stage 4 — Enrich with ISZTAR4 measures
// ---------------------------------------------------------------------------

function extractDutyRate(measures?: IsztarTariffMeasure[]): string | undefined {
  if (!measures || measures.length === 0) return undefined
  // Prefer an erga-omnes (code "1011") third-country duty, fall back to the
  // first measure with a dutyAmount. Keeps the label short for UI display.
  const ergaOmnes = measures.find((m) => m.country?.code === '1011' && m.dutyAmount)
  if (ergaOmnes?.dutyAmount) return ergaOmnes.dutyAmount
  const anyDuty = measures.find((m) => m.dutyAmount)
  return anyDuty?.dutyAmount
}

async function enrichWithMeasures(
  reranked: RerankedCandidate[],
  source: 'vector' | 'tree-walk',
  client: IsztarClient,
  language: IsztarLanguage,
  logger: NonNullable<HsCodeSearchOpts['logger']>,
): Promise<HsCodeSuggestion[]> {
  const settled = await Promise.all(
    reranked.map(async (item): Promise<HsCodeSuggestion> => {
      try {
        const measuresResponse = await client.getMeasures(item.code, language)
        return {
          code: item.code,
          description: item.description,
          confidence: item.confidence,
          reasoning: item.reasoning,
          dutyRate: extractDutyRate(measuresResponse.tariffMeasures),
          measures: measuresResponse.tariffMeasures,
          source,
        }
      } catch (err) {
        logger.error(`enrich: getMeasures(${item.code}) failed`, err)
        return {
          code: item.code,
          description: item.description,
          confidence: item.confidence,
          reasoning: item.reasoning,
          source,
        }
      }
    }),
  )
  return settled
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Returns up to 5 ranked HS code suggestions for an item description. See
 * the file-level docstring for the full flow and degradation rules.
 *
 * Always resolves to an array — never throws for data-shape issues or
 * external API failures. Only throws if `opts.em`/`opts.client`/`opts.embedder`
 * are missing (programmer error).
 */
export async function suggestHsCodes(
  itemDescription: string,
  itemDescriptionPl?: string,
  opts?: HsCodeSearchOpts,
): Promise<HsCodeSuggestion[]> {
  if (!opts?.em || !opts?.client || !opts?.embedder) {
    throw new Error(
      'suggestHsCodes: opts.em, opts.client, and opts.embedder are required',
    )
  }

  const logger = opts.logger ?? defaultLogger()
  const language = opts.language ?? 'EN'
  const threshold = opts.vectorDistanceThreshold ?? DEFAULT_VECTOR_DISTANCE_THRESHOLD
  const queryText = buildQueryText(itemDescription, itemDescriptionPl)

  if (!queryText) {
    logger.log('skip: empty query text')
    return []
  }

  // Stage 1 — vector
  const vectorCandidates = await vectorSearch(queryText, opts, logger)
  const topDistance = vectorCandidates[0]?.distance
  const vectorIsUsable =
    vectorCandidates.length > 0 && typeof topDistance === 'number' && topDistance <= threshold

  logger.log(
    `vector: ${vectorCandidates.length} candidates, top distance=${topDistance ?? 'n/a'}, usable=${vectorIsUsable}`,
  )

  let candidates: Candidate[]
  let source: 'vector' | 'tree-walk'
  if (vectorIsUsable) {
    candidates = vectorCandidates
    source = 'vector'
  } else {
    // Stage 2 — fallback tree walk
    logger.log('falling back to LLM tree walk')
    candidates = await treeWalk(queryText, opts, logger)
    source = 'tree-walk'
    if (candidates.length === 0) {
      logger.log('tree-walk: no candidates found, returning empty result')
      return []
    }
  }

  // Stage 3 — rerank
  const reranked = await rerankWithLlm(
    candidates,
    itemDescription,
    itemDescriptionPl,
    logger,
  )
  if (reranked.length === 0) return []

  // Stage 4 — enrich
  return enrichWithMeasures(reranked, source, opts.client, language, logger)
}
