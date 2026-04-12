"use client"
import * as React from 'react'
import { Page, PageHeader, PageBody } from '@open-mercato/ui/backend/Page'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Spinner } from '@open-mercato/ui/primitives/spinner'
import { LoadingMessage, ErrorMessage } from '@open-mercato/ui/backend/detail'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { apiCall } from '@open-mercato/ui/backend/utils/apiCall'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { useRouter } from 'next/navigation'
import { cn } from '@open-mercato/shared/lib/utils'
import { FileText, CheckCircle, XCircle, AlertTriangle, ChevronDown, Trash2, RefreshCw, AlertCircle, Circle, ExternalLink } from 'lucide-react'
import { useAppEvent } from '@open-mercato/ui/backend/injection/useAppEvent'
import { MobileWorkflowTimeline, type TimelineStep } from '@open-mercato/core/modules/workflows/components/mobile/MobileWorkflowTimeline'

// ─── Types ───────────────────────────────────────────────────────────────────

type ClearanceStatus = 'draft' | 'parsing' | 'parsed' | 'verified' | 'classifying' | 'completed' | 'failed'

type ClearanceDocument = {
  id: string
  documentType: 'bill_of_lading' | 'commercial_invoice' | 'packing_list'
  attachmentId: string | null
  rawText: string | null
  extractedData: Record<string, unknown> | null
  extractionErrors: string[] | null
}

type ConsistencyCheckResult = {
  field: string
  source1: string
  source2: string
  value1: string | number
  value2: string | number
  status: 'match' | 'mismatch' | 'warning'
  tolerance?: string
  message?: string
}

type HsCodeSuggestion = {
  code: string
  description: string
  confidence: 'high' | 'medium' | 'low'
  reasoning: string
  dutyRate?: string
}

type HsSearchStatus = 'pending' | 'running' | 'done' | 'failed'

type ClearanceItem = {
  id: string
  description: string
  descriptionPl: string | null
  quantity: number | null
  unitPrice: number | null
  totalValue: number | null
  currency: string | null
  grossWeight: number | null
  netWeight: number | null
  hsCodeSuggestions: HsCodeSuggestion[] | null
  selectedHsCode: string | null
  selectedHsDescription: string | null
  hsSearchStatus: HsSearchStatus
  hsSearchError: string | null
}

type WorkflowStep = {
  stepId: string
  stepName: string
  stepType: string
  status: string
  enteredAt: string | null
  exitedAt: string | null
}

type WorkflowUserTask = {
  id: string
  taskName: string
  status: string
}

type WorkflowData = {
  workflowInstanceId: string
  workflowStatus: string
  workflowCurrentStepId: string
  workflowSteps: WorkflowStep[]
  workflowUserTask: WorkflowUserTask | null
}

type ClearanceRequest = {
  id: string
  title: string
  status: ClearanceStatus
  consistencyReport: ConsistencyCheckResult[] | null
  documents: ClearanceDocument[]
  items: ClearanceItem[]
  created_at: string
  workflow: WorkflowData | null
}

// ─── Status Badge ────────────────────────────────────────────────────────────

const statusVariant: Record<ClearanceStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  draft: 'outline',
  parsing: 'secondary',
  parsed: 'secondary',
  verified: 'default',
  classifying: 'secondary',
  completed: 'default',
  failed: 'destructive',
}

// ─── Tab Components ──────────────────────────────────────────────────────────

function DocumentsTab({ documents }: { documents: ClearanceDocument[] }) {
  const t = useT()
  const docTypeLabels: Record<string, string> = {
    bill_of_lading: t('customs_clearance.doctype.bill_of_lading', 'Bill of Lading'),
    commercial_invoice: t('customs_clearance.doctype.commercial_invoice', 'Commercial Invoice'),
    packing_list: t('customs_clearance.doctype.packing_list', 'Packing List'),
  }

  return (
    <div className="space-y-6">
      {documents.map((doc) => (
        <div key={doc.id} className="rounded-lg border">
          <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
            <FileText className="size-4" />
            <h3 className="font-medium">{docTypeLabels[doc.documentType] || doc.documentType}</h3>
          </div>
          <div className="p-4">
            {doc.rawText ? (
              <pre className="max-h-64 overflow-auto rounded bg-muted/30 p-3 text-xs leading-relaxed">{doc.rawText}</pre>
            ) : (
              <p className="text-sm text-muted-foreground">{t('customs_clearance.detail.no_text', 'No extracted text available')}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function ParsedDataTab({ documents }: { documents: ClearanceDocument[] }) {
  const t = useT()
  const docTypeLabels: Record<string, string> = {
    bill_of_lading: t('customs_clearance.doctype.bill_of_lading', 'Bill of Lading'),
    commercial_invoice: t('customs_clearance.doctype.commercial_invoice', 'Commercial Invoice'),
    packing_list: t('customs_clearance.doctype.packing_list', 'Packing List'),
  }

  const renderValue = (value: unknown): React.ReactNode => {
    if (value === null || value === undefined) return <span className="text-muted-foreground">—</span>
    if (typeof value === 'object' && !Array.isArray(value)) {
      return (
        <div className="space-y-1 pl-4 border-l-2 border-muted">
          {Object.entries(value as Record<string, unknown>).map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <span className="text-xs font-medium text-muted-foreground min-w-[120px]">{k}:</span>
              <span className="text-xs">{renderValue(v)}</span>
            </div>
          ))}
        </div>
      )
    }
    if (Array.isArray(value)) {
      return (
        <div className="space-y-2">
          {value.map((item, i) => (
            <div key={i} className="rounded border p-2 text-xs">
              {typeof item === 'object' ? renderValue(item) : String(item)}
            </div>
          ))}
        </div>
      )
    }
    return <span className="text-sm">{String(value)}</span>
  }

  return (
    <div className="space-y-6">
      {documents.map((doc) => (
        <div key={doc.id} className="rounded-lg border">
          <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
            <FileText className="size-4" />
            <h3 className="font-medium">{docTypeLabels[doc.documentType] || doc.documentType}</h3>
            {doc.extractionErrors && doc.extractionErrors.length > 0 && (
              <Badge
                variant="destructive"
                className="ml-auto cursor-help"
                title={doc.extractionErrors.join('\n')}
              >
                {doc.extractionErrors.length} {t('customs_clearance.detail.errors', 'errors')}
              </Badge>
            )}
          </div>
          <div className="p-4">
            {doc.extractedData ? (
              <div className="space-y-2">
                {Object.entries(doc.extractedData).map(([key, value]) => (
                  <div key={key} className="flex gap-4 border-b border-muted/50 pb-2 last:border-0">
                    <span className="min-w-[180px] text-sm font-medium text-muted-foreground">{key}</span>
                    <div className="flex-1">{renderValue(value)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('customs_clearance.detail.no_data', 'No parsed data available')}</p>
            )}
            {doc.extractionErrors && doc.extractionErrors.length > 0 && (
              <div className="mt-3 space-y-1 rounded border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/30">
                <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                  {t('customs_clearance.detail.extraction_errors', 'Extraction errors')}:
                </p>
                {doc.extractionErrors.map((err, i) => (
                  <p key={i} className="text-xs text-red-600 dark:text-red-400">{err}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function ConsistencyReportTable({ rows, title }: { rows: ConsistencyCheckResult[]; title: string }) {
  const t = useT()

  const statusIcon = (status: ConsistencyCheckResult['status']) => {
    switch (status) {
      case 'match': return <CheckCircle className="size-4 text-green-600" />
      case 'mismatch': return <XCircle className="size-4 text-red-600" />
      case 'warning': return <AlertTriangle className="size-4 text-yellow-600" />
    }
  }

  if (rows.length === 0) return null

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      <div className="rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.consistency.field', 'Field')}</th>
              <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.consistency.source1', 'Source 1')}</th>
              <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.consistency.value1', 'Value 1')}</th>
              <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.consistency.source2', 'Source 2')}</th>
              <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.consistency.value2', 'Value 2')}</th>
              <th className="px-4 py-2 text-center font-medium">{t('customs_clearance.consistency.status', 'Status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <React.Fragment key={i}>
                <tr className={cn(
                  'border-b last:border-0',
                  row.status === 'mismatch' && 'bg-red-50 dark:bg-red-950/20',
                  row.status === 'warning' && 'bg-yellow-50 dark:bg-yellow-950/20',
                )}>
                  <td className="px-4 py-2 font-medium">{row.field}</td>
                  <td className="px-4 py-2 text-muted-foreground">{row.source1}</td>
                  <td className={cn('px-4 py-2', row.status === 'mismatch' && 'font-semibold text-red-700 dark:text-red-400')}>{String(row.value1)}</td>
                  <td className="px-4 py-2 text-muted-foreground">{row.source2}</td>
                  <td className={cn('px-4 py-2', row.status === 'mismatch' && 'font-semibold text-red-700 dark:text-red-400')}>{String(row.value2)}</td>
                  <td className="px-4 py-2 text-center">{statusIcon(row.status)}</td>
                </tr>
                {row.message && row.status !== 'match' && (
                  <tr className={cn(
                    row.status === 'mismatch' && 'bg-red-50 dark:bg-red-950/20',
                    row.status === 'warning' && 'bg-yellow-50 dark:bg-yellow-950/20',
                  )}>
                    <td colSpan={6} className={cn(
                      'px-4 pb-2 text-xs',
                      row.status === 'mismatch' ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground',
                    )}>
                      {row.message}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ConsistencyTab({ report }: { report: ConsistencyCheckResult[] | null }) {
  const t = useT()

  if (!report || report.length === 0) {
    return (
      <p className="py-8 text-center text-muted-foreground">
        {t('customs_clearance.detail.no_report', 'Consistency report not yet available')}
      </p>
    )
  }

  const counts = {
    match: report.filter((r) => r.status === 'match').length,
    mismatch: report.filter((r) => r.status === 'mismatch').length,
    warning: report.filter((r) => r.status === 'warning').length,
  }

  // Separate header-level checks from item-level checks
  const headerFields = new Set([
    'Total Gross Weight (kg)',
    'Total Net Weight (kg)',
    'Total Packages',
    'Shipper / Seller Name',
    'Shipper / Seller Address',
    'Consignee / Buyer Name',
    'Consignee / Buyer Address',
  ])
  const headerRows = report.filter((r) => headerFields.has(r.field))
  const itemRows = report.filter((r) => !headerFields.has(r.field))

  // Sort: mismatches first, then warnings, then matches
  const statusOrder = { mismatch: 0, warning: 1, match: 2 }
  const sortByStatus = (a: ConsistencyCheckResult, b: ConsistencyCheckResult) =>
    statusOrder[a.status] - statusOrder[b.status]
  headerRows.sort(sortByStatus)
  itemRows.sort(sortByStatus)

  return (
    <div className="space-y-6">
      {/* Summary banner */}
      {counts.mismatch > 0 ? (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 dark:border-red-900 dark:bg-red-950/30">
          <XCircle className="size-5 text-red-600" />
          <p className="text-sm font-medium text-red-800 dark:text-red-300">
            {t('customs_clearance.consistency.mismatch_banner', '{count} discrepancies found — review before proceeding').replace('{count}', String(counts.mismatch))}
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 dark:border-green-900 dark:bg-green-950/30">
          <CheckCircle className="size-5 text-green-600" />
          <p className="text-sm font-medium text-green-800 dark:text-green-300">
            {t('customs_clearance.consistency.all_match_banner', 'All cross-document checks passed')}
          </p>
        </div>
      )}

      {/* Counters */}
      <div className="flex gap-4">
        <Badge variant="outline" className="gap-1">
          <CheckCircle className="size-3 text-green-600" />
          {counts.match} {t('customs_clearance.consistency.matches', 'matches')}
        </Badge>
        <Badge variant="outline" className="gap-1">
          <XCircle className="size-3 text-red-600" />
          {counts.mismatch} {t('customs_clearance.consistency.mismatches', 'mismatches')}
        </Badge>
        <Badge variant="outline" className="gap-1">
          <AlertTriangle className="size-3 text-yellow-600" />
          {counts.warning} {t('customs_clearance.consistency.warnings', 'warnings')}
        </Badge>
      </div>

      {/* Header-level checks */}
      <ConsistencyReportTable
        rows={headerRows}
        title={t('customs_clearance.consistency.header_checks', 'Document-Level Checks')}
      />

      {/* Item-level checks */}
      <ConsistencyReportTable
        rows={itemRows}
        title={t('customs_clearance.consistency.item_checks', 'Item-Level Checks')}
      />
    </div>
  )
}

function HsClassificationTab({ items, clearanceId, onComplete }: { items: ClearanceItem[]; clearanceId: string; onComplete: () => void }) {
  const t = useT()
  const [expandedItem, setExpandedItem] = React.useState<string | null>(null)
  const [localItems, setLocalItems] = React.useState(items)
  const [retrying, setRetrying] = React.useState(false)

  React.useEffect(() => {
    setLocalItems(items)
  }, [items])

  useAppEvent(
    'customs_clearance.clearance.hs_suggest_*',
    (event) => {
      const payload = event.payload as Record<string, unknown> | null
      if (!payload || payload.clearanceId !== clearanceId) return

      if (event.id === 'customs_clearance.clearance.hs_suggest_started') {
        setLocalItems((prev) =>
          prev.map((item) =>
            item.hsSearchStatus === 'failed' || item.hsSearchStatus === 'pending'
              ? { ...item, hsSearchStatus: 'running', hsSearchError: null }
              : item,
          ),
        )
        return
      }

      if (event.id === 'customs_clearance.clearance.hs_suggest_item_done') {
        const itemId = payload.itemId as string
        const status = payload.status as 'done' | 'failed'
        const suggestions = payload.hsCodeSuggestions as HsCodeSuggestion[] | undefined
        const error = payload.error as string | undefined
        setLocalItems((prev) =>
          prev.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  hsSearchStatus: status,
                  hsCodeSuggestions:
                    status === 'done' && suggestions ? suggestions : item.hsCodeSuggestions,
                  hsSearchError: status === 'failed' ? error ?? null : null,
                }
              : item,
          ),
        )
      }
    },
    [clearanceId],
  )

  const handleRetryFailed = async () => {
    setRetrying(true)
    const res = await apiCall<{ error?: string; queued?: boolean }>(
      `/api/customs_clearance/clearances/${clearanceId}/suggest-hs-codes`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onlyFailed: true }),
      },
      { fallback: null },
    )
    setRetrying(false)
    if (!res.ok) {
      flash(res.result?.error || t('customs_clearance.hs.retry_error', 'Failed to queue retry'), 'error')
      return
    }
    flash(t('customs_clearance.hs.retry_queued', 'Retry queued'), 'success')
    setLocalItems((prev) =>
      prev.map((item) =>
        item.hsSearchStatus === 'failed'
          ? { ...item, hsSearchStatus: 'running', hsSearchError: null }
          : item,
      ),
    )
  }

  const handleSelect = async (itemId: string, suggestion: HsCodeSuggestion) => {
    const res = await apiCall<{ error?: string }>(
      `/api/customs_clearance/clearances/${clearanceId}/items/${itemId}/hs-code`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hsCode: suggestion.code, hsDescription: suggestion.description }),
      },
      { fallback: null },
    )
    if (!res.ok) {
      flash(res.result?.error || t('customs_clearance.hs.select_error', 'Failed to save HS code'), 'error')
      return
    }
    setLocalItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, selectedHsCode: suggestion.code, selectedHsDescription: suggestion.description }
          : item,
      ),
    )
    flash(t('customs_clearance.hs.selected', 'HS code selected'), 'success')
  }

  const doneCount = localItems.filter((item) => item.hsSearchStatus === 'done').length
  const failedCount = localItems.filter((item) => item.hsSearchStatus === 'failed').length
  const runningCount = localItems.filter((item) => item.hsSearchStatus === 'running').length
  const total = localItems.length
  const progressPct = total === 0 ? 0 : Math.round((doneCount / total) * 100)
  const allClassified =
    total > 0 &&
    localItems.every((item) => item.hsSearchStatus === 'done' && item.selectedHsCode)
  const [completing, setCompleting] = React.useState(false)

  const handleComplete = async () => {
    setCompleting(true)
    const res = await apiCall<{ error?: string }>(
      `/api/customs_clearance/clearances/${clearanceId}/complete`,
      { method: 'POST' },
      { fallback: null },
    )
    if (!res.ok) {
      flash(res.result?.error || t('customs_clearance.complete.error', 'Failed to complete classification'), 'error')
      setCompleting(false)
      return
    }
    flash(t('customs_clearance.complete.success', 'Classification completed'), 'success')
    setCompleting(false)
    onComplete()
  }

  const confidenceBadge = (confidence: string) => {
    const variant = confidence === 'high' ? 'default' : confidence === 'medium' ? 'secondary' : 'outline'
    return <Badge variant={variant}>{confidence}</Badge>
  }

  const renderStatusIcon = (item: ClearanceItem) => {
    if (item.selectedHsCode) {
      return <CheckCircle className="size-5 shrink-0 text-green-600" />
    }
    if (item.hsSearchStatus === 'running') {
      return <Spinner className="size-5 shrink-0 text-blue-600" />
    }
    if (item.hsSearchStatus === 'failed') {
      return <AlertCircle className="size-5 shrink-0 text-red-600" />
    }
    if (item.hsSearchStatus === 'done') {
      return <CheckCircle className="size-5 shrink-0 text-muted-foreground" />
    }
    return <Circle className="size-5 shrink-0 text-muted-foreground/30" />
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-muted/20 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1">
            <p className="text-sm font-medium">
              {t('customs_clearance.hs.progress', 'HS classification progress')}:{' '}
              <span className="font-mono">
                {doneCount}/{total}
              </span>
              {runningCount > 0 && (
                <span className="ml-2 text-xs text-muted-foreground">
                  · {runningCount} {t('customs_clearance.hs.running', 'running')}
                </span>
              )}
              {failedCount > 0 && (
                <span className="ml-2 text-xs text-red-600">
                  · {failedCount} {t('customs_clearance.hs.failed', 'failed')}
                </span>
              )}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          {failedCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetryFailed}
              disabled={retrying}
            >
              {retrying ? <Spinner className="size-4" /> : <RefreshCw className="size-4" />}
              {t('customs_clearance.hs.retry_failed', 'Retry failed')}
            </Button>
          )}
        </div>
      </div>

      {localItems.map((item) => (
        <div key={item.id} className="rounded-lg border">
          <div
            className="flex cursor-pointer items-center gap-3 px-4 py-3"
            onClick={() => setExpandedItem(expandedItem === item.id ? null : item.id)}
          >
            {renderStatusIcon(item)}
            <div className="flex-1">
              <p className="font-medium">{item.description}</p>
              {item.descriptionPl && (
                <p className="text-xs text-muted-foreground">PL: {item.descriptionPl}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {item.quantity} {t('customs_clearance.hs.pcs', 'pcs')} · {item.totalValue} {item.currency} · {item.grossWeight} kg
              </p>
            </div>
            {item.selectedHsCode && (
              <Badge variant="default" className="font-mono">{item.selectedHsCode}</Badge>
            )}
            <ChevronDown className={cn('size-4 transition-transform', expandedItem === item.id && 'rotate-180')} />
          </div>

          {expandedItem === item.id && (
            <div className="border-t px-4 py-3">
              {item.hsSearchStatus === 'pending' && (
                <p className="py-2 text-sm text-muted-foreground">
                  {t('customs_clearance.hs.pending', 'Waiting to analyze...')}
                </p>
              )}

              {item.hsSearchStatus === 'running' && (
                <div className="flex items-center gap-2 py-4">
                  <Spinner />
                  <span className="text-sm text-muted-foreground">
                    {t('customs_clearance.hs.searching', 'Searching ISZTAR4...')}
                  </span>
                </div>
              )}

              {item.hsSearchStatus === 'failed' && (
                <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <p className="font-medium">
                    {t('customs_clearance.hs.failed_label', 'Classification failed')}
                  </p>
                  {item.hsSearchError && (
                    <p className="mt-1 text-xs text-red-700">{item.hsSearchError}</p>
                  )}
                  <p className="mt-2 text-xs text-red-700">
                    {t('customs_clearance.hs.retry_hint', 'Use "Retry failed" above to try again.')}
                  </p>
                </div>
              )}

              {item.hsSearchStatus === 'done' && item.hsCodeSuggestions && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t('customs_clearance.hs.suggestions', 'Suggested HS Codes')}
                  </p>
                  {item.hsCodeSuggestions.map((suggestion) => (
                    <div
                      key={suggestion.code}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded border p-3 transition-colors hover:bg-muted/50',
                        item.selectedHsCode === suggestion.code && 'border-primary bg-primary/5',
                      )}
                      onClick={() => handleSelect(item.id, suggestion)}
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-medium">{suggestion.code}</span>
                          {confidenceBadge(suggestion.confidence)}
                          {suggestion.dutyRate && (
                            <span className="text-xs text-muted-foreground">
                              {t('customs_clearance.hs.duty', 'Duty')}: {suggestion.dutyRate}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm">{suggestion.description}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{suggestion.reasoning}</p>
                      </div>
                      {item.selectedHsCode === suggestion.code && (
                        <CheckCircle className="size-5 shrink-0 text-primary" />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}

      <div className="border-t pt-4">
        <div className="mb-4 rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.hs.item', 'Item')}</th>
                <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.hs.hs_code', 'HS Code')}</th>
                <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.hs.description', 'Description')}</th>
              </tr>
            </thead>
            <tbody>
              {localItems.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="px-4 py-2">{item.description}</td>
                  <td className="px-4 py-2 font-mono">{item.selectedHsCode || '—'}</td>
                  <td className="px-4 py-2 text-muted-foreground">{item.selectedHsDescription || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <Button type="button" disabled={!allClassified || completing} onClick={handleComplete}>
            {completing && <Spinner />}
            {t('customs_clearance.hs.complete', 'Complete Classification')}
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Workflow Progress ──────────────────────────────────────────────────────

const WORKFLOW_STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  RUNNING: 'secondary',
  COMPLETED: 'default',
  FAILED: 'destructive',
  CANCELLED: 'outline',
  PAUSED: 'outline',
  WAITING_FOR_ACTIVITIES: 'secondary',
  COMPENSATING: 'destructive',
}

/** All steps defined in the workflow definition (setup.ts), in execution order. */
const WORKFLOW_STEP_ORDER = [
  'start', 'extract_text', 'classify_documents', 'parse_documents',
  'verify_consistency', 'suggest_hs', 'classify_hs', 'end',
]

function mapStepStatus(stepStatus: string): TimelineStep['status'] {
  switch (stepStatus) {
    case 'COMPLETED': return 'completed'
    case 'ACTIVE': return 'active'
    case 'FAILED': return 'failed'
    case 'SKIPPED': return 'skipped'
    default: return 'pending'
  }
}

function WorkflowProgressPanel({ workflow }: { workflow: WorkflowData }) {
  const t = useT()

  // Build a map of step statuses from the StepInstance records
  const stepStatusMap = new Map<string, { status: string; enteredAt: string | null; exitedAt: string | null }>()
  for (const s of workflow.workflowSteps) {
    stepStatusMap.set(s.stepId, { status: s.status, enteredAt: s.enteredAt, exitedAt: s.exitedAt })
  }

  const timelineSteps: TimelineStep[] = WORKFLOW_STEP_ORDER.map((stepId) => {
    const instance = stepStatusMap.get(stepId)
    let duration: string | null = null
    if (instance?.enteredAt && instance.exitedAt) {
      const ms = new Date(instance.exitedAt).getTime() - new Date(instance.enteredAt).getTime()
      duration = ms < 1000 ? `${ms}ms` : ms < 60000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 60000)}m`
    }

    return {
      id: stepId,
      label: instance
        ? workflow.workflowSteps.find((s) => s.stepId === stepId)?.stepName ?? stepId
        : stepId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      type: instance
        ? workflow.workflowSteps.find((s) => s.stepId === stepId)?.stepType ?? 'AUTOMATED'
        : 'AUTOMATED',
      status: instance ? mapStepStatus(instance.status) : 'pending',
      duration,
    }
  })

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          {t('customs_clearance.workflow.title', 'Workflow Progress')}
        </h3>
        <div className="flex items-center gap-2">
          <Badge variant={WORKFLOW_STATUS_VARIANT[workflow.workflowStatus] ?? 'outline'}>
            {workflow.workflowStatus}
          </Badge>
          <a
            href={`/backend/workflows/instances/${workflow.workflowInstanceId}`}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {t('customs_clearance.workflow.view_full', 'View full workflow')}
            <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
      <MobileWorkflowTimeline steps={timelineSteps} />
    </div>
  )
}

// ─── Tabs ────────────────────────────────────────────────────────────────────

type TabId = 'documents' | 'parsed' | 'consistency' | 'classification'

const TABS: { id: TabId; labelKey: string; defaultLabel: string }[] = [
  { id: 'documents', labelKey: 'customs_clearance.tabs.documents', defaultLabel: 'Documents' },
  { id: 'parsed', labelKey: 'customs_clearance.tabs.parsed', defaultLabel: 'Parsed Data' },
  { id: 'consistency', labelKey: 'customs_clearance.tabs.consistency', defaultLabel: 'Consistency Report' },
  { id: 'classification', labelKey: 'customs_clearance.tabs.classification', defaultLabel: 'HS Classification' },
]

// ─── Main Page ───────────────────────────────────────────────────────────────

/** Map snake_case API response to camelCase frontend types */
function mapApiResponse(raw: Record<string, unknown>): ClearanceRequest {
  const workflowSteps = raw.workflow_steps as Record<string, unknown>[] | undefined
  return {
    id: raw.id as string,
    title: raw.title as string,
    status: raw.status as ClearanceStatus,
    created_at: raw.created_at as string,
    consistencyReport: Array.isArray(raw.consistency_report) ? raw.consistency_report as ConsistencyCheckResult[] : null,
    workflow: raw.workflow_instance_id
      ? {
          workflowInstanceId: raw.workflow_instance_id as string,
          workflowStatus: raw.workflow_status as string,
          workflowCurrentStepId: raw.workflow_current_step_id as string,
          workflowSteps: (workflowSteps ?? []).map((s) => ({
            stepId: s.step_id as string,
            stepName: s.step_name as string,
            stepType: s.step_type as string,
            status: s.status as string,
            enteredAt: (s.entered_at as string) ?? null,
            exitedAt: (s.exited_at as string) ?? null,
          })),
          workflowUserTask: raw.workflow_user_task
            ? {
                id: (raw.workflow_user_task as Record<string, unknown>).id as string,
                taskName: (raw.workflow_user_task as Record<string, unknown>).task_name as string,
                status: (raw.workflow_user_task as Record<string, unknown>).status as string,
              }
            : null,
        }
      : null,
    documents: ((raw.documents as Record<string, unknown>[]) ?? []).map((d) => ({
      id: d.id as string,
      documentType: d.document_type as ClearanceDocument['documentType'],
      attachmentId: (d.attachment_id as string) ?? null,
      rawText: (d.raw_text as string) ?? null,
      extractedData: (d.extracted_data as Record<string, unknown>) ?? null,
      extractionErrors: (d.extraction_errors as string[]) ?? null,
    })),
    items: ((raw.items as Record<string, unknown>[]) ?? []).map((i) => ({
      id: i.id as string,
      description: i.description as string,
      descriptionPl: (i.description_pl as string) ?? null,
      quantity: i.quantity != null ? Number(i.quantity) : null,
      unitPrice: i.unit_price != null ? Number(i.unit_price) : null,
      totalValue: i.total_value != null ? Number(i.total_value) : null,
      currency: (i.currency as string) ?? null,
      grossWeight: i.gross_weight != null ? Number(i.gross_weight) : null,
      netWeight: i.net_weight != null ? Number(i.net_weight) : null,
      hsCodeSuggestions: (i.hs_code_suggestions as HsCodeSuggestion[]) ?? null,
      selectedHsCode: (i.selected_hs_code as string) ?? null,
      selectedHsDescription: (i.selected_hs_description as string) ?? null,
      hsSearchStatus: ((i.hs_search_status as HsSearchStatus) ?? 'pending'),
      hsSearchError: (i.hs_search_error as string) ?? null,
    })),
  }
}

export default function ClearanceDetailPage({ params }: { params: { id: string } }) {
  const t = useT()
  const router = useRouter()
  const [activeTab, setActiveTab] = React.useState<TabId>('documents')
  const [data, setData] = React.useState<ClearanceRequest | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [parsing, setParsing] = React.useState(false)

  const loadData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    const res = await apiCall<Record<string, unknown>>(
      `/api/customs_clearance/clearances/${params.id}`,
      { method: 'GET' },
      { fallback: null },
    )
    if (!res.ok || !res.result) {
      setError(t('customs_clearance.detail.load_error', 'Failed to load clearance request'))
      setLoading(false)
      return
    }
    setData(mapApiResponse(res.result))
    setLoading(false)
  }, [params.id, t])

  React.useEffect(() => { loadData() }, [loadData])

  const handleParse = async () => {
    setParsing(true)
    const res = await apiCall<{ id?: string; status?: string; error?: string }>(
      `/api/customs_clearance/clearances/${params.id}/parse`,
      { method: 'POST' },
      { fallback: null },
    )
    if (!res.ok) {
      flash(res.result?.error || t('customs_clearance.parse.error', 'Failed to parse documents'), 'error')
      setParsing(false)
      return
    }
    flash(t('customs_clearance.parse.success', 'Documents parsed successfully'), 'success')
    setParsing(false)
    await loadData()
  }

  const handleDelete = async () => {
    if (!window.confirm(t('customs_clearance.delete.confirm', 'Are you sure you want to delete this clearance request?'))) return
    const res = await apiCall<{ error?: string }>(
      `/api/customs_clearance/clearances?id=${params.id}`,
      { method: 'DELETE' },
      { fallback: null },
    )
    if (!res.ok) {
      flash(res.result?.error || t('customs_clearance.delete.error', 'Failed to delete'), 'error')
      return
    }
    flash(t('customs_clearance.delete.success', 'Clearance deleted'), 'success')
    router.push('/backend/customs_clearance')
  }

  if (loading) {
    return (
      <Page>
        <PageHeader title={t('customs_clearance.detail.title', 'Clearance Detail')} />
        <PageBody><LoadingMessage label={t('customs_clearance.detail.loading', 'Loading clearance...')} /></PageBody>
      </Page>
    )
  }

  if (error || !data) {
    return (
      <Page>
        <PageHeader title={t('customs_clearance.detail.title', 'Clearance Detail')} />
        <PageBody><ErrorMessage label={error || t('customs_clearance.detail.not_found', 'Clearance request not found')} /></PageBody>
      </Page>
    )
  }

  return (
    <Page>
      <PageHeader
        title={data.title}
        actions={
          <div className="flex items-center gap-3">
            <Badge
              variant={statusVariant[data.status]}
              className={data.status === 'failed' ? 'cursor-help' : undefined}
              title={data.status === 'failed'
                ? data.documents
                    .filter((d) => d.extractionErrors?.length)
                    .map((d) => `${d.documentType}: ${d.extractionErrors!.join('; ')}`)
                    .join('\n') || undefined
                : undefined}
            >
              {t(`customs_clearance.status.${data.status}`, data.status)}
            </Badge>
            {data.status === 'draft' && (
              <Button type="button" disabled={parsing} onClick={handleParse}>
                {parsing && <Spinner />}
                {t('customs_clearance.actions.parse', 'Parse Documents')}
              </Button>
            )}
            {(data.status === 'failed' || data.status === 'parsed') && (
              <Button type="button" variant="outline" disabled={parsing} onClick={handleParse}>
                {parsing ? <Spinner /> : <RefreshCw className="size-4" />}
                {t('customs_clearance.actions.retry_parse', 'Retry Parsing')}
              </Button>
            )}
            <Button type="button" variant="destructive" size="sm" onClick={handleDelete}>
              <Trash2 className="size-4" />
              {t('customs_clearance.actions.delete', 'Delete')}
            </Button>
            <Button type="button" variant="outline" onClick={() => router.push('/backend/customs_clearance')}>
              {t('customs_clearance.actions.back', 'Back to list')}
            </Button>
          </div>
        }
      />
      <PageBody>
        <div className="space-y-6">
          {data.workflow && <WorkflowProgressPanel workflow={data.workflow} />}

          <div className="flex gap-1 border-b">
            {TABS.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                variant="ghost"
                size="sm"
                className={cn(
                  'h-auto rounded-none border-b-2 px-4 py-2 hover:bg-transparent',
                  activeTab === tab.id
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground',
                )}
                onClick={() => setActiveTab(tab.id)}
              >
                {t(tab.labelKey, tab.defaultLabel)}
              </Button>
            ))}
          </div>

          {activeTab === 'documents' && <DocumentsTab documents={data.documents} />}
          {activeTab === 'parsed' && <ParsedDataTab documents={data.documents} />}
          {activeTab === 'consistency' && <ConsistencyTab report={data.consistencyReport} />}
          {activeTab === 'classification' && <HsClassificationTab items={data.items} clearanceId={data.id} onComplete={loadData} />}
        </div>
      </PageBody>
    </Page>
  )
}

