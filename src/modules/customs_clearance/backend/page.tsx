"use client"
import * as React from 'react'
import { Page, PageHeader, PageBody } from '@open-mercato/ui/backend/Page'
import { DataTable } from '@open-mercato/ui/backend/DataTable'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { LoadingMessage, ErrorMessage } from '@open-mercato/ui/backend/detail'
import { apiCall } from '@open-mercato/ui/backend/utils/apiCall'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { useRouter } from 'next/navigation'
import type { ColumnDef } from '@tanstack/react-table'

type ClearanceStatus = 'draft' | 'parsing' | 'parsed' | 'verified' | 'classifying' | 'completed' | 'failed'

type ClearanceRow = {
  id: string
  title: string
  status: ClearanceStatus
  created_at: string
}

type ListResponse = {
  items: ClearanceRow[]
  total: number
  page: number
  pageSize: number
  totalPages: number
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

export default function ClearanceListPage() {
  const t = useT()
  const router = useRouter()
  const [rows, setRows] = React.useState<ClearanceRow[]>([])
  const [totalCount, setTotalCount] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [pageSize] = React.useState(50)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const fetchData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    const res = await apiCall<ListResponse>(
      `/api/customs_clearance/clearances?page=${page}&pageSize=${pageSize}&sortField=created_at&sortDir=desc`,
      { method: 'GET' },
      { fallback: null },
    )
    if (!res.ok || !res.result) {
      setError('Failed to load clearance requests')
      setLoading(false)
      return
    }
    setRows(res.result.items)
    setTotalCount(res.result.total)
    setLoading(false)
  }, [page, pageSize])

  React.useEffect(() => { fetchData() }, [fetchData])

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

  if (loading) return <Page><PageHeader title={t('customs_clearance.list.title', 'Customs Clearance')} actions={toolbar} /><PageBody><LoadingMessage label={t('customs_clearance.list.loading', 'Loading clearances...')} /></PageBody></Page>
  if (error) return <Page><PageHeader title={t('customs_clearance.list.title', 'Customs Clearance')} actions={toolbar} /><PageBody><ErrorMessage label={error} /></PageBody></Page>

  return (
    <Page>
      <PageHeader title={t('customs_clearance.list.title', 'Customs Clearance')} actions={toolbar} />
      <PageBody>
        <DataTable
          columns={columns}
          data={rows}
          onRowClick={(row) => router.push(`/backend/customs_clearance/clearances/${row.id}`)}
          perspective={{ tableId: 'customs_clearance.clearances.list' }}
          pagination={{
            page,
            pageSize,
            total: totalCount,
            totalPages: Math.ceil(totalCount / pageSize),
            onPageChange: setPage,
          }}
        />
      </PageBody>
    </Page>
  )
}
