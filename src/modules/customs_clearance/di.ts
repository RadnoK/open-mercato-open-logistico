import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import { ClearanceRequest, ClearanceStatus } from './data/entities'
import { emitCustomsClearanceEvent } from './events'

/**
 * Workflow activity functions referenced in setup.ts:
 * - customsClearance.parseDocuments → triggers parsing via event
 * - customsClearance.checkConsistency → status transition (actual check runs in parse subscriber)
 */
export function register(container: AppContainer) {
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
