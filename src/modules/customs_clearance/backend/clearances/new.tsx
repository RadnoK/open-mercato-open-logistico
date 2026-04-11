"use client"
import * as React from 'react'
import { Page, PageHeader, PageBody } from '@open-mercato/ui/backend/Page'
import { Button } from '@open-mercato/ui/primitives/button'
import { Input } from '@open-mercato/ui/primitives/input'
import { Label } from '@open-mercato/ui/primitives/label'
import { Spinner } from '@open-mercato/ui/primitives/spinner'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { apiCall } from '@open-mercato/ui/backend/utils/apiCall'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { useRouter } from 'next/navigation'
import { Upload, X, CheckCircle } from 'lucide-react'
import { cn } from '@open-mercato/shared/lib/utils'
import { IconButton } from '@open-mercato/ui/primitives/icon-button'

type DocumentType = 'bill_of_lading' | 'commercial_invoice' | 'packing_list'

type UploadedFile = {
  attachmentId: string
  fileName: string
}

type DocumentSlot = {
  type: DocumentType
  labelKey: string
  defaultLabel: string
  file: UploadedFile | null
  uploading: boolean
}

const DOCUMENT_SLOTS: Omit<DocumentSlot, 'file' | 'uploading'>[] = [
  { type: 'bill_of_lading', labelKey: 'customs_clearance.upload.bill_of_lading', defaultLabel: 'Bill of Lading' },
  { type: 'commercial_invoice', labelKey: 'customs_clearance.upload.commercial_invoice', defaultLabel: 'Commercial Invoice' },
  { type: 'packing_list', labelKey: 'customs_clearance.upload.packing_list', defaultLabel: 'Packing List' },
]

function FileDropZone({
  label,
  file,
  uploading,
  onFile,
  onRemove,
}: {
  label: string
  file: UploadedFile | null
  uploading: boolean
  onFile: (f: File) => void
  onRemove: () => void
}) {
  const t = useT()
  const [isDragOver, setIsDragOver] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)

  const handleDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)
      const droppedFile = e.dataTransfer?.files?.[0]
      if (droppedFile) onFile(droppedFile)
    },
    [onFile],
  )

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-800 dark:bg-green-950">
        <CheckCircle className="size-5 shrink-0 text-green-600" />
        <div className="flex-1 truncate">
          <p className="text-sm font-medium">{label}</p>
          <p className="truncate text-xs text-muted-foreground">{file.fileName}</p>
        </div>
        <IconButton variant="ghost" size="sm" type="button" onClick={onRemove} aria-label={t('customs_clearance.upload.remove', 'Remove')}>
          <X className="size-4" />
        </IconButton>
      </div>
    )
  }

  if (uploading) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-lg border border-dashed p-6">
        <Spinner />
        <span className="text-sm text-muted-foreground">{t('customs_clearance.upload.uploading', 'Uploading...')}</span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-colors',
        isDragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50',
      )}
      onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
    >
      <Upload className="mx-auto mb-2 size-6 text-muted-foreground" />
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {t('customs_clearance.upload.drop_hint', 'Drop file here or click to browse')}
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
        className="hidden"
        onChange={(e) => {
          const selected = e.target.files?.[0]
          if (selected) onFile(selected)
          e.target.value = ''
        }}
      />
    </div>
  )
}

export default function NewClearancePage() {
  const t = useT()
  const router = useRouter()
  const [title, setTitle] = React.useState('')
  const [slots, setSlots] = React.useState<DocumentSlot[]>(
    DOCUMENT_SLOTS.map((s) => ({ ...s, file: null, uploading: false })),
  )
  const [submitting, setSubmitting] = React.useState(false)
  const draftIdRef = React.useRef(crypto.randomUUID())

  const updateSlot = (type: DocumentType, update: Partial<DocumentSlot>) => {
    setSlots((prev) => prev.map((s) => (s.type === type ? { ...s, ...update } : s)))
  }

  const handleFile = React.useCallback(
    async (type: DocumentType, file: File) => {
      updateSlot(type, { uploading: true })
      try {
        const fd = new FormData()
        fd.set('entityId', 'customs_clearance.clearance_request')
        fd.set('recordId', draftIdRef.current)
        fd.set('file', file)
        const call = await apiCall<{ ok?: boolean; item?: { id: string; fileName: string }; error?: string }>(
          '/api/attachments',
          { method: 'POST', body: fd },
          { fallback: null },
        )
        if (!call.ok || !call.result?.item) {
          throw new Error(call.result?.error || 'Upload failed')
        }
        updateSlot(type, {
          file: { attachmentId: call.result.item.id, fileName: call.result.item.fileName },
          uploading: false,
        })
      } catch (err: any) {
        updateSlot(type, { uploading: false })
        flash(err?.message || t('customs_clearance.upload.error', 'Failed to upload file'), 'error')
      }
    },
    [t],
  )

  const handleRemove = (type: DocumentType) => {
    updateSlot(type, { file: null })
  }

  const allUploaded = slots.every((s) => s.file !== null)
  const anyUploading = slots.some((s) => s.uploading)

  const handleSubmit = async () => {
    if (!allUploaded) return
    setSubmitting(true)
    try {
      const res = await apiCall<{ id?: string; error?: string }>(
        '/api/customs_clearance/clearances',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title || slots[0].file!.fileName,
            billOfLadingAttachmentId: slots.find((s) => s.type === 'bill_of_lading')!.file!.attachmentId,
            commercialInvoiceAttachmentId: slots.find((s) => s.type === 'commercial_invoice')!.file!.attachmentId,
            packingListAttachmentId: slots.find((s) => s.type === 'packing_list')!.file!.attachmentId,
          }),
        },
        { fallback: null },
      )
      if (!res.ok || !res.result?.id) {
        throw new Error(res.result?.error || 'Failed to create clearance request')
      }
      flash(t('customs_clearance.upload.success', 'Clearance request created'), 'success')
      router.push(`/backend/customs_clearance/clearances/${res.result.id}`)
    } catch (err: any) {
      flash(err?.message || t('customs_clearance.upload.submit_error', 'Failed to create clearance request'), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Page>
      <PageHeader title={t('customs_clearance.create.title', 'New Clearance Request')} />
      <PageBody>
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="space-y-2">
            <Label htmlFor="title">{t('customs_clearance.fields.title', 'Title')}</Label>
            <Input
              id="title"
              placeholder={t('customs_clearance.fields.title_placeholder', 'e.g. B/L SZSY26010596 (optional)')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t('customs_clearance.create.title_hint', 'Leave empty to use the Bill of Lading filename')}
            </p>
          </div>

          <div className="space-y-4">
            <Label>{t('customs_clearance.create.documents_label', 'Shipping Documents')}</Label>
            {slots.map((slot) => (
              <FileDropZone
                key={slot.type}
                label={t(slot.labelKey, slot.defaultLabel)}
                file={slot.file}
                uploading={slot.uploading}
                onFile={(f) => handleFile(slot.type, f)}
                onRemove={() => handleRemove(slot.type)}
              />
            ))}
          </div>

          <div className="flex items-center justify-end gap-3 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/backend/customs_clearance')}
            >
              {t('customs_clearance.actions.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              disabled={!allUploaded || anyUploading || submitting}
              onClick={handleSubmit}
            >
              {submitting && <Spinner />}
              {t('customs_clearance.actions.create', 'Create Clearance')}
            </Button>
          </div>
        </div>
      </PageBody>
    </Page>
  )
}

export const metadata = {
  pageTitle: 'New Clearance',
  requireAuth: true,
  requireFeatures: ['customs_clearance.create'],
  navHidden: true,
}
