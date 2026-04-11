"use client"
import * as React from 'react'
import { Page, PageHeader, PageBody } from '@open-mercato/ui/backend/Page'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Spinner } from '@open-mercato/ui/primitives/spinner'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { useRouter } from 'next/navigation'
import { cn } from '@open-mercato/shared/lib/utils'
import { FileText, CheckCircle, XCircle, AlertTriangle, Search, ChevronDown } from 'lucide-react'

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
}

type ClearanceRequest = {
  id: string
  title: string
  status: ClearanceStatus
  consistencyReport: ConsistencyCheckResult[] | null
  documents: ClearanceDocument[]
  items: ClearanceItem[]
  created_at: string
}

// ─── Mock Data ───────────────────────────────────────────────────────────────

const mockData: ClearanceRequest = {
  id: '1',
  title: 'B/L SZSY26010596',
  status: 'classifying',
  created_at: '2026-04-11T08:15:00Z',
  documents: [
    {
      id: 'd1',
      documentType: 'bill_of_lading',
      attachmentId: 'att-1',
      rawText: 'BILL OF LADING\nB/L No: SZSY26010596\nShipper: Zhongshan Auto Parts Co., Ltd\nConsignee: AutoParts Import Sp. z o.o.\nPort of Loading: Shenzhen, China\nPort of Discharge: Gdansk, Poland\nVessel: MSC ANNA\nTotal Packages: 3\nGross Weight: 12,450 kg\n\nContainer MSKU7294561:\n1x Used Toyota Corolla 2019 VIN: JTDKN3DU5A0123456 Engine: 2ZR-FAE-1234567\n1x Used Honda Civic 2020 VIN: 2HGFC2F53LH567890 Engine: K20C2-9876543',
      extractedData: {
        blNumber: 'SZSY26010596',
        shipper: { name: 'Zhongshan Auto Parts Co., Ltd', address: 'Zhongshan, Guangdong, China' },
        consignee: { name: 'AutoParts Import Sp. z o.o.', address: 'ul. Portowa 15, 80-225 Gdansk' },
        vessel: 'MSC ANNA',
        portOfLoading: 'Shenzhen, China',
        portOfDischarge: 'Gdansk, Poland',
        containers: [{ number: 'MSKU7294561', sealNumber: 'SL-82934', type: '40HC' }],
        totalPackages: 3,
        grossWeightKg: 12450,
      },
      extractionErrors: null,
    },
    {
      id: 'd2',
      documentType: 'commercial_invoice',
      attachmentId: 'att-2',
      rawText: 'COMMERCIAL INVOICE\nInvoice No: INV-2026-0412\nDate: 2026-04-01\nSeller: Zhongshan Auto Parts Co., Ltd\nBuyer: AutoParts Import Sp. z o.o.\nCurrency: USD\n\n1. Used Toyota Corolla 2019 - 1 pc - $8,500.00 - Gross: 1,250 kg\n2. Used Honda Civic 2020 - 1 pc - $9,200.00 - Gross: 1,180 kg\n3. Spare Parts Assorted - 50 pcs - $550.00/pc - $27,500.00 - Gross: 10,020 kg\n\nTotal: $45,200.00\nTotal Gross Weight: 12,450 kg',
      extractedData: {
        invoiceNumber: 'INV-2026-0412',
        invoiceDate: '2026-04-01',
        seller: { name: 'Zhongshan Auto Parts Co., Ltd', country: 'China' },
        buyer: { name: 'AutoParts Import Sp. z o.o.' },
        currency: 'USD',
        items: [
          { description: 'Used Toyota Corolla 2019', quantity: 1, unitPrice: 8500, totalAmount: 8500, grossWeightKg: 1250, vin: 'JTDKN3DU5A0123456' },
          { description: 'Used Honda Civic 2020', quantity: 1, unitPrice: 9200, totalAmount: 9200, grossWeightKg: 1180, vin: '2HGFC2F53LH567890' },
          { description: 'Spare Parts Assorted', quantity: 50, unitPrice: 550, totalAmount: 27500, grossWeightKg: 10020 },
        ],
        totalAmount: 45200,
        totalGrossWeightKg: 12450,
      },
      extractionErrors: null,
    },
    {
      id: 'd3',
      documentType: 'packing_list',
      attachmentId: 'att-3',
      rawText: 'PACKING LIST\nSeller: Zhongshan Auto Parts Co., Ltd\nBuyer: AutoParts Import Sp. z o.o.\n\n1. Used Toyota Corolla 2019 - 1 pc - Gross: 1,250 kg - Net: 1,180 kg\n2. Used Honda Civic 2020 - 1 pc - Gross: 1,180 kg - Net: 1,120 kg\n3. Spare Parts Assorted - 50 pcs - Gross: 10,020 kg - Net: 9,800 kg\n\nTotal: 52 pcs\nTotal Gross: 12,450 kg\nTotal Net: 12,100 kg',
      extractedData: {
        seller: { name: 'Zhongshan Auto Parts Co., Ltd' },
        buyer: { name: 'AutoParts Import Sp. z o.o.' },
        items: [
          { description: 'Used Toyota Corolla 2019', quantity: 1, grossWeightKg: 1250, netWeightKg: 1180 },
          { description: 'Used Honda Civic 2020', quantity: 1, grossWeightKg: 1180, netWeightKg: 1120 },
          { description: 'Spare Parts Assorted', quantity: 50, grossWeightKg: 10020, netWeightKg: 9800 },
        ],
        totalQuantity: 52,
        totalGrossWeightKg: 12450,
        totalNetWeightKg: 12100,
      },
      extractionErrors: null,
    },
  ],
  consistencyReport: [
    { field: 'Total Gross Weight (kg)', source1: 'Bill of Lading', source2: 'Packing List', value1: 12450, value2: 12450, status: 'match' },
    { field: 'Total Gross Weight (kg)', source1: 'Bill of Lading', source2: 'Commercial Invoice', value1: 12450, value2: 12450, status: 'match' },
    { field: 'Total Packages', source1: 'Bill of Lading', source2: 'Packing List', value1: 3, value2: 52, status: 'mismatch', message: 'B/L counts 3 packages but Packing List counts 52 individual items' },
    { field: 'Sender / Shipper', source1: 'Bill of Lading', source2: 'Commercial Invoice', value1: 'Zhongshan Auto Parts Co., Ltd', value2: 'Zhongshan Auto Parts Co., Ltd', status: 'match' },
    { field: 'Receiver / Consignee', source1: 'Bill of Lading', source2: 'Commercial Invoice', value1: 'AutoParts Import Sp. z o.o.', value2: 'AutoParts Import Sp. z o.o.', status: 'match' },
    { field: 'Net Weight (kg)', source1: 'Packing List', source2: 'Commercial Invoice', value1: 12100, value2: '-', status: 'warning', message: 'Commercial Invoice does not specify total net weight' },
  ],
  items: [
    {
      id: 'item-1',
      description: 'Used Toyota Corolla 2019',
      descriptionPl: 'Uzywana Toyota Corolla 2019',
      quantity: 1,
      unitPrice: 8500,
      totalValue: 8500,
      currency: 'USD',
      grossWeight: 1250,
      netWeight: 1180,
      hsCodeSuggestions: [
        { code: '8703230090', description: 'Motor cars - cylinder capacity > 1500 cm3 but <= 3000 cm3', confidence: 'high', reasoning: 'Toyota Corolla with 1.8L engine falls in this range', dutyRate: '10%' },
        { code: '8703240090', description: 'Motor cars - cylinder capacity > 3000 cm3', confidence: 'low', reasoning: 'Only if engine exceeds 3.0L', dutyRate: '10%' },
      ],
      selectedHsCode: '8703230090',
      selectedHsDescription: 'Motor cars - cylinder capacity > 1500 cm3 but <= 3000 cm3',
    },
    {
      id: 'item-2',
      description: 'Used Honda Civic 2020',
      descriptionPl: 'Uzywana Honda Civic 2020',
      quantity: 1,
      unitPrice: 9200,
      totalValue: 9200,
      currency: 'USD',
      grossWeight: 1180,
      netWeight: 1120,
      hsCodeSuggestions: null,
      selectedHsCode: null,
      selectedHsDescription: null,
    },
    {
      id: 'item-3',
      description: 'Spare Parts Assorted',
      descriptionPl: 'Czesci zamienne rozne',
      quantity: 50,
      unitPrice: 550,
      totalValue: 27500,
      currency: 'USD',
      grossWeight: 10020,
      netWeight: 9800,
      hsCodeSuggestions: null,
      selectedHsCode: null,
      selectedHsDescription: null,
    },
  ],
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
              <Badge variant="destructive" className="ml-auto">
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
          </div>
        </div>
      ))}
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

  const statusIcon = (status: ConsistencyCheckResult['status']) => {
    switch (status) {
      case 'match': return <CheckCircle className="size-4 text-green-600" />
      case 'mismatch': return <XCircle className="size-4 text-red-600" />
      case 'warning': return <AlertTriangle className="size-4 text-yellow-600" />
    }
  }

  return (
    <div className="space-y-4">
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
            {report.map((row, i) => (
              <React.Fragment key={i}>
                <tr className={cn('border-b last:border-0', row.status === 'mismatch' && 'bg-red-50 dark:bg-red-950/20')}>
                  <td className="px-4 py-2 font-medium">{row.field}</td>
                  <td className="px-4 py-2 text-muted-foreground">{row.source1}</td>
                  <td className="px-4 py-2">{String(row.value1)}</td>
                  <td className="px-4 py-2 text-muted-foreground">{row.source2}</td>
                  <td className="px-4 py-2">{String(row.value2)}</td>
                  <td className="px-4 py-2 text-center">{statusIcon(row.status)}</td>
                </tr>
                {row.message && (
                  <tr className={cn(row.status === 'mismatch' && 'bg-red-50 dark:bg-red-950/20')}>
                    <td colSpan={6} className="px-4 pb-2 text-xs text-muted-foreground">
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

function HsClassificationTab({ items }: { items: ClearanceItem[] }) {
  const t = useT()
  const [loadingItem, setLoadingItem] = React.useState<string | null>(null)
  const [expandedItem, setExpandedItem] = React.useState<string | null>(null)
  const [localItems, setLocalItems] = React.useState(items)

  const handleSearch = async (itemId: string) => {
    setLoadingItem(itemId)
    // TODO: Replace with real API call
    // const result = await apiCall(`/api/customs-clearance/clearances/${clearanceId}/isztar/${itemId}`)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    setLocalItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? {
              ...item,
              hsCodeSuggestions: [
                { code: '8703230090', description: 'Motor cars - cylinder capacity > 1500 cm3 but <= 3000 cm3', confidence: 'high' as const, reasoning: 'Based on engine displacement', dutyRate: '10%' },
                { code: '8703240090', description: 'Motor cars - cylinder capacity > 3000 cm3', confidence: 'low' as const, reasoning: 'Alternative if engine exceeds 3.0L', dutyRate: '10%' },
              ],
            }
          : item,
      ),
    )
    setLoadingItem(null)
    setExpandedItem(itemId)
  }

  const handleSelect = async (itemId: string, suggestion: HsCodeSuggestion) => {
    // TODO: Replace with real API call
    // await apiCall(`/api/customs-clearance/clearances/${clearanceId}/items/${itemId}/hs-code`, {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify({ hsCode: suggestion.code, hsDescription: suggestion.description }),
    // })
    setLocalItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, selectedHsCode: suggestion.code, selectedHsDescription: suggestion.description }
          : item,
      ),
    )
    flash(t('customs_clearance.hs.selected', 'HS code selected'), 'success')
  }

  const allClassified = localItems.every((item) => item.selectedHsCode)

  const confidenceBadge = (confidence: string) => {
    const variant = confidence === 'high' ? 'default' : confidence === 'medium' ? 'secondary' : 'outline'
    return <Badge variant={variant}>{confidence}</Badge>
  }

  return (
    <div className="space-y-4">
      {localItems.map((item) => (
        <div key={item.id} className="rounded-lg border">
          <div
            className="flex cursor-pointer items-center gap-3 px-4 py-3"
            onClick={() => setExpandedItem(expandedItem === item.id ? null : item.id)}
          >
            {item.selectedHsCode ? (
              <CheckCircle className="size-5 shrink-0 text-green-600" />
            ) : (
              <div className="size-5 shrink-0 rounded-full border-2 border-muted-foreground/30" />
            )}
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
              {!item.hsCodeSuggestions && loadingItem !== item.id && (
                <Button type="button" variant="outline" size="sm" onClick={() => handleSearch(item.id)}>
                  <Search className="size-4" />
                  {t('customs_clearance.hs.search', 'Search ISZTAR4')}
                </Button>
              )}

              {loadingItem === item.id && (
                <div className="flex items-center gap-2 py-4">
                  <Spinner />
                  <span className="text-sm text-muted-foreground">{t('customs_clearance.hs.searching', 'Searching ISZTAR4...')}</span>
                </div>
              )}

              {item.hsCodeSuggestions && (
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
          <Button type="button" disabled={!allClassified}>
            {t('customs_clearance.hs.complete', 'Complete Classification')}
          </Button>
        </div>
      </div>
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

export default function ClearanceDetailPage({ params }: { params: { id: string } }) {
  const t = useT()
  const router = useRouter()
  const [activeTab, setActiveTab] = React.useState<TabId>('documents')

  // TODO: Replace with real API call
  // const { data, loading, error } = useApiCall(`/api/customs-clearance/clearances/${params.id}`)
  const data = mockData

  return (
    <Page>
      <PageHeader
        title={data.title}
        actions={
          <div className="flex items-center gap-3">
            <Badge variant={statusVariant[data.status]}>
              {t(`customs_clearance.status.${data.status}`, data.status)}
            </Badge>
            <Button type="button" variant="outline" onClick={() => router.push('/backend/customs_clearance')}>
              {t('customs_clearance.actions.back', 'Back to list')}
            </Button>
          </div>
        }
      />
      <PageBody>
        <div className="space-y-6">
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
          {activeTab === 'classification' && <HsClassificationTab items={data.items} />}
        </div>
      </PageBody>
    </Page>
  )
}

export const metadata = {
  pageTitle: 'Clearance Detail',
  requireAuth: true,
  requireFeatures: ['customs_clearance.view'],
  navHidden: true,
}
