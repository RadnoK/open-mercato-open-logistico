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

  clearance.status = ClearanceStatus.COMPLETED
  clearance.completedAt = new Date()
  await em.flush()

  await emitCustomsClearanceEvent('customs_clearance.clearance.completed', {
    id: clearance.id,
    organizationId: clearance.organizationId,
    tenantId: clearance.tenantId,
  })

  return new Response(
    JSON.stringify({ id: clearance.id, status: clearance.status }),
    { headers: { 'content-type': 'application/json' } },
  )
}

const pathParamsSchema = z.object({ id: z.string().uuid() })
const responseSchema = z.object({ id: z.string().uuid(), status: z.string() })

const postDoc: OpenApiMethodDoc = {
  summary: 'Complete classification',
  description: 'Marks a clearance request as completed after HS code classification.',
  tags: [customsClearanceTag],
  responses: [
    { status: 200, description: 'Clearance completed.', schema: responseSchema },
  ],
  errors: [
    { status: 401, description: 'Authentication required', schema: z.object({ error: z.string() }) },
    { status: 404, description: 'Not found', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Complete clearance classification',
  pathParams: pathParamsSchema,
  methods: { POST: postDoc },
}
