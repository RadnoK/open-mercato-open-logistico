import { z } from 'zod'
import { getAuthFromRequest } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { ClearanceItem } from '../../../../../../data/entities'
import { customsClearanceTag } from '../../../../../openapi'

const bodySchema = z.object({
  hsCode: z.string().min(1).max(20),
  hsDescription: z.string().min(1),
})

export const metadata = {
  POST: { requireAuth: true, requireFeatures: ['customs_clearance.manage'] },
}

export async function POST(req: Request, ctx: { params: { id: string; itemId: string } }) {
  const auth = await getAuthFromRequest(req)
  if (!auth?.orgId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
  }

  const body = await req.json()
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Invalid input', details: parsed.error.issues }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    })
  }

  const container = await createRequestContainer()
  const em = (container.resolve('em') as EntityManager).fork()

  const item = await em.findOne(ClearanceItem, {
    id: ctx.params.itemId,
    clearanceRequestId: ctx.params.id,
    organizationId: auth.orgId,
    deletedAt: null,
  })

  if (!item) {
    return new Response(JSON.stringify({ error: 'Item not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    })
  }

  item.selectedHsCode = parsed.data.hsCode
  item.selectedHsDescription = parsed.data.hsDescription
  item.updatedAt = new Date()
  await em.flush()

  return new Response(
    JSON.stringify({ id: item.id, selectedHsCode: item.selectedHsCode, selectedHsDescription: item.selectedHsDescription }),
    { headers: { 'content-type': 'application/json' } },
  )
}

const pathParamsSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
})

const postDoc: OpenApiMethodDoc = {
  summary: 'Set HS code for an item',
  description: 'Persists the selected HS code and description on a clearance item.',
  tags: [customsClearanceTag],
  responses: [
    { status: 200, description: 'HS code saved.', schema: z.object({ id: z.string(), selectedHsCode: z.string(), selectedHsDescription: z.string() }) },
  ],
  errors: [
    { status: 400, description: 'Invalid input', schema: z.object({ error: z.string() }) },
    { status: 401, description: 'Unauthorized', schema: z.object({ error: z.string() }) },
    { status: 404, description: 'Item not found', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Set item HS code',
  pathParams: pathParamsSchema,
  methods: { POST: postDoc },
}
