import { z } from 'zod'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createQueue } from '@open-mercato/queue'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { customsClearanceTag } from '../../openapi'
import {
  HS_CODE_INDEX_QUEUE,
  type ReindexPayload,
} from '../../../lib/hs-code-indexer'

export const metadata = {
  POST: { requireAuth: true, requireFeatures: ['customs_clearance.manage'] },
}

const bodySchema = z.object({
  language: z.enum(['EN', 'PL', 'FR', 'DE']).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
    .optional(),
  force: z.boolean().optional(),
})

export async function POST(req: Request) {
  const auth = await getAuthFromCookies()
  if (!auth?.orgId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
  }

  let payload: ReindexPayload = {}
  try {
    const raw = await req.json().catch(() => ({}))
    payload = bodySchema.parse(raw ?? {})
  } catch (err) {
    return new Response(
      JSON.stringify({ error: 'Invalid payload', details: String(err) }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    )
  }

  const strategy = process.env.QUEUE_STRATEGY === 'async' ? 'async' : 'local'
  const queue = createQueue<ReindexPayload>(HS_CODE_INDEX_QUEUE, strategy)
  const jobId = await queue.enqueue(payload)

  return new Response(
    JSON.stringify({
      queued: true,
      jobId,
      queue: HS_CODE_INDEX_QUEUE,
      payload,
    }),
    { status: 202, headers: { 'content-type': 'application/json' } },
  )
}

const postResponseSchema = z.object({
  queued: z.literal(true),
  jobId: z.string(),
  queue: z.string(),
  payload: bodySchema,
})

const postDoc: OpenApiMethodDoc = {
  summary: 'Queue HS code index reindex',
  description:
    'Enqueues a background job to rebuild the customs_clearance_hs_code_index table from the ISZTAR4 nomenclature tree. Returns 202 Accepted with the job id. Use `force: true` to re-embed entries that already exist for the given language/source_date/model tuple.',
  tags: [customsClearanceTag],
  requestBody: { schema: bodySchema },
  responses: [
    { status: 202, description: 'Reindex job queued.', schema: postResponseSchema },
  ],
  errors: [
    { status: 400, description: 'Invalid payload', schema: z.object({ error: z.string() }) },
    { status: 401, description: 'Authentication required', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Reindex HS code vector index',
  methods: {
    POST: postDoc,
  },
}
