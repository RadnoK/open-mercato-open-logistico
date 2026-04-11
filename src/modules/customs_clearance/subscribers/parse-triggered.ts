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

export default async function handler(
  payload: ParseTriggeredPayload,
  ctx: { resolve: <T = any>(name: string) => T },
) {
  const em = (ctx.resolve('em') as EntityManager).fork()

  const clearance = await em.findOneOrFail(ClearanceRequest, { id: payload.id })

  try {
    // Load ClearanceDocument rows created by the classify step
    const docs = await em.find(ClearanceDocument, {
      clearanceRequestId: clearance.id,
      deletedAt: null,
    })

    let successCount = 0
    const extractedByType = new Map<DocumentType, unknown>()

    // Parse each classified document using its classified type
    for (const doc of docs) {
      try {
        if (!doc.rawText) {
          doc.extractionErrors = ['No text content available for this attachment']
          continue
        }

        const docType = (doc.classifiedType ?? doc.document_type) as DocumentType

        // Attempt parsing with one retry on failure
        let result = await parseDocument(doc.rawText, docType)
        if (!result.data) {
          // eslint-disable-next-line no-console
          console.warn(`[customs_clearance] Parse failed for doc ${doc.id}, retrying...`)
          result = await parseDocument(doc.rawText, docType)
        }

        const { data, errors } = result
        doc.extractedData = data
        doc.extractionErrors = errors.length > 0 ? errors : null
        doc.updatedAt = new Date()

        if (data) {
          successCount++
          extractedByType.set(docType, data)
        }

        // Create ClearanceItem records from commercial invoice line items
        if (docType === DocumentType.COMMERCIAL_INVOICE && data) {
          const invoiceData = data as CommercialInvoiceData
          const now = new Date()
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
      } catch (err) {
        // Per-document failure — log and continue to next document
        // eslint-disable-next-line no-console
        console.error(`[customs_clearance] Failed to parse doc ${doc.id}:`, err)
        doc.extractionErrors = [err instanceof Error ? err.message : String(err)]
        doc.updatedAt = new Date()
      }
    }

    // If no documents were parsed successfully, mark as FAILED
    if (successCount === 0) {
      clearance.status = ClearanceStatus.FAILED
      await em.flush()
      // eslint-disable-next-line no-console
      console.error(`[customs_clearance] All documents failed to parse for clearance ${clearance.id}`)
      return
    }

    // Run consistency check if all 3 documents were parsed successfully
    const blData = extractedByType.get(DocumentType.BILL_OF_LADING) as BillOfLadingData | undefined
    const invData = extractedByType.get(DocumentType.COMMERCIAL_INVOICE) as CommercialInvoiceData | undefined
    const plData = extractedByType.get(DocumentType.PACKING_LIST) as PackingListData | undefined

    if (blData && invData && plData) {
      try {
        const report = await checkConsistency(blData, invData, plData)
        clearance.consistencyReport = report
        clearance.status = ClearanceStatus.VERIFIED
      } catch {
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
