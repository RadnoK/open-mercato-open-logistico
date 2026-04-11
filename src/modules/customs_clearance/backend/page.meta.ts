import React from 'react'
import { Ship } from 'lucide-react'

export const metadata = {
  requireAuth: true,
  requireFeatures: ['customs_clearance.view'],
  pageTitle: 'Customs Clearance',
  pageTitleKey: 'customs_clearance.nav.title',
  pageGroup: 'Customs Clearance',
  pageGroupKey: 'customs_clearance.nav.title',
  pageOrder: 100,
  icon: React.createElement(Ship, { className: 'size-4' }),
}
