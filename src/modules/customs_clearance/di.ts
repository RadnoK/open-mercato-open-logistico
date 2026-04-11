import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import { OcrService } from '../../lib/ocr'
import { getOcrModels } from '../../lib/ai-provider'
import { ClearanceRequest, ClearanceDocument, ClearanceItem, ClearanceStatus, DocumentType } from './data/entities'
import type { BillOfLadingData, CommercialInvoiceData, PackingListData } from './data/validators'
import { classifyAndValidateSet, ClassificationError } from './lib/document-classifier'
import { parseDocument } from './lib/document-parser'
import { checkConsistency } from './lib/consistency-checker'
import { emitCustomsClearanceEvent } from './events'
import { IsztarClient, type IsztarCache } from './lib/isztar-client'
import { embedBatch } from './lib/embedding-provider'

interface AttachmentRow {
  id: string
  content: string | null
}

/**
 * Workflow activity functions referenced in setup.ts:
 * - customsClearance.classifyDocuments → classifies documents before parsing
 * - customsClearance.parseDocuments → triggers parsing via event
 * - customsClearance.checkConsistency → runs cross-document consistency check
 */
export function register(container: AppContainer) {
  container.register('isztarClient', {
    resolve: () => {
      let cache: IsztarCache | undefined
      try {
        cache = container.resolve('cacheService') as IsztarCache
      } catch {
        cache = undefined
      }
      return new IsztarClient({ cache })
    },
  })

  container.register('hsCodeEmbedder', {
    resolve: () => ({
      embedBatch: async (texts: string[]) => {
        const result = await embedBatch(texts)
        return result.embeddings
      },
    }),
  })

  container.register('customsClearance.ocr', {
    resolve: () => new OcrService(getOcrModels()),
  })

  container.register('customsClearance.classifyDocuments', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })

      if (clearance.status !== ClearanceStatus.DRAFT) return

      // Load attachment content
      const attachmentIds = [
        clearance.billOfLadingAttachmentId,
        clearance.commercialInvoiceAttachmentId,
        clearance.packingListAttachmentId,
      ].filter((id): id is string => id != null)

      if (attachmentIds.length === 0) {
        throw new ClassificationError('No attachments provided for classification', 'empty_set', { expected: ['bill_of_lading', 'commercial_invoice', 'packing_list'], actual: {} })
      }

      const attachmentRows: AttachmentRow[] = await em.getConnection().execute(
        `SELECT id, content FROM attachments WHERE id = ANY(?::uuid[])`,
        [`{${attachmentIds.join(',')}}`],
      )

      const attachments = attachmentRows
        .filter((r) => r.content != null)
        .map((r) => ({ attachmentId: r.id, rawText: r.content! }))

      const classifiedSet = await classifyAndValidateSet(attachments)

      // Persist classification results as ClearanceDocument rows
      const now = new Date()
      for (const classified of [classifiedSet.billOfLading, classifiedSet.commercialInvoice, classifiedSet.packingList]) {
        const doc = em.create(ClearanceDocument, {
          clearanceRequestId: clearance.id,
          document_type: classified.classification.documentType as any,
          attachmentId: classified.attachmentId,
          rawText: classified.rawText,
          classifiedType: classified.classification.documentType,
          classificationConfidence: classified.classification.confidence,
          classificationReasoning: classified.classification.reasoning,
          organizationId: clearance.organizationId,
          tenantId: clearance.tenantId,
          createdAt: now,
          updatedAt: now,
        })
        em.persist(doc)
      }

      clearance.status = ClearanceStatus.PARSING
      await em.flush()

      await emitCustomsClearanceEvent('customs_clearance.clearance.classified', {
        id: clearance.id,
        organizationId: clearance.organizationId,
        tenantId: clearance.tenantId,
      })

      await emitCustomsClearanceEvent('customs_clearance.clearance.parse_triggered', {
        id: clearance.id,
        organizationId: clearance.organizationId,
        tenantId: clearance.tenantId,
      })
    },
  })

  container.register('customsClearance.parseDocuments', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })

      if (clearance.status !== ClearanceStatus.DRAFT) return

      clearance.status = ClearanceStatus.PARSING
      await em.flush()

      await emitCustomsClearanceEvent('customs_clearance.clearance.parse_triggered', {
        id: clearance.id,
        organizationId: clearance.organizationId,
        tenantId: clearance.tenantId,
      })
    },
  })

  container.register('customsClearance.checkConsistency', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })

      if (clearance.status !== ClearanceStatus.PARSED) return

      const docs = await em.find(ClearanceDocument, {
        clearanceRequestId: clearance.id,
        deletedAt: null,
      })

      const dataByType = new Map<string, unknown>()
      for (const doc of docs) {
        const docType = doc.classifiedType ?? doc.document_type
        if (doc.extractedData) dataByType.set(docType, doc.extractedData)
      }

      const blData = dataByType.get(DocumentType.BILL_OF_LADING) as BillOfLadingData | undefined
      const invData = dataByType.get(DocumentType.COMMERCIAL_INVOICE) as CommercialInvoiceData | undefined
      const plData = dataByType.get(DocumentType.PACKING_LIST) as PackingListData | undefined

      if (!blData || !invData || !plData) {
        throw new Error('Cannot run consistency check: not all documents have been parsed')
      }

      const report = checkConsistency(blData, invData, plData)
      clearance.consistencyReport = report
      clearance.status = ClearanceStatus.VERIFIED
      await em.flush()
    },
  })
}
