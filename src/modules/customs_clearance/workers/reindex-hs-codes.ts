import type { EntityManager } from '@mikro-orm/postgresql'
import type { JobContext, QueuedJob, WorkerMeta } from '@open-mercato/queue'
import { HS_CODE_INDEX_QUEUE, reindexHsCodes, type ReindexPayload } from '../lib/hs-code-indexer'
import type { IsztarCache } from '../lib/isztar-client'
import { emitCustomsClearanceEvent } from '../events'

export const metadata: WorkerMeta = {
  queue: HS_CODE_INDEX_QUEUE,
  id: 'customs_clearance:reindex-hs-codes',
  concurrency: 1,
}

type HandlerContext = {
  resolve: <T = unknown>(name: string) => T
}

export default async function handler(
  job: QueuedJob<ReindexPayload>,
  ctx: JobContext & HandlerContext,
): Promise<void> {
  const em = (ctx.resolve('em') as EntityManager).fork()
  // cacheService is optional — the indexer works without it, just slower.
  let cache: IsztarCache | undefined
  try {
    cache = ctx.resolve<IsztarCache>('cacheService')
  } catch {
    cache = undefined
  }

  const result = await reindexHsCodes(job.payload, { em, cache })

  await emitCustomsClearanceEvent('customs_clearance.hs_index.reindexed', {
    language: result.language,
    sourceDate: result.sourceDate,
    embeddingModel: result.embeddingModel,
    inserted: result.inserted,
    skipped: result.skipped,
    total: result.total,
    retentionDeleted: result.retentionDeleted,
    elapsedMs: result.elapsedMs,
  })
}
