import { z } from 'zod'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { ClearanceRequest, ClearanceStatus } from '../../../../data/entities'
import { emitCustomsClearanceEvent } from '../../../../events'
import { customsClearanceTag } from '../../../openapi'

export const metadata = {
  POST: { requireAuth: true, requireFeatures: ['customs_clearance.manage'] },
}

export async function POST(_req: Request, ctx: { params: { id: string } }) {
  const auth = await getAuthFromCookies()
  if (!auth?.orgId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
  }

  const container = await createRequestContainer()
  const em = (container.resolve('em') as EntityManager).fork()

  const clearance = await em.findOne(ClearanceRequest, {
    id: ctx.params.id,
    organizationId: auth.orgId,
    deletedAt: null,
  })

  if (!clearance) {
    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    })
  }

  if (clearance.status !== ClearanceStatus.DRAFT) {
    return new Response(
      JSON.stringify({ error: 'Only draft clearances can be parsed' }),
      { status: 422, headers: { 'content-type': 'application/json' } },
    )
  }

  clearance.status = ClearanceStatus.PARSING
  await em.flush()

  await emitCustomsClearanceEvent('customs_clearance.clearance.parse_triggered', {
    id: clearance.id,
    organizationId: auth.orgId,
    tenantId: auth.tenantId,
  })

  return new Response(
    JSON.stringify({ id: clearance.id, status: clearance.status }),
    { status: 202, headers: { 'content-type': 'application/json' } },
  )
}

const pathParamsSchema = z.object({
  id: z.string().uuid(),
})

const parseResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.literal('parsing'),
})

const postDoc: OpenApiMethodDoc = {
  summary: 'Trigger document parsing',
  description: 'Triggers async parsing of attached documents for a draft clearance request. Returns 202 Accepted.',
  tags: [customsClearanceTag],
  responses: [
    { status: 202, description: 'Parsing triggered.', schema: parseResponseSchema },
  ],
  errors: [
    { status: 401, description: 'Authentication required', schema: z.object({ error: z.string() }) },
    { status: 404, description: 'Clearance request not found', schema: z.object({ error: z.string() }) },
    { status: 422, description: 'Clearance is not in draft status', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Trigger clearance parsing',
  pathParams: pathParamsSchema,
  methods: {
    POST: postDoc,
  },
}
