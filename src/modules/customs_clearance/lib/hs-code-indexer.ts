/**
 * Core ingest logic for the HS code vector index.
 *
 * Split out from the worker so the bootstrap script and the unit tests can
 * invoke `reindexHsCodes(...)` directly with fake DB and fake embedder
 * implementations.
 */

import type { EntityManager } from '@mikro-orm/postgresql'
import {
  IsztarClient,
  flattenNomenclatureTree,
  type FlattenedNomenclatureEntry,
  type IsztarCache,
  type IsztarLanguage,
} from './isztar-client'
import {
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DIMENSIONS,
  embedBatch,
  type EmbedBatchOptions,
} from './embedding-provider'

export const HS_CODE_INDEX_QUEUE = 'customs-clearance-index'
const SNAPSHOTS_TO_KEEP = 2
const PROGRESS_LOG_INTERVAL = 500

export interface ReindexPayload {
  language?: IsztarLanguage
  date?: string
  force?: boolean
}

export interface ReindexDeps {
  em: Pick<EntityManager, 'getConnection'>
  cache?: IsztarCache
  client?: IsztarClient
  embedFn?: EmbedBatchOptions['embedFn']
  embeddingModelOverride?: string
  logger?: {
    log: (msg: string) => void
    error: (msg: string, err?: unknown) => void
  }
  now?: () => Date
}

export interface ReindexResult {
  language: IsztarLanguage
  sourceDate: string
  embeddingModel: string
  inserted: number
  skipped: number
  total: number
  retentionDeleted: number
  elapsedMs: number
}

/**
 * Build the embedding input string for a leaf entry. The ancestor path is
 * joined with ` > ` to preserve hierarchical context — embeddings produced
 * from just the leaf description are too ambiguous (many chapters have
 * generically-named leaves like "Other").
 */
export function toEmbedText(entry: FlattenedNomenclatureEntry): string {
  const pathStr = entry.path.join(' > ')
  return pathStr ? `${pathStr} — ${entry.description}` : entry.description
}

/**
 * Deduplicate flattened entries by 10-digit code. The ISZTAR4 tree sometimes
 * repeats the same leaf across pages (happens when the same section appears
 * in multiple nomenclature chapters); keep the first occurrence so the path
 * context stays stable.
 */
export function dedupeByCode(
  entries: FlattenedNomenclatureEntry[],
): FlattenedNomenclatureEntry[] {
  const seen = new Set<string>()
  const out: FlattenedNomenclatureEntry[] = []
  for (const e of entries) {
    if (seen.has(e.code)) continue
    seen.add(e.code)
    out.push(e)
  }
  return out
}

/**
 * Format a number[] as a pgvector literal (`[0.1,0.2,...]`). Values are kept
 * at full precision — ~6 significant digits are enough for cosine retrieval,
 * but passing the raw number preserves whatever precision the provider
 * actually returned.
 */
function toVectorLiteral(vec: number[]): string {
  return `[${vec.join(',')}]`
}

function defaultLogger(): NonNullable<ReindexDeps['logger']> {
  return {
    log: (msg: string) => {
      // eslint-disable-next-line no-console
      console.log(`[customs_clearance:reindex-hs-codes] ${msg}`)
    },
    error: (msg: string, err?: unknown) => {
      // eslint-disable-next-line no-console
      console.error(`[customs_clearance:reindex-hs-codes] ${msg}`, err)
    },
  }
}

function resolveDate(now?: () => Date): string {
  const d = now?.() ?? new Date()
  const yyyy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Core reindex routine. Idempotent: running twice with identical inputs is a
 * no-op unless `payload.force === true`.
 */
export async function reindexHsCodes(
  payload: ReindexPayload,
  deps: ReindexDeps,
): Promise<ReindexResult> {
  const start = Date.now()
  const logger = deps.logger ?? defaultLogger()
  const language: IsztarLanguage = payload.language ?? 'EN'
  const sourceDate = payload.date ?? resolveDate(deps.now)
  const force = payload.force === true

  const client =
    deps.client ??
    new IsztarClient({ cache: deps.cache, now: deps.now })

  // 1. Walk ISZTAR4 pages → flat list of leaves
  logger.log(`starting ingest language=${language} date=${sourceDate} force=${force}`)
  const allEntries: FlattenedNomenclatureEntry[] = []
  for await (const { tree } of client.iterateGoodsNomenclaturePages(language, sourceDate)) {
    const leaves = flattenNomenclatureTree(tree, { leavesOnly: true })
    allEntries.push(...leaves)
  }
  const entries = dedupeByCode(allEntries)
  logger.log(`fetched ${allEntries.length} entries, ${entries.length} unique after dedupe`)

  if (entries.length === 0) {
    return {
      language,
      sourceDate,
      embeddingModel: deps.embeddingModelOverride ?? 'unknown',
      inserted: 0,
      skipped: 0,
      total: 0,
      retentionDeleted: 0,
      elapsedMs: Date.now() - start,
    }
  }

  const conn = deps.em.getConnection()

  // 2. Determine which codes are already indexed for this snapshot. We skip
  //    entries whose (code, language, source_date, embedding_model) already
  //    match unless force=true. Model change forces re-embed.
  //    We need the effective model id BEFORE we can compute skips — but the
  //    "fake" provider in tests uses `embedFn`, so we resolve the model name
  //    from the first batch response. Quick path: embed a single-item batch
  //    first to discover the model, then run the full ingest.
  const firstBatch = await embedBatch([toEmbedText(entries[0])], { embedFn: deps.embedFn })
  const embeddingModel = deps.embeddingModelOverride ?? firstBatch.model
  logger.log(`embedding model=${embeddingModel}, dim=${EMBEDDING_DIMENSIONS}`)

  let existing: Set<string>
  if (force) {
    existing = new Set()
  } else {
    const rows = await conn.execute<{ code: string }[]>(
      `select "code" from "customs_clearance_hs_code_index" ` +
        `where "language" = ? and "source_date" = ? and "embedding_model" = ?`,
      [language, sourceDate, embeddingModel],
    )
    existing = new Set(rows.map((r) => r.code))
  }

  // Partition entries into (already indexed) and (to embed). Preserve the
  // already-computed first-batch embedding so we don't pay for it twice.
  const toIngest: FlattenedNomenclatureEntry[] = []
  const toIngestEmbeddings: number[][] = []
  if (!existing.has(entries[0].code)) {
    toIngest.push(entries[0])
    toIngestEmbeddings.push(firstBatch.embeddings[0])
  }
  const pending: FlattenedNomenclatureEntry[] = []
  let skipped = existing.has(entries[0].code) ? 1 : 0
  for (let i = 1; i < entries.length; i++) {
    const entry = entries[i]
    if (existing.has(entry.code)) {
      skipped++
      continue
    }
    pending.push(entry)
  }

  logger.log(`to embed: ${pending.length + toIngest.length} (${skipped} skipped)`)

  // 3. Embed pending entries in batches of 96
  for (let i = 0; i < pending.length; i += EMBEDDING_BATCH_SIZE) {
    const chunk = pending.slice(i, i + EMBEDDING_BATCH_SIZE)
    const texts = chunk.map(toEmbedText)
    const batchResult = await embedBatch(texts, { embedFn: deps.embedFn })
    for (let j = 0; j < chunk.length; j++) {
      toIngest.push(chunk[j])
      toIngestEmbeddings.push(batchResult.embeddings[j])
    }
  }

  // 4. Upsert rows. We use ON CONFLICT so a concurrent force re-run converges.
  let inserted = 0
  for (let i = 0; i < toIngest.length; i++) {
    const entry = toIngest[i]
    const embedding = toIngestEmbeddings[i]
    const vecLiteral = toVectorLiteral(embedding)

    await conn.execute(
      `insert into "customs_clearance_hs_code_index" ` +
        `("code", "chapter", "heading", "description", "path_descriptions", ` +
        `"language", "embedding", "embedding_model", "source_date", "indexed_at") ` +
        `values (?, ?, ?, ?, ?::jsonb, ?, ?::vector, ?, ?, now()) ` +
        `on conflict ("code", "language", "source_date") do update set ` +
        `"description" = excluded."description", ` +
        `"path_descriptions" = excluded."path_descriptions", ` +
        `"chapter" = excluded."chapter", ` +
        `"heading" = excluded."heading", ` +
        `"embedding" = excluded."embedding", ` +
        `"embedding_model" = excluded."embedding_model", ` +
        `"indexed_at" = now()`,
      [
        entry.code,
        entry.chapter,
        entry.heading,
        entry.description,
        JSON.stringify(entry.path),
        language,
        vecLiteral,
        embeddingModel,
        sourceDate,
      ],
    )
    inserted++

    if (inserted % PROGRESS_LOG_INTERVAL === 0) {
      logger.log(`upserted ${inserted}/${toIngest.length}`)
    }
  }

  logger.log(`upsert complete: inserted=${inserted} skipped=${skipped}`)

  // 5. Retention — keep the latest N source_date snapshots per language.
  const retentionDeleted = await pruneOldSnapshots(conn, language, logger)

  return {
    language,
    sourceDate,
    embeddingModel,
    inserted,
    skipped,
    total: entries.length,
    retentionDeleted,
    elapsedMs: Date.now() - start,
  }
}

async function pruneOldSnapshots(
  conn: ReturnType<EntityManager['getConnection']>,
  language: IsztarLanguage,
  logger: NonNullable<ReindexDeps['logger']>,
): Promise<number> {
  const snapshots = await conn.execute<{ source_date: string }[]>(
    `select distinct "source_date" from "customs_clearance_hs_code_index" ` +
      `where "language" = ? order by "source_date" desc`,
    [language],
  )
  if (snapshots.length <= SNAPSHOTS_TO_KEEP) return 0
  const toDrop = snapshots.slice(SNAPSHOTS_TO_KEEP).map((r) => r.source_date)
  const result = await conn.execute<{ affectedRows?: number }>(
    `delete from "customs_clearance_hs_code_index" ` +
      `where "language" = ? and "source_date" = any(?)`,
    [language, toDrop],
  )
  const affected = typeof result === 'object' && result !== null && 'affectedRows' in result
    ? (result.affectedRows as number | undefined) ?? toDrop.length
    : toDrop.length
  logger.log(`retention: dropped ${affected} rows from ${toDrop.length} old snapshots`)
  return affected
}
