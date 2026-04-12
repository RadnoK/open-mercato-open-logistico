import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import { resolveAttachmentAbsolutePath } from './lib/attachment-path'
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
import { suggestHsCodes, type HsCodeSuggestion } from './lib/hs-code-search'

interface AttachmentRow {
  id: string
  content: string | null
}

/**
 * Workflow activity functions referenced in setup.ts workflow definition.
 * All workflow functions use the `workflowFunction:` prefix so the engine
 * can discover them via `container.resolve('workflowFunction:' + functionName)`.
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

  // -- Workflow activity functions -----------------------------------------

  container.register('workflowFunction:customsClearance.linkWorkflowInstance', {
    resolve: () => async (args: { clearanceRequestId: string }, context: { workflowInstance: { id: string } }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })
      clearance.workflowInstanceId = context.workflowInstance.id
      await em.flush()
    },
  })

  container.register('workflowFunction:customsClearance.extractText', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const ocrService = container.resolve('customsClearance.ocr') as OcrService
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })

      const attachmentIds = [
        clearance.billOfLadingAttachmentId,
        clearance.commercialInvoiceAttachmentId,
        clearance.packingListAttachmentId,
      ].filter((id): id is string => id != null)

      if (attachmentIds.length === 0) {
        throw new Error('No attachments on clearance request')
      }

      const rows: { id: string; partition_code: string; storage_path: string; storage_driver: string | null; mime_type: string; content: string | null }[] =
        await em.getConnection().execute(
          `SELECT id, partition_code, storage_path, storage_driver, mime_type, content FROM attachments WHERE id = ANY(?::uuid[])`,
          [`{${attachmentIds.join(',')}}`],
        )

      let extractedCount = 0
      for (const row of rows) {
        if (row.content) {
          extractedCount++
          continue
        }

        const absolutePath = resolveAttachmentAbsolutePath(row.partition_code, row.storage_path, row.storage_driver)
        const text = await ocrService.extractText(absolutePath, row.mime_type)

        if (text) {
          await em.getConnection().execute(
            `UPDATE attachments SET content = ? WHERE id = ?`,
            [text, row.id],
          )
          extractedCount++
        }
      }

      if (extractedCount === 0) {
        throw new Error(`Failed to extract text from any attachment for clearance ${clearance.id}`)
      }
    },
  })

  container.register('workflowFunction:customsClearance.classifyDocuments', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })

      if (clearance.status !== ClearanceStatus.DRAFT) return

      // Load attachment content (text extracted by OCR on upload)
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
    },
  })

  container.register('workflowFunction:customsClearance.parseDocuments', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })

      try {
        const docs = await em.find(ClearanceDocument, {
          clearanceRequestId: clearance.id,
          deletedAt: null,
        })

        let successCount = 0
        const extractedByType = new Map<DocumentType, unknown>()

        for (const doc of docs) {
          try {
            if (!doc.rawText) {
              doc.extractionErrors = ['No text content available for this attachment']
              continue
            }

            const docType = (doc.classifiedType ?? doc.document_type) as DocumentType
            const { data, errors } = await parseDocument(doc.rawText, docType)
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
                  identifiers: item.identifiers ?? null,
                  hsSearchStatus: 'pending',
                  organizationId: clearance.organizationId,
                  tenantId: clearance.tenantId,
                  createdAt: now,
                  updatedAt: now,
                })
                em.persist(clearanceItem)
              }
            }
          } catch (err) {
            // eslint-disable-next-line no-console
            console.error(`[customs_clearance] Failed to parse doc ${doc.id}:`, err)
            doc.extractionErrors = [err instanceof Error ? err.message : String(err)]
            doc.updatedAt = new Date()
          }
        }

        if (successCount === 0) {
          clearance.status = ClearanceStatus.FAILED
          await em.flush()
          throw new Error(`All documents failed to parse for clearance ${clearance.id}`)
        }

        clearance.status = ClearanceStatus.PARSED
        await em.flush()

        await emitCustomsClearanceEvent('customs_clearance.clearance.parsed', {
          id: clearance.id,
          organizationId: clearance.organizationId,
          tenantId: clearance.tenantId,
        })
      } catch (err) {
        if (clearance.status !== ClearanceStatus.FAILED) {
          clearance.status = ClearanceStatus.FAILED
          await em.flush()
        }
        throw err
      }
    },
  })

  container.register('workflowFunction:customsClearance.checkConsistency', {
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

      const report = await checkConsistency(blData, invData, plData)
      clearance.consistencyReport = report
      clearance.status = ClearanceStatus.VERIFIED
      await em.flush()
    },
  })

  container.register('workflowFunction:customsClearance.suggestHsCodes', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const client = container.resolve('isztarClient') as IsztarClient
      const embedder = container.resolve('hsCodeEmbedder') as { embedBatch: (texts: string[]) => Promise<number[][]> }
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })

      const items = await em.find(ClearanceItem, {
        clearanceRequestId: clearance.id,
        hsSearchStatus: { $in: ['pending', 'failed'] },
        deletedAt: null,
      })
      if (items.length === 0) return

      const audience = {
        organizationId: clearance.organizationId,
        tenantId: clearance.tenantId,
      }

      await emitCustomsClearanceEvent('customs_clearance.clearance.hs_suggest_started', {
        clearanceId: clearance.id,
        total: items.length,
        ...audience,
      })

      let doneCount = 0
      let failedCount = 0
      const CHUNK_SIZE = 5

      for (let i = 0; i < items.length; i += CHUNK_SIZE) {
        const chunk = items.slice(i, i + CHUNK_SIZE)
        await Promise.all(
          chunk.map(async (item) => {
            item.hsSearchStatus = 'running'
            item.updatedAt = new Date()
            await em.flush()

            try {
              const suggestions: HsCodeSuggestion[] = await suggestHsCodes(
                item.description ?? '',
                item.descriptionPl ?? undefined,
                { em, client, embedder },
              )
              item.hsCodeSuggestions = suggestions
              item.hsSearchStatus = 'done'
              item.hsSearchError = null
              item.updatedAt = new Date()
              doneCount++
              await em.flush()

              await emitCustomsClearanceEvent('customs_clearance.clearance.hs_suggest_item_done', {
                clearanceId: clearance.id,
                itemId: item.id,
                status: 'done',
                hsCodeSuggestions: suggestions,
                ...audience,
              })
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err)
              item.hsSearchStatus = 'failed'
              item.hsSearchError = message
              item.updatedAt = new Date()
              failedCount++
              await em.flush()

              await emitCustomsClearanceEvent('customs_clearance.clearance.hs_suggest_item_done', {
                clearanceId: clearance.id,
                itemId: item.id,
                status: 'failed',
                error: message,
                ...audience,
              })
            }
          }),
        )
      }

      await emitCustomsClearanceEvent('customs_clearance.clearance.hs_suggest_completed', {
        clearanceId: clearance.id,
        doneCount,
        failedCount,
        ...audience,
      })
    },
  })

  container.register('workflowFunction:customsClearance.completeClearance', {
    resolve: () => async (args: { clearanceRequestId: string }) => {
      const em = (container.resolve('em') as EntityManager).fork()
      const clearance = await em.findOneOrFail(ClearanceRequest, { id: args.clearanceRequestId })
      clearance.status = ClearanceStatus.COMPLETED
      clearance.completedAt = new Date()
      await em.flush()

      await emitCustomsClearanceEvent('customs_clearance.clearance.completed', {
        id: clearance.id,
        organizationId: clearance.organizationId,
        tenantId: clearance.tenantId,
      })
    },
  })
}
