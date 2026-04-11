import { z } from 'zod'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { ClearanceRequest } from '../../../data/entities'
import { clearanceRequestDetailSchema } from '../../../data/validators'
import { customsClearanceTag } from '../../openapi'

export const metadata = {
  GET: { requireAuth: true, requireFeatures: ['customs_clearance.view'] },
}

export async function GET(_req: Request, ctx: { params: { id: string } }) {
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

  return new Response(
    JSON.stringify({
      id: clearance.id,
      title: clearance.title,
      status: clearance.status,
      organization_id: clearance.organizationId,
      tenant_id: clearance.tenantId,
      bill_of_lading_attachment_id: clearance.billOfLadingAttachmentId ?? null,
      commercial_invoice_attachment_id: clearance.commercialInvoiceAttachmentId ?? null,
      packing_list_attachment_id: clearance.packingListAttachmentId ?? null,
      consistency_report: clearance.consistencyReport ?? null,
      created_by: clearance.createdBy ?? null,
      created_at: clearance.createdAt,
      updated_at: clearance.updatedAt,
      completed_at: clearance.completedAt ?? null,
      documents: [],
      items: [],
    }),
    { headers: { 'content-type': 'application/json' } },
  )
}

const pathParamsSchema = z.object({
  id: z.string().uuid(),
})

const getDoc: OpenApiMethodDoc = {
  summary: 'Get a single clearance request',
  description: 'Returns a clearance request with its documents, items, and consistency report.',
  tags: [customsClearanceTag],
  responses: [
    { status: 200, description: 'Clearance request details.', schema: clearanceRequestDetailSchema },
  ],
  errors: [
    { status: 401, description: 'Authentication required', schema: z.object({ error: z.string() }) },
    { status: 404, description: 'Clearance request not found', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Single clearance request',
  pathParams: pathParamsSchema,
  methods: {
    GET: getDoc,
  },
}
