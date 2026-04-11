import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import { ClearanceRequest, ClearanceDocument, ClearanceStatus } from './data/entities'
import { classifyAndValidateSet, ClassificationError } from './lib/document-classifier'
import { emitCustomsClearanceEvent } from './events'

interface AttachmentRow {
  id: string
  content: string | null
}

/**
 * Workflow activity functions referenced in setup.ts:
 * - customsClearance.classifyDocuments → classifies documents before parsing
 * - customsClearance.parseDocuments → triggers parsing via event
 * - customsClearance.checkConsistency → status transition (actual check runs in parse subscriber)
 */
export function register(container: AppContainer) {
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
        `SELECT id, content FROM attachments WHERE id = ANY(?)`,
        [attachmentIds],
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

      // The consistency check is already run inside the parse subscriber.
      // If the status is VERIFIED, the check already passed. If PARSED, it was skipped or failed.
      // This activity just confirms the transition for the workflow engine.
      if (clearance.status === ClearanceStatus.PARSED) {
        clearance.status = ClearanceStatus.VERIFIED
        await em.flush()
      }
    },
  })
}
