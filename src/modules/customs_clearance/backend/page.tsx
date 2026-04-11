"use client"
import * as React from 'react'
import { Page, PageHeader, PageBody } from '@open-mercato/ui/backend/Page'
import { DataTable } from '@open-mercato/ui/backend/DataTable'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { useRouter } from 'next/navigation'
import type { ColumnDef } from '@tanstack/react-table'

type ClearanceStatus = 'draft' | 'parsing' | 'parsed' | 'verified' | 'classifying' | 'completed' | 'failed'

type ClearanceRow = {
  id: string
  title: string
  status: ClearanceStatus
  created_at: string
  itemsCount: number
  totalValue: number | null
  currency: string | null
}

const statusVariant: Record<ClearanceStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  draft: 'outline',
  parsing: 'secondary',
  parsed: 'secondary',
  verified: 'default',
  classifying: 'secondary',
  completed: 'default',
  failed: 'destructive',
}

// Mock data — will be replaced with apiCall once backend API is ready
const mockData: ClearanceRow[] = [
  {
    id: '1',
    title: 'B/L SZSY26010596',
    status: 'completed',
    created_at: '2026-04-10T14:30:00Z',
    itemsCount: 3,
    totalValue: 45200.00,
    currency: 'USD',
  },
  {
    id: '2',
    title: 'B/L MSKU7294561',
    status: 'classifying',
    created_at: '2026-04-11T08:15:00Z',
    itemsCount: 5,
    totalValue: 128750.00,
    currency: 'EUR',
  },
  {
    id: '3',
    title: 'B/L COSU6184320',
    status: 'parsed',
    created_at: '2026-04-11T09:00:00Z',
    itemsCount: 2,
    totalValue: 18400.00,
    currency: 'USD',
  },
  {
    id: '4',
    title: 'B/L HLCU2039847',
    status: 'failed',
    created_at: '2026-04-11T09:30:00Z',
    itemsCount: 0,
    totalValue: null,
    currency: null,
  },
  {
    id: '5',
    title: 'B/L OOLU4182937',
    status: 'draft',
    created_at: '2026-04-11T10:00:00Z',
    itemsCount: 0,
    totalValue: null,
    currency: null,
  },
]

export default function ClearanceListPage() {
  const t = useT()
  const router = useRouter()
  const [rows] = React.useState(mockData)

  const columns: ColumnDef<ClearanceRow>[] = React.useMemo(() => [
    {
      accessorKey: 'title',
      header: t('customs_clearance.list.column.title', 'Title'),
    },
    {
      accessorKey: 'status',
      header: t('customs_clearance.list.column.status', 'Status'),
      cell: ({ row }) => {
        const status = row.original.status
        return (
          <Badge variant={statusVariant[status]}>
            {t(`customs_clearance.status.${status}`, status)}
          </Badge>
        )
      },
    },
    {
      accessorKey: 'created_at',
      header: t('customs_clearance.list.column.created', 'Created'),
      cell: ({ row }) => new Date(row.original.created_at).toLocaleDateString(),
    },
    {
      accessorKey: 'itemsCount',
      header: t('customs_clearance.list.column.items', 'Items'),
    },
    {
      accessorKey: 'totalValue',
      header: t('customs_clearance.list.column.value', 'Total Value'),
      cell: ({ row }) => {
        const { totalValue, currency } = row.original
        if (totalValue == null) return '—'
        return `${totalValue.toLocaleString()} ${currency}`
      },
    },
  ], [t])

  const toolbar = (
    <div className="flex items-center gap-2">
      <Button variant="outline" onClick={() => router.push('/backend/customs_clearance/clearances/batch')}>
        {t('customs_clearance.list.actions.batch', 'Batch Upload')}
      </Button>
      <Button onClick={() => router.push('/backend/customs_clearance/clearances/new')}>
        {t('customs_clearance.list.actions.new', 'New Clearance')}
      </Button>
    </div>
  )

  return (
    <Page>
      <PageHeader title={t('customs_clearance.list.title', 'Customs Clearance')} actions={toolbar} />
      <PageBody>
        <DataTable
          columns={columns}
          data={rows}
          onRowClick={(row) => router.push(`/backend/customs_clearance/clearances/${row.id}`)}
          perspective={{ tableId: 'customs_clearance.clearances.list' }}
        />
      </PageBody>
    </Page>
  )
}
