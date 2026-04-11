import { z } from 'zod'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import { createQueue } from '@open-mercato/queue'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { ClearanceRequest } from '../../../../data/entities'
import {
  HS_CODE_SUGGEST_QUEUE,
  type SuggestHsCodesPayload,
} from '../../../../workers/suggest-hs-codes'
import { customsClearanceTag } from '../../../openapi'

export const metadata = {
  POST: { requireAuth: true, requireFeatures: ['customs_clearance.manage'] },
}

const bodySchema = z.object({
  onlyFailed: z.boolean().optional(),
})

const pathParamsSchema = z.object({
  id: z.string().uuid(),
})

export async function POST(req: Request, ctx: { params: { id: string } }) {
  const auth = await getAuthFromCookies()
  if (!auth?.orgId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
  }

  const raw = await req.json().catch(() => ({}))
  const parsed = bodySchema.safeParse(raw ?? {})
  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: 'Invalid input', details: parsed.error.issues }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    )
  }

  const container = await createRequestContainer()
  const em = (container.resolve('em') as EntityManager).fork()

  const clearance = await em.findOne(ClearanceRequest, {
    id: ctx.params.id,
    organizationId: auth.orgId,
    deletedAt: null,
  })
  if (!clearance) {
    return new Response(JSON.stringify({ error: 'Clearance not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    })
  }

  const strategy = process.env.QUEUE_STRATEGY === 'async' ? 'async' : 'local'
  const queue = createQueue<SuggestHsCodesPayload>(HS_CODE_SUGGEST_QUEUE, strategy)
  const jobId = await queue.enqueue({
    clearanceId: clearance.id,
    onlyFailed: parsed.data.onlyFailed ?? false,
  })

  return new Response(
    JSON.stringify({
      queued: true,
      jobId,
      queue: HS_CODE_SUGGEST_QUEUE,
      clearanceId: clearance.id,
      onlyFailed: parsed.data.onlyFailed ?? false,
    }),
    { status: 202, headers: { 'content-type': 'application/json' } },
  )
}

const postResponseSchema = z.object({
  queued: z.literal(true),
  jobId: z.string(),
  queue: z.string(),
  clearanceId: z.string().uuid(),
  onlyFailed: z.boolean(),
})

const postDoc: OpenApiMethodDoc = {
  summary: 'Queue HS code suggestion batch for a clearance',
  description:
    'Enqueues a background job that computes HS code suggestions for every clearance item (or only items in `failed` state when `onlyFailed` is true). Returns 202 Accepted with the job id. Progress is broadcast via `customs_clearance.clearance.hs_suggest_*` events.',
  tags: [customsClearanceTag],
  requestBody: { schema: bodySchema },
  responses: [
    { status: 202, description: 'HS suggest job queued.', schema: postResponseSchema },
  ],
  errors: [
    { status: 400, description: 'Invalid input', schema: z.object({ error: z.string() }) },
    { status: 401, description: 'Unauthorized', schema: z.object({ error: z.string() }) },
    { status: 404, description: 'Clearance not found', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Queue HS code suggestions',
  pathParams: pathParamsSchema,
  methods: {
    POST: postDoc,
  },
}
