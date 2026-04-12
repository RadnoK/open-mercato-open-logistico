import { z } from 'zod'
import { makeCrudRoute } from '@open-mercato/shared/lib/crud/factory'
import { E } from '@/.mercato/generated/entities.ids.generated'
import { ClearanceRequest } from '../../data/entities'
import {
  createClearanceRequestSchema,
  listClearanceRequestsSchema,
  clearanceRequestListItemSchema,
} from '../../data/validators'
import {
  createCustomsClearanceCrudOpenApi,
  createCustomsClearancePagedListResponseSchema,
  createdSchema,
} from '../openapi'

type ListQuery = z.infer<typeof listClearanceRequestsSchema>

export const { metadata, GET, POST, DELETE } = makeCrudRoute({
  metadata: {
    GET: { requireAuth: true, requireFeatures: ['customs_clearance.view'] },
    POST: { requireAuth: true, requireFeatures: ['customs_clearance.create'] },
    DELETE: { requireAuth: true, requireFeatures: ['customs_clearance.delete'] },
  },
  orm: {
    entity: ClearanceRequest,
    idField: 'id',
    orgField: 'organizationId',
    tenantField: 'tenantId',
    softDeleteField: 'deletedAt',
  },
  events: { module: 'customs_clearance', entity: 'clearance', persistent: true },
  list: {
    schema: listClearanceRequestsSchema,
    entityId: E.customs_clearance.clearance_request,
    fields: [
      'id', 'title', 'status',
      'organization_id', 'tenant_id',
      'bill_of_lading_attachment_id',
      'commercial_invoice_attachment_id',
      'packing_list_attachment_id',
      'created_by', 'created_at', 'updated_at', 'completed_at',
    ],
    sortFieldMap: {
      id: 'id',
      title: 'title',
      status: 'status',
      created_at: 'created_at',
      updated_at: 'updated_at',
    },
    buildFilters: async (query: ListQuery) => {
      const filters: Record<string, unknown> = {}
      if (query.id) filters.id = query.id
      if (query.status) filters.status = query.status
      return filters
    },
  },
  create: {
    schema: createClearanceRequestSchema,
    mapToEntity: (input) => ({
      title: input.title,
      billOfLadingAttachmentId: input.billOfLadingAttachmentId ?? null,
      commercialInvoiceAttachmentId: input.commercialInvoiceAttachmentId ?? null,
      packingListAttachmentId: input.packingListAttachmentId ?? null,
    }),
    response: (entity) => ({ id: String(entity.id) }),
  },
  del: {},
})

export const openApi = createCustomsClearanceCrudOpenApi({
  resourceName: 'Clearance Request',
  pluralName: 'Clearance Requests',
  querySchema: listClearanceRequestsSchema,
  listResponseSchema: createCustomsClearancePagedListResponseSchema(clearanceRequestListItemSchema),
  create: {
    schema: createClearanceRequestSchema,
    responseSchema: createdSchema,
    description: 'Creates a new customs clearance request with optional document attachment IDs.',
  },
})
