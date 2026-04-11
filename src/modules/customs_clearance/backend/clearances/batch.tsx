"use client"
import * as React from 'react'
import { Page, PageHeader, PageBody } from '@open-mercato/ui/backend/Page'
import { Button } from '@open-mercato/ui/primitives/button'
import { IconButton } from '@open-mercato/ui/primitives/icon-button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Spinner } from '@open-mercato/ui/primitives/spinner'
import { Progress } from '@open-mercato/ui/primitives/progress'
import { apiCall } from '@open-mercato/ui/backend/utils/apiCall'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { useRouter } from 'next/navigation'
import { cn } from '@open-mercato/shared/lib/utils'
import {
  Upload, X, CheckCircle, AlertTriangle, FolderOpen,
  Plus, RefreshCw, ArrowRight, ExternalLink, Trash2, GripVertical,
} from 'lucide-react'
import {
  classifyFiles, groupFiles,
  type DocumentType, type ClassifiedFile,
} from '../../lib/groupFiles'

// ─── Types ───────────────────────────────────────────────────────────────────

type SelectedFile = {
  id: string
  file: File
  name: string
  relativePath: string
  folderName: string | null
  detectedType: DocumentType | null
  manualType: DocumentType | null
  attachmentId: string | null
}

type PackageStatus = 'pending' | 'uploading' | 'creating' | 'done' | 'failed'

type ClearancePackage = {
  id: string
  label: string
  fileIds: string[]
  status: PackageStatus
  progress: number
  clearanceId: string | null
  error: string | null
}

type BatchState = {
  step: 1 | 2 | 3
  files: SelectedFile[]
  packages: ClearancePackage[]
  unassignedFileIds: string[]
  processing: boolean
}

// ─── Reducer ─────────────────────────────────────────────────────────────────

type BatchAction =
  | { type: 'ADD_FILES'; rawFiles: File[] }
  | { type: 'REMOVE_FILE'; fileId: string }
  | { type: 'SET_FILE_TYPE'; fileId: string; docType: DocumentType | null }
  | { type: 'SET_CLASSIFIED_TYPES_AND_GROUP'; classifications: { fileId: string; attachmentId: string; docType: DocumentType | null; shipmentReference: string | null }[] }
  | { type: 'RUN_GROUPING' }
  | { type: 'MOVE_FILE'; fileId: string; fromPackageId: string | null; toPackageId: string | null; targetType?: DocumentType }
  | { type: 'CREATE_PACKAGE' }
  | { type: 'DELETE_PACKAGE'; packageId: string }
  | { type: 'RENAME_PACKAGE'; packageId: string; label: string }
  | { type: 'GO_TO_STEP'; step: 1 | 2 | 3 }
  | { type: 'UPDATE_PACKAGE_STATUS'; packageId: string; status: PackageStatus; progress?: number; clearanceId?: string; error?: string }
  | { type: 'SET_PROCESSING'; processing: boolean }

function batchReducer(state: BatchState, action: BatchAction): BatchState {
  switch (action.type) {
    case 'ADD_FILES': {
      const classified = classifyFiles(
        action.rawFiles.map((f) => ({ id: crypto.randomUUID(), file: f })),
      )
      const newFiles: SelectedFile[] = classified.map((cf) => {
        const rawFile = action.rawFiles.find(
          (f) => ((f as any).webkitRelativePath || f.name) === cf.relativePath,
        )!
        return { ...cf, file: rawFile, manualType: null, attachmentId: null }
      })
      return { ...state, files: [...state.files, ...newFiles] }
    }

    case 'REMOVE_FILE': {
      const files = state.files.filter((f) => f.id !== action.fileId)
      const packages = state.packages.map((p) => ({
        ...p,
        fileIds: p.fileIds.filter((id) => id !== action.fileId),
      }))
      const unassignedFileIds = state.unassignedFileIds.filter((id) => id !== action.fileId)
      return { ...state, files, packages, unassignedFileIds }
    }

    case 'SET_FILE_TYPE': {
      const files = state.files.map((f) =>
        f.id === action.fileId ? { ...f, manualType: action.docType } : f,
      )
      return { ...state, files }
    }

    case 'SET_CLASSIFIED_TYPES_AND_GROUP': {
      const classMap = new Map(action.classifications.map((c) => [c.fileId, c]))
      const updatedFiles = state.files.map((f) => {
        const cls = classMap.get(f.id)
        if (!cls) return f
        return { ...f, detectedType: cls.docType, attachmentId: cls.attachmentId }
      })

      // Group by shipment reference from LLM classification
      const refGroups = new Map<string, Map<DocumentType, string>>()
      const unassigned: string[] = []

      for (const file of updatedFiles) {
        const cls = classMap.get(file.id)
        const docType = file.manualType ?? file.detectedType
        const ref = cls?.shipmentReference?.toLowerCase().trim()

        if (!docType) {
          unassigned.push(file.id)
          continue
        }
        const key = ref || `_unref_${file.id}`
        if (!refGroups.has(key)) refGroups.set(key, new Map())
        const group = refGroups.get(key)!
        if (group.has(docType)) {
          unassigned.push(file.id)
        } else {
          group.set(docType, file.id)
        }
      }

      const packages: ClearancePackage[] = []
      let idx = 1
      for (const [ref, typeMap] of refGroups) {
        if (typeMap.size === 0) continue
        const label = ref.startsWith('_unref_') ? `Package ${idx}` : ref
        packages.push({
          id: crypto.randomUUID(),
          label: label.charAt(0).toUpperCase() + label.slice(1),
          fileIds: Array.from(typeMap.values()),
          status: 'pending',
          progress: 0,
          clearanceId: null,
          error: null,
        })
        idx++
      }

      return { ...state, files: updatedFiles, packages, unassignedFileIds: unassigned, step: 2 }
    }

    case 'RUN_GROUPING': {
      const classifiedForGrouping: ClassifiedFile[] = state.files.map((f) => ({
        id: f.id,
        name: f.name,
        relativePath: f.relativePath,
        folderName: f.folderName,
        detectedType: f.manualType ?? f.detectedType,
      }))
      const { packages: groupResults, unassigned } = groupFiles(classifiedForGrouping)
      const packages: ClearancePackage[] = groupResults.map((g) => ({
        id: g.id,
        label: g.label,
        fileIds: g.fileIds,
        status: 'pending' as const,
        progress: 0,
        clearanceId: null,
        error: null,
      }))
      return { ...state, packages, unassignedFileIds: unassigned, step: 2 }
    }

    case 'MOVE_FILE': {
      let packages = state.packages.map((p) => ({
        ...p,
        fileIds: p.id === action.fromPackageId
          ? p.fileIds.filter((id) => id !== action.fileId)
          : p,
      })).map((p) => {
        if (typeof p === 'object' && 'fileIds' in p && Array.isArray(p.fileIds)) return p as ClearancePackage
        return p as unknown as ClearancePackage
      })

      // Remove from source (could be unassigned or a package)
      packages = state.packages.map((p) => ({
        ...p,
        fileIds: p.fileIds.filter((id) => id !== action.fileId),
      }))
      let unassignedFileIds = state.unassignedFileIds.filter((id) => id !== action.fileId)

      // Add to target
      if (action.toPackageId === null) {
        unassignedFileIds = [...unassignedFileIds, action.fileId]
      } else {
        packages = packages.map((p) =>
          p.id === action.toPackageId
            ? { ...p, fileIds: [...p.fileIds, action.fileId] }
            : p,
        )
      }

      // If a target type was specified, set the manual type
      let files = state.files
      if (action.targetType) {
        files = files.map((f) =>
          f.id === action.fileId ? { ...f, manualType: action.targetType! } : f,
        )
      }

      return { ...state, packages, unassignedFileIds, files }
    }

    case 'CREATE_PACKAGE': {
      const newPkg: ClearancePackage = {
        id: crypto.randomUUID(),
        label: `Package ${state.packages.length + 1}`,
        fileIds: [],
        status: 'pending',
        progress: 0,
        clearanceId: null,
        error: null,
      }
      return { ...state, packages: [...state.packages, newPkg] }
    }

    case 'DELETE_PACKAGE': {
      const pkg = state.packages.find((p) => p.id === action.packageId)
      const packages = state.packages.filter((p) => p.id !== action.packageId)
      const unassignedFileIds = [...state.unassignedFileIds, ...(pkg?.fileIds || [])]
      return { ...state, packages, unassignedFileIds }
    }

    case 'RENAME_PACKAGE': {
      const packages = state.packages.map((p) =>
        p.id === action.packageId ? { ...p, label: action.label } : p,
      )
      return { ...state, packages }
    }

    case 'GO_TO_STEP':
      return { ...state, step: action.step }

    case 'UPDATE_PACKAGE_STATUS': {
      const packages = state.packages.map((p) =>
        p.id === action.packageId
          ? {
              ...p,
              status: action.status,
              progress: action.progress ?? p.progress,
              clearanceId: action.clearanceId ?? p.clearanceId,
              error: action.error ?? p.error,
            }
          : p,
      )
      return { ...state, packages }
    }

    case 'SET_PROCESSING':
      return { ...state, processing: action.processing }

    default:
      return state
  }
}

const initialState: BatchState = {
  step: 1,
  files: [],
  packages: [],
  unassignedFileIds: [],
  processing: false,
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getEffectiveType(f: SelectedFile): DocumentType | null {
  return f.manualType ?? f.detectedType
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function isPackageValid(pkg: ClearancePackage, files: SelectedFile[]): boolean {
  if (pkg.fileIds.length !== 3) return false
  const types = new Set(pkg.fileIds.map((id) => {
    const f = files.find((ff) => ff.id === id)
    return f ? getEffectiveType(f) : null
  }))
  return types.has('bill_of_lading') && types.has('commercial_invoice') && types.has('packing_list')
}

const DOC_TYPE_LABELS: Record<DocumentType, { key: string; fallback: string }> = {
  bill_of_lading: { key: 'customs_clearance.doctype.bill_of_lading', fallback: 'Bill of Lading' },
  commercial_invoice: { key: 'customs_clearance.doctype.commercial_invoice', fallback: 'Commercial Invoice' },
  packing_list: { key: 'customs_clearance.doctype.packing_list', fallback: 'Packing List' },
}

const DOC_TYPES: DocumentType[] = ['bill_of_lading', 'commercial_invoice', 'packing_list']

// ─── Step Indicator ──────────────────────────────────────────────────────────

function StepIndicator({ currentStep, labels }: { currentStep: 1 | 2 | 3; labels: [string, string, string] }) {
  return (
    <div className="flex items-center justify-center gap-2 pb-6">
      {labels.map((label, i) => {
        const step = (i + 1) as 1 | 2 | 3
        const isActive = step === currentStep
        const isCompleted = step < currentStep
        return (
          <React.Fragment key={step}>
            {i > 0 && <div className={cn('h-px w-12', isCompleted ? 'bg-primary' : 'bg-muted-foreground/25')} />}
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  'flex size-7 items-center justify-center rounded-full text-xs font-medium',
                  isActive && 'bg-primary text-primary-foreground',
                  isCompleted && 'bg-primary/20 text-primary',
                  !isActive && !isCompleted && 'bg-muted text-muted-foreground',
                )}
              >
                {isCompleted ? <CheckCircle className="size-4" /> : step}
              </div>
              <span className={cn('text-sm', isActive ? 'font-medium' : 'text-muted-foreground')}>
                {label}
              </span>
            </div>
          </React.Fragment>
        )
      })}
    </div>
  )
}

// ─── Step 1: Upload ──────────────────────────────────────────────────────────

function StepUpload({
  files,
  onAddFiles,
  onRemoveFile,
  onNext,
}: {
  files: SelectedFile[]
  onAddFiles: (files: File[]) => void
  onRemoveFile: (id: string) => void
  onNext: () => void
}) {
  const t = useT()
  const [isDragOver, setIsDragOver] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const folderInputRef = React.useRef<HTMLInputElement>(null)

  const handleDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)
      const items = e.dataTransfer?.items
      if (items) {
        const fileList: File[] = []
        const promises: Promise<void>[] = []
        for (const item of Array.from(items)) {
          const entry = item.webkitGetAsEntry?.()
          if (entry) {
            promises.push(readEntry(entry, fileList))
          } else if (item.kind === 'file') {
            const f = item.getAsFile()
            if (f) fileList.push(f)
          }
        }
        Promise.all(promises).then(() => {
          if (fileList.length > 0) onAddFiles(fileList)
        })
      } else if (e.dataTransfer?.files) {
        onAddFiles(Array.from(e.dataTransfer.files))
      }
    },
    [onAddFiles],
  )

  const totalSize = files.reduce((sum, f) => sum + f.file.size, 0)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div
        className={cn(
          'cursor-pointer rounded-lg border-2 border-dashed p-12 text-center transition-colors',
          isDragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50',
        )}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
      >
        <FolderOpen className="mx-auto mb-3 size-10 text-muted-foreground" />
        <p className="text-lg font-medium">{t('customs_clearance.batch.drop_zone_title', 'Drop a folder or select files')}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('customs_clearance.batch.drop_zone_hint', 'Drag a folder here, or use the buttons below to browse')}
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="size-4" />
            {t('customs_clearance.batch.browse_files', 'Browse Files')}
          </Button>
          <Button type="button" variant="outline" onClick={() => folderInputRef.current?.click()}>
            <FolderOpen className="size-4" />
            {t('customs_clearance.batch.browse_folder', 'Browse Folder')}
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onAddFiles(Array.from(e.target.files))
            e.target.value = ''
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          // @ts-expect-error webkitdirectory is non-standard but widely supported
          webkitdirectory=""
          directory=""
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onAddFiles(Array.from(e.target.files))
            e.target.value = ''
          }}
        />
      </div>

      {files.length > 0 && (
        <>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{t('customs_clearance.batch.file_count', '{count} files selected').replace('{count}', String(files.length))}</span>
            <span>{t('customs_clearance.batch.total_size', 'Total size: {size}').replace('{size}', formatFileSize(totalSize))}</span>
          </div>

          <div className="max-h-64 overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.batch.col_file', 'File')}</th>
                  <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.batch.col_path', 'Path')}</th>
                  <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.batch.col_type', 'Detected Type')}</th>
                  <th className="px-4 py-2 text-left font-medium">{t('customs_clearance.batch.col_size', 'Size')}</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id} className="border-b last:border-0">
                    <td className="px-4 py-2 font-medium">{f.name}</td>
                    <td className="px-4 py-2 text-muted-foreground">{f.relativePath}</td>
                    <td className="px-4 py-2">
                      {f.detectedType ? (
                        <Badge variant="secondary">{DOC_TYPE_LABELS[f.detectedType].fallback}</Badge>
                      ) : (
                        <Badge variant="outline">{t('customs_clearance.batch.unknown', 'Unknown')}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{formatFileSize(f.file.size)}</td>
                    <td className="px-4 py-2">
                      <IconButton variant="ghost" size="xs" type="button" onClick={() => onRemoveFile(f.id)} aria-label="Remove">
                        <X className="size-3" />
                      </IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex justify-end border-t pt-4">
        <Button type="button" disabled={files.length === 0} onClick={onNext}>
          {t('customs_clearance.batch.next', 'Next')}
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </div>
  )
}

// Helper to recursively read directory entries from drag-and-drop
async function readEntry(entry: FileSystemEntry, fileList: File[]): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry
    return new Promise((resolve) => {
      fileEntry.file((f) => {
        // Preserve the path by creating a new File with the full path
        const fullPath = entry.fullPath.replace(/^\//, '')
        Object.defineProperty(f, 'webkitRelativePath', { value: fullPath, writable: false })
        fileList.push(f)
        resolve()
      })
    })
  } else if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry
    const reader = dirEntry.createReader()
    return new Promise((resolve) => {
      reader.readEntries(async (entries) => {
        await Promise.all(entries.map((e) => readEntry(e, fileList)))
        resolve()
      })
    })
  }
}

// ─── Step 2: Review ──────────────────────────────────────────────────────────

function StepReview({
  state,
  dispatch,
}: {
  state: BatchState
  dispatch: React.Dispatch<BatchAction>
}) {
  const t = useT()
  const [dragFileId, setDragFileId] = React.useState<string | null>(null)

  const validCount = state.packages.filter((p) => isPackageValid(p, state.files)).length

  const handleDragStart = (fileId: string) => {
    setDragFileId(fileId)
  }

  const handleDropOnPackage = (packageId: string, targetType?: DocumentType) => {
    if (!dragFileId) return
    const sourcePackage = state.packages.find((p) => p.fileIds.includes(dragFileId))
    dispatch({
      type: 'MOVE_FILE',
      fileId: dragFileId,
      fromPackageId: sourcePackage?.id || null,
      toPackageId: packageId,
      targetType,
    })
    setDragFileId(null)
  }

  const handleDropOnUnassigned = () => {
    if (!dragFileId) return
    const sourcePackage = state.packages.find((p) => p.fileIds.includes(dragFileId))
    dispatch({
      type: 'MOVE_FILE',
      fileId: dragFileId,
      fromPackageId: sourcePackage?.id || null,
      toPackageId: null,
    })
    setDragFileId(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Badge variant="outline">
            {validCount}/{state.packages.length} {t('customs_clearance.batch.valid', 'complete')}
          </Badge>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => dispatch({ type: 'RUN_GROUPING' })}>
            <RefreshCw className="size-4" />
            {t('customs_clearance.batch.redetect', 'Re-detect')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => dispatch({ type: 'CREATE_PACKAGE' })}>
            <Plus className="size-4" />
            {t('customs_clearance.batch.new_package', 'New Package')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4">
        {state.packages.map((pkg) => {
          const valid = isPackageValid(pkg, state.files)
          const pkgFiles = pkg.fileIds.map((id) => state.files.find((f) => f.id === id)!).filter(Boolean)
          const assignedTypes = new Set(pkgFiles.map((f) => getEffectiveType(f)))
          const missingTypes = DOC_TYPES.filter((dt) => !assignedTypes.has(dt))

          return (
            <div key={pkg.id} className={cn('rounded-lg border', valid ? 'border-green-200 dark:border-green-800' : 'border-orange-200 dark:border-orange-800')}>
              <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
                {valid ? (
                  <CheckCircle className="size-4 text-green-600" />
                ) : (
                  <AlertTriangle className="size-4 text-orange-500" />
                )}
                <input
                  className="flex-1 bg-transparent text-sm font-medium outline-none"
                  value={pkg.label}
                  onChange={(e) => dispatch({ type: 'RENAME_PACKAGE', packageId: pkg.id, label: e.target.value })}
                />
                <IconButton variant="ghost" size="xs" type="button" onClick={() => dispatch({ type: 'DELETE_PACKAGE', packageId: pkg.id })} aria-label="Delete package">
                  <Trash2 className="size-3" />
                </IconButton>
              </div>
              <div className="grid gap-2 p-4 sm:grid-cols-3">
                {DOC_TYPES.map((docType) => {
                  const file = pkgFiles.find((f) => getEffectiveType(f) === docType)
                  return (
                    <div
                      key={docType}
                      className={cn(
                        'rounded border-2 border-dashed p-3 text-center transition-colors',
                        file ? 'border-solid border-muted bg-muted/30' : 'border-muted-foreground/20',
                      )}
                      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-primary', 'bg-primary/5') }}
                      onDragLeave={(e) => { e.currentTarget.classList.remove('border-primary', 'bg-primary/5') }}
                      onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-primary', 'bg-primary/5'); handleDropOnPackage(pkg.id, docType) }}
                    >
                      <p className="mb-1 text-xs font-medium text-muted-foreground">
                        {t(DOC_TYPE_LABELS[docType].key, DOC_TYPE_LABELS[docType].fallback)}
                      </p>
                      {file ? (
                        <div className="flex items-center justify-center gap-1">
                          <span
                            className="cursor-grab truncate text-xs"
                            draggable
                            onDragStart={() => handleDragStart(file.id)}
                          >
                            {file.name}
                          </span>
                          <IconButton variant="ghost" size="xs" type="button" onClick={() => dispatch({ type: 'MOVE_FILE', fileId: file.id, fromPackageId: pkg.id, toPackageId: null })} aria-label="Remove">
                            <X className="size-3" />
                          </IconButton>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground/50">
                          {t('customs_clearance.batch.drop_file_here', 'Drop file here')}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
              {missingTypes.length > 0 && !valid && (
                <div className="border-t px-4 py-2 text-xs text-orange-600 dark:text-orange-400">
                  {t('customs_clearance.batch.incomplete', 'Incomplete — needs {missing}').replace(
                    '{missing}',
                    missingTypes.map((mt) => DOC_TYPE_LABELS[mt].fallback).join(', '),
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {state.unassignedFileIds.length > 0 && (
        <div
          className="rounded-lg border border-dashed"
          onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-primary') }}
          onDragLeave={(e) => { e.currentTarget.classList.remove('border-primary') }}
          onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-primary'); handleDropOnUnassigned() }}
        >
          <div className="border-b bg-muted/50 px-4 py-3">
            <h3 className="text-sm font-medium text-muted-foreground">
              {t('customs_clearance.batch.unassigned', 'Unassigned Files')} ({state.unassignedFileIds.length})
            </h3>
          </div>
          <div className="divide-y">
            {state.unassignedFileIds.map((fileId) => {
              const file = state.files.find((f) => f.id === fileId)
              if (!file) return null
              return (
                <div
                  key={fileId}
                  className="flex cursor-grab items-center gap-3 px-4 py-2"
                  draggable
                  onDragStart={() => handleDragStart(fileId)}
                >
                  <GripVertical className="size-3 text-muted-foreground" />
                  <span className="flex-1 truncate text-sm">{file.name}</span>
                  <select
                    className="rounded border bg-background px-2 py-1 text-xs"
                    value={getEffectiveType(file) || ''}
                    onChange={(e) => dispatch({ type: 'SET_FILE_TYPE', fileId: file.id, docType: (e.target.value || null) as DocumentType | null })}
                  >
                    <option value="">{t('customs_clearance.batch.unknown', 'Unknown')}</option>
                    {DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>{DOC_TYPE_LABELS[dt].fallback}</option>
                    ))}
                  </select>
                  <IconButton variant="ghost" size="xs" type="button" onClick={() => dispatch({ type: 'REMOVE_FILE', fileId })} aria-label="Remove">
                    <X className="size-3" />
                  </IconButton>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t pt-4">
        <Button type="button" variant="outline" onClick={() => dispatch({ type: 'GO_TO_STEP', step: 1 })}>
          {t('customs_clearance.batch.back', 'Back')}
        </Button>
        <Button
          type="button"
          disabled={validCount === 0}
          onClick={() => dispatch({ type: 'GO_TO_STEP', step: 3 })}
        >
          {t('customs_clearance.batch.process_all', 'Process All')} ({validCount})
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </div>
  )
}

// ─── Step 3: Processing ──────────────────────────────────────────────────────

function StepProcessing({
  state,
  dispatch,
}: {
  state: BatchState
  dispatch: React.Dispatch<BatchAction>
}) {
  const t = useT()
  const router = useRouter()
  const startedRef = React.useRef(false)

  const validPackages = state.packages.filter((p) => isPackageValid(p, state.files))
  const succeeded = validPackages.filter((p) => p.status === 'done').length
  const failed = validPackages.filter((p) => p.status === 'failed').length
  const allDone = validPackages.every((p) => p.status === 'done' || p.status === 'failed')

  const processPackage = React.useCallback(
    async (pkg: ClearancePackage) => {
      const pkgFiles = pkg.fileIds.map((id) => state.files.find((f) => f.id === id)!).filter(Boolean)
      const recordId = crypto.randomUUID()

      try {
        // Use already-uploaded attachment IDs from the classify step
        dispatch({ type: 'UPDATE_PACKAGE_STATUS', packageId: pkg.id, status: 'uploading', progress: 0 })
        const attachmentIds: Record<string, string> = {}

        for (let i = 0; i < pkgFiles.length; i++) {
          const file = pkgFiles[i]
          let attId = file.attachmentId

          // Upload if not already uploaded (shouldn't happen, but safety fallback)
          if (!attId) {
            const fd = new FormData()
            fd.set('entityId', 'customs_clearance.clearance_request')
            fd.set('recordId', recordId)
            fd.set('file', file.file)
            const call = await apiCall<{ ok?: boolean; item?: { id: string }; error?: string }>(
              '/api/attachments',
              { method: 'POST', body: fd },
              { fallback: null },
            )
            if (!call.ok || !call.result?.item) {
              throw new Error(call.result?.error || `Upload failed: ${file.name}`)
            }
            attId = call.result.item.id
          }

          const effectiveType = getEffectiveType(file)
          if (effectiveType && attId) attachmentIds[effectiveType] = attId
          dispatch({ type: 'UPDATE_PACKAGE_STATUS', packageId: pkg.id, status: 'uploading', progress: Math.round(((i + 1) / pkgFiles.length) * 80) })
        }

        // Create clearance request
        dispatch({ type: 'UPDATE_PACKAGE_STATUS', packageId: pkg.id, status: 'creating', progress: 90 })
        const createRes = await apiCall<{ id?: string; error?: string }>(
          '/api/customs_clearance/clearances',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: pkg.label,
              billOfLadingAttachmentId: attachmentIds.bill_of_lading,
              commercialInvoiceAttachmentId: attachmentIds.commercial_invoice,
              packingListAttachmentId: attachmentIds.packing_list,
            }),
          },
          { fallback: null },
        )
        if (!createRes.ok || !createRes.result?.id) {
          throw new Error(createRes.result?.error || 'Failed to create clearance request')
        }

        dispatch({ type: 'UPDATE_PACKAGE_STATUS', packageId: pkg.id, status: 'done', progress: 100, clearanceId: createRes.result.id })
      } catch (err: any) {
        dispatch({ type: 'UPDATE_PACKAGE_STATUS', packageId: pkg.id, status: 'failed', error: err?.message || 'Unknown error' })
      }
    },
    [state.files, dispatch],
  )

  React.useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    const concurrency = 3
    const queue = [...validPackages.filter((p) => p.status === 'pending')]
    let active = 0

    const processNext = () => {
      while (active < concurrency && queue.length > 0) {
        const pkg = queue.shift()!
        active++
        processPackage(pkg).finally(() => {
          active--
          processNext()
        })
      }
    }
    processNext()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const statusVariant: Record<PackageStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    pending: 'outline',
    uploading: 'secondary',
    creating: 'secondary',
    done: 'default',
    failed: 'destructive',
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {validPackages.map((pkg) => (
        <div key={pkg.id} className="rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {pkg.status === 'done' ? (
                <CheckCircle className="size-5 text-green-600" />
              ) : pkg.status === 'failed' ? (
                <AlertTriangle className="size-5 text-red-600" />
              ) : pkg.status === 'pending' ? (
                <div className="size-5 rounded-full border-2 border-muted-foreground/30" />
              ) : (
                <Spinner />
              )}
              <span className="font-medium">{pkg.label}</span>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={statusVariant[pkg.status]}>
                {t(`customs_clearance.batch.status.${pkg.status}`, pkg.status)}
              </Badge>
              {pkg.status === 'done' && pkg.clearanceId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => router.push(`/backend/customs_clearance/clearances/${pkg.clearanceId}`)}
                >
                  <ExternalLink className="size-3" />
                  {t('customs_clearance.batch.view_clearance', 'View')}
                </Button>
              )}
            </div>
          </div>
          {(pkg.status === 'uploading' || pkg.status === 'creating' || pkg.status === 'done') && (
            <Progress value={pkg.progress} className="mt-3" />
          )}
          {pkg.error && (
            <p className="mt-2 text-xs text-red-600">{pkg.error}</p>
          )}
        </div>
      ))}

      {allDone && (
        <div className="rounded-lg border bg-muted/50 p-4 text-center">
          <p className="font-medium">
            {t('customs_clearance.batch.summary', '{success} succeeded, {failed} failed')
              .replace('{success}', String(succeeded))
              .replace('{failed}', String(failed))}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            {failed > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  startedRef.current = false
                  state.packages
                    .filter((p) => p.status === 'failed')
                    .forEach((p) => dispatch({ type: 'UPDATE_PACKAGE_STATUS', packageId: p.id, status: 'pending', progress: 0, error: undefined }))
                }}
              >
                <RefreshCw className="size-4" />
                {t('customs_clearance.batch.retry_failed', 'Retry Failed')}
              </Button>
            )}
            <Button type="button" onClick={() => router.push('/backend/customs_clearance')}>
              {t('customs_clearance.batch.done', 'Done')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function BatchUploadPage() {
  const t = useT()
  const [state, dispatch] = React.useReducer(batchReducer, initialState)

  const stepLabels: [string, string, string] = [
    t('customs_clearance.batch.step_upload', 'Upload Files'),
    t('customs_clearance.batch.step_review', 'Review Grouping'),
    t('customs_clearance.batch.step_processing', 'Processing'),
  ]

  const handleClassifyAndGroup = React.useCallback(async () => {
    dispatch({ type: 'SET_PROCESSING', processing: true })

    // Step 1: Upload all files to get attachment IDs
    const uploadResults: { fileId: string; attachmentId: string }[] = []
    for (const file of state.files) {
      if (file.attachmentId) {
        uploadResults.push({ fileId: file.id, attachmentId: file.attachmentId })
        continue
      }
      const fd = new FormData()
      fd.set('entityId', 'customs_clearance.clearance_request')
      fd.set('recordId', crypto.randomUUID())
      fd.set('file', file.file)
      const res = await apiCall<{ ok?: boolean; item?: { id: string }; error?: string }>(
        '/api/attachments',
        { method: 'POST', body: fd },
        { fallback: null },
      )
      if (res.ok && res.result?.item) {
        uploadResults.push({ fileId: file.id, attachmentId: res.result.item.id })
      }
    }

    // Step 2: Classify via API (content-based)
    const attachmentIds = uploadResults.map((r) => r.attachmentId)
    if (attachmentIds.length > 0) {
      const classifyRes = await apiCall<{ results: { attachmentId: string; documentType: string; confidence: string; shipmentReference: string | null }[] }>(
        '/api/customs_clearance/classify-files',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ attachmentIds }),
        },
        { fallback: null },
      )

      if (classifyRes.ok && classifyRes.result?.results) {
        const classifications = classifyRes.result.results.map((r) => {
          const upload = uploadResults.find((u) => u.attachmentId === r.attachmentId)
          const docType = r.documentType === 'unknown' ? null : r.documentType as DocumentType
          return { fileId: upload?.fileId ?? '', attachmentId: r.attachmentId, docType, shipmentReference: r.shipmentReference ?? null }
        }).filter((c) => c.fileId)

        dispatch({ type: 'SET_PROCESSING', processing: false })
        dispatch({ type: 'SET_CLASSIFIED_TYPES_AND_GROUP', classifications })
        return
      }
    }

    // Fallback: no classification results, group by filename
    dispatch({ type: 'SET_PROCESSING', processing: false })
    dispatch({ type: 'RUN_GROUPING' })
  }, [state.files])

  return (
    <Page>
      <PageHeader title={t('customs_clearance.batch.title', 'Batch Upload')} />
      <PageBody>
        <StepIndicator currentStep={state.step} labels={stepLabels} />
        {state.step === 1 && (
          <StepUpload
            files={state.files}
            onAddFiles={(rawFiles) => dispatch({ type: 'ADD_FILES', rawFiles })}
            onRemoveFile={(fileId) => dispatch({ type: 'REMOVE_FILE', fileId })}
            onNext={handleClassifyAndGroup}
          />
        )}
        {state.step === 2 && <StepReview state={state} dispatch={dispatch} />}
        {state.step === 3 && <StepProcessing state={state} dispatch={dispatch} />}
      </PageBody>
    </Page>
  )
}

export const metadata = {
  pageTitle: 'Batch Upload',
  requireAuth: true,
  requireFeatures: ['customs_clearance.create'],
  navHidden: true,
}
