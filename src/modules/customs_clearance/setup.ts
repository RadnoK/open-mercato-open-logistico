import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'
import { seedClearanceWorkflow } from './lib/seeds'

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    superadmin: ['customs_clearance.*'],
    admin: ['customs_clearance.*'],
    employee: ['customs_clearance.view'],
  },

  seedDefaults: async (ctx) => {
    const scope = { tenantId: ctx.tenantId, organizationId: ctx.organizationId }
    await seedClearanceWorkflow(ctx.em, scope)
  },
}

export default setup
