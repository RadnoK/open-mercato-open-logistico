import type { EntityManager } from '@mikro-orm/postgresql'
import { ClearanceRequest, ClearanceDocument, ClearanceItem, ClearanceStatus, DocumentType } from '../data/entities'
import type { BillOfLadingData, CommercialInvoiceData, PackingListData } from '../data/validators'
import { parseDocument } from '../lib/document-parser'
import { checkConsistency } from '../lib/consistency-checker'
import { emitCustomsClearanceEvent } from '../events'

export const metadata = {
  event: 'customs_clearance.clearance.parse_triggered',
  persistent: true,
  id: 'customs_clearance.parse-documents',
}

interface ParseTriggeredPayload {
  id: string
  organizationId: string
  tenantId: string
}

interface AttachmentRow {
  id: string
  content: string | null
}

const DOC_TYPE_MAP: { field: 'billOfLadingAttachmentId' | 'commercialInvoiceAttachmentId' | 'packingListAttachmentId'; type: DocumentType }[] = [
  { field: 'billOfLadingAttachmentId', type: DocumentType.BILL_OF_LADING },
  { field: 'commercialInvoiceAttachmentId', type: DocumentType.COMMERCIAL_INVOICE },
  { field: 'packingListAttachmentId', type: DocumentType.PACKING_LIST },
]

export default async function handler(
  payload: ParseTriggeredPayload,
  ctx: { resolve: <T = any>(name: string) => T },
) {
  const em = (ctx.resolve('em') as EntityManager).fork()

  const clearance = await em.findOneOrFail(ClearanceRequest, { id: payload.id })

  try {
    // Load attachment content for each document
    const attachmentIds = DOC_TYPE_MAP
      .map((m) => clearance[m.field])
      .filter((id): id is string => id != null)

    const attachmentRows: AttachmentRow[] = attachmentIds.length > 0
      ? await em.getConnection().execute(
          `SELECT id, content FROM attachments WHERE id = ANY(?)`,
          [attachmentIds],
        )
      : []

    const attachmentById = new Map(attachmentRows.map((r) => [r.id, r]))

    // Parse each document and collect extracted data by type
    const extractedByType = new Map<DocumentType, unknown>()

    for (const mapping of DOC_TYPE_MAP) {
      const attachmentId = clearance[mapping.field]
      if (!attachmentId) continue

      const attachment = attachmentById.get(attachmentId)
      const rawText = attachment?.content ?? null

      const now = new Date()

      if (!rawText) {
        const doc = em.create(ClearanceDocument, {
          clearanceRequestId: clearance.id,
          document_type: mapping.type,
          attachmentId,
          rawText: null,
          extractedData: null,
          extractionErrors: ['No text content available for this attachment'],
          organizationId: clearance.organizationId,
          tenantId: clearance.tenantId,
          createdAt: now,
          updatedAt: now,
        })
        em.persist(doc)
        continue
      }

      const { data, errors } = await parseDocument(rawText, mapping.type)

      const doc = em.create(ClearanceDocument, {
        clearanceRequestId: clearance.id,
        document_type: mapping.type,
        attachmentId,
        rawText,
        extractedData: data,
        extractionErrors: errors.length > 0 ? errors : null,
        organizationId: clearance.organizationId,
        tenantId: clearance.tenantId,
        createdAt: now,
        updatedAt: now,
      })
      em.persist(doc)

      if (data) extractedByType.set(mapping.type, data)

      // Create ClearanceItem records from commercial invoice line items
      if (mapping.type === DocumentType.COMMERCIAL_INVOICE && data) {
        const invoiceData = data as CommercialInvoiceData
        for (const item of invoiceData.items) {
          const clearanceItem = em.create(ClearanceItem, {
            clearanceRequestId: clearance.id,
            description: item.description,
            quantity: item.quantity != null ? String(item.quantity) : null,
            unitPrice: item.unitPrice != null ? String(item.unitPrice) : null,
            totalValue: item.totalAmount != null ? String(item.totalAmount) : null,
            currency: invoiceData.currency ?? null,
            grossWeight: item.grossWeightKg != null ? String(item.grossWeightKg) : null,
            netWeight: item.netWeightKg != null ? String(item.netWeightKg) : null,
            containerNumber: item.containerNumber ?? null,
            vin: item.vin ?? null,
            engineNumber: item.engineNumber ?? null,
            organizationId: clearance.organizationId,
            tenantId: clearance.tenantId,
            createdAt: now,
            updatedAt: now,
          })
          em.persist(clearanceItem)
        }
      }
    }

    // Run consistency check if all 3 documents were parsed successfully
    const blData = extractedByType.get(DocumentType.BILL_OF_LADING) as BillOfLadingData | undefined
    const invData = extractedByType.get(DocumentType.COMMERCIAL_INVOICE) as CommercialInvoiceData | undefined
    const plData = extractedByType.get(DocumentType.PACKING_LIST) as PackingListData | undefined

    if (blData && invData && plData) {
      try {
        const report = checkConsistency(blData, invData, plData)
        clearance.consistencyReport = report
        clearance.status = ClearanceStatus.VERIFIED
      } catch {
        // Consistency check failed — still mark as parsed (partial success)
        clearance.status = ClearanceStatus.PARSED
      }
    } else {
      clearance.status = ClearanceStatus.PARSED
    }

    await em.flush()

    await emitCustomsClearanceEvent('customs_clearance.clearance.parsed', {
      id: clearance.id,
      organizationId: clearance.organizationId,
      tenantId: clearance.tenantId,
    })
  } catch (err) {
    clearance.status = ClearanceStatus.FAILED
    await em.flush()

    // eslint-disable-next-line no-console
    console.error(`[customs_clearance] Failed to parse documents for clearance ${clearance.id}:`, err)
    throw err
  }
}
