import { z } from 'zod'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { ClearanceRequest, ClearanceDocument, ClearanceItem } from '../../../data/entities'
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

  const documents = await em.find(ClearanceDocument, {
    clearanceRequestId: clearance.id,
    organizationId: auth.orgId,
    deletedAt: null,
  })

  const items = await em.find(ClearanceItem, {
    clearanceRequestId: clearance.id,
    organizationId: auth.orgId,
    deletedAt: null,
  })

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
      documents: documents.map((d) => ({
        id: d.id,
        document_type: d.document_type,
        attachment_id: d.attachmentId ?? null,
        raw_text: d.rawText ?? null,
        extracted_data: d.extractedData ?? null,
        extraction_errors: d.extractionErrors ?? null,
        created_at: d.createdAt,
        updated_at: d.updatedAt,
      })),
      items: items.map((item) => ({
        id: item.id,
        description: item.description,
        description_pl: item.descriptionPl ?? null,
        quantity: item.quantity ?? null,
        unit_price: item.unitPrice ?? null,
        total_value: item.totalValue ?? null,
        currency: item.currency ?? null,
        gross_weight: item.grossWeight ?? null,
        net_weight: item.netWeight ?? null,
        container_number: item.containerNumber ?? null,
        vin: item.vin ?? null,
        engine_number: item.engineNumber ?? null,
        hs_code_suggestions: item.hsCodeSuggestions ?? null,
        selected_hs_code: item.selectedHsCode ?? null,
        selected_hs_description: item.selectedHsDescription ?? null,
        selected_hs_measures: item.selectedHsMeasures ?? null,
        consistency_errors: item.consistencyErrors ?? null,
        created_at: item.createdAt,
        updated_at: item.updatedAt,
      })),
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
