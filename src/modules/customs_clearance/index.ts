import type { ModuleInfo } from '@open-mercato/shared/modules/registry'

export const metadata: ModuleInfo = {
  name: 'customs_clearance',
  title: 'Customs Clearance',
  version: '0.1.0',
  description: 'Automates customs clearance document processing: parsing, validation, and HS code classification.',
}

export { features } from './acl'
