import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { makeCrudRoute } from '@open-mercato/shared/lib/crud/factory'
import type { EntityManager } from '@mikro-orm/postgresql'
import { ClearanceRequest, ClearanceDocument, ClearanceStatus, DocumentType } from '../../data/entities'
import { emitCustomsClearanceEvent } from '../../events'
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
  hooks: {
    afterCreate: async (entity, ctx) => {
      const em = (ctx.container.resolve('em') as EntityManager).fork()
      const now = new Date()

      const docMappings: { field: 'billOfLadingAttachmentId' | 'commercialInvoiceAttachmentId' | 'packingListAttachmentId'; type: DocumentType }[] = [
        { field: 'billOfLadingAttachmentId', type: DocumentType.BILL_OF_LADING },
        { field: 'commercialInvoiceAttachmentId', type: DocumentType.COMMERCIAL_INVOICE },
        { field: 'packingListAttachmentId', type: DocumentType.PACKING_LIST },
      ]

      // Load attachment storage paths
      const attachmentIds = docMappings
        .map((m) => entity[m.field])
        .filter((id): id is string => id != null)

      const attachmentRows: { id: string; storage_path: string; mime_type: string }[] = attachmentIds.length > 0
        ? await em.getConnection().execute(
            `SELECT id, storage_path, mime_type FROM attachments WHERE id = ANY(?::uuid[])`,
            [`{${attachmentIds.join(',')}}`],
          )
        : []
      const attachmentById = new Map(attachmentRows.map((r) => [r.id, r]))

      for (const mapping of docMappings) {
        const attachmentId = entity[mapping.field]
        if (!attachmentId) continue

        // Extract text from the uploaded file
        const att = attachmentById.get(attachmentId)
        let rawText: string | null = null
        if (att?.storage_path) {
          const fullPath = join(process.cwd(), 'storage', 'attachments', 'privateAttachments', att.storage_path)
          if (existsSync(fullPath) && att.mime_type === 'application/pdf') {
            try {
              rawText = execSync(`pdftotext "${fullPath}" -`, { encoding: 'utf-8', timeout: 30000 }).trim() || null
            } catch { /* ignore extraction errors */ }
          }
        }

        const doc = em.create(ClearanceDocument, {
          clearanceRequestId: entity.id,
          document_type: mapping.type,
          attachmentId,
          rawText,
          organizationId: entity.organizationId,
          tenantId: entity.tenantId,
          createdAt: now,
          updatedAt: now,
        })
        em.persist(doc)
      }

      entity.status = ClearanceStatus.PARSING
      await em.flush()

      // Fire-and-forget: LLM parsing runs in the background
      emitCustomsClearanceEvent('customs_clearance.clearance.parse_triggered', {
        id: entity.id,
        organizationId: entity.organizationId,
        tenantId: entity.tenantId,
      }).catch((err) => console.error('[customs_clearance] Failed to emit parse event:', err))
    },
  },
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
