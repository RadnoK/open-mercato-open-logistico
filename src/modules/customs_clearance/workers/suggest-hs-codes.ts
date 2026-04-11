import type { EntityManager } from '@mikro-orm/postgresql'
import type { JobContext, QueuedJob, WorkerMeta } from '@open-mercato/queue'
import { ClearanceItem, ClearanceRequest } from '../data/entities'
import { suggestHsCodes, type HsCodeSuggestion } from '../lib/hs-code-search'
import type { IsztarClient } from '../lib/isztar-client'
import { emitCustomsClearanceEvent } from '../events'

export const HS_CODE_SUGGEST_QUEUE = 'customs-clearance-hs-suggest'

export type SuggestHsCodesPayload = {
  clearanceId: string
  onlyFailed?: boolean
}

export const metadata: WorkerMeta = {
  queue: HS_CODE_SUGGEST_QUEUE,
  id: 'customs_clearance:suggest-hs-codes',
  concurrency: 1,
}

type Embedder = { embedBatch: (texts: string[]) => Promise<number[][]> }

type HandlerContext = JobContext & {
  resolve: <T = unknown>(name: string) => T
}

const CHUNK_SIZE = 5

export default async function handler(
  job: QueuedJob<SuggestHsCodesPayload>,
  ctx: HandlerContext,
): Promise<void> {
  const em = (ctx.resolve<EntityManager>('em')).fork()
  const client = ctx.resolve<IsztarClient>('isztarClient')
  const embedder = ctx.resolve<Embedder>('hsCodeEmbedder')

  const clearance = await em.findOneOrFail(ClearanceRequest, { id: job.payload.clearanceId })

  const statusFilter: ('pending' | 'failed')[] = job.payload.onlyFailed
    ? ['failed']
    : ['pending', 'failed']
  const items = await em.find(ClearanceItem, {
    clearanceRequestId: clearance.id,
    hsSearchStatus: { $in: statusFilter },
    deletedAt: null,
  })
  if (items.length === 0) return

  const audience = {
    organizationId: clearance.organizationId,
    tenantId: clearance.tenantId,
  }

  await emitCustomsClearanceEvent('customs_clearance.clearance.hs_suggest_started', {
    clearanceId: clearance.id,
    total: items.length,
    ...audience,
  })

  let doneCount = 0
  let failedCount = 0

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE)
    await Promise.all(
      chunk.map(async (item) => {
        item.hsSearchStatus = 'running'
        item.updatedAt = new Date()
        await em.flush()

        try {
          const suggestions: HsCodeSuggestion[] = await suggestHsCodes(
            item.description ?? '',
            item.descriptionPl ?? undefined,
            { em, client, embedder },
          )
          item.hsCodeSuggestions = suggestions
          item.hsSearchStatus = 'done'
          item.hsSearchError = null
          item.updatedAt = new Date()
          doneCount++
          await em.flush()

          await emitCustomsClearanceEvent(
            'customs_clearance.clearance.hs_suggest_item_done',
            {
              clearanceId: clearance.id,
              itemId: item.id,
              status: 'done',
              hsCodeSuggestions: suggestions,
              ...audience,
            },
          )
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          item.hsSearchStatus = 'failed'
          item.hsSearchError = message
          item.updatedAt = new Date()
          failedCount++
          await em.flush()

          await emitCustomsClearanceEvent(
            'customs_clearance.clearance.hs_suggest_item_done',
            {
              clearanceId: clearance.id,
              itemId: item.id,
              status: 'failed',
              error: message,
              ...audience,
            },
          )
        }
      }),
    )
  }

  await emitCustomsClearanceEvent('customs_clearance.clearance.hs_suggest_completed', {
    clearanceId: clearance.id,
    doneCount,
    failedCount,
    ...audience,
  })
}
