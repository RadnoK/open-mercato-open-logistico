import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    superadmin: ['customs_clearance.*'],
    admin: ['customs_clearance.*'],
    employee: ['customs_clearance.view'],
  },
}

export default setup
