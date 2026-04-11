import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, type APIRequestContext } from '@playwright/test'
import { getAuthToken, apiRequest } from '@open-mercato/core/helpers/integration/api'
import { readJsonSafe } from '@open-mercato/core/helpers/integration/generalFixtures'
import { uploadAttachmentFixture, deleteAttachmentIfExists } from '@open-mercato/core/helpers/integration/attachmentsFixtures'

// ── Types ────────────────────────────────────────────────────────────────

interface ClearanceDetail {
  id: string
  title: string
  status: string
  organization_id: string | null
  tenant_id: string | null
  bill_of_lading_attachment_id: string | null
  commercial_invoice_attachment_id: string | null
  packing_list_attachment_id: string | null
  consistency_report: unknown
  completed_at: string | null
  documents: Array<{
    id: string
    document_type: string
    extracted_data: unknown
    extraction_errors: string[] | null
  }>
  items: Array<{
    id: string
    description: string
    quantity: string | null
    unit_price: string | null
    total_value: string | null
    currency: string | null
    selected_hs_code: string | null
    selected_hs_description: string | null
  }>
}

// ── Attachment Upload ────────────────────────────────────────────────────

const ENTITY_ID = 'customs_clearance:clearance_request'

/** Resolve the samples directory relative to project root. */
const __fixtures_dirname = path.dirname(fileURLToPath(import.meta.url))
const SAMPLES_DIR = path.resolve(__fixtures_dirname, '../../../../.ai/prd/samples/set-1')

function readSamplePdf(fileName: string): Buffer {
  const filePath = path.join(SAMPLES_DIR, fileName)
  if (!fs.existsSync(filePath)) {
    throw new Error(`Sample PDF not found: ${filePath}`)
  }
  return fs.readFileSync(filePath)
}

export async function uploadSampleDocuments(
  request: APIRequestContext,
  token: string,
  clearanceId: string,
) {
  const bl = await uploadAttachmentFixture(request, token, {
    entityId: ENTITY_ID,
    recordId: clearanceId,
    fileName: 'bill-of-lading.pdf',
    mimeType: 'application/pdf',
    buffer: readSamplePdf('bill-of-lading.pdf'),
  })

  const inv = await uploadAttachmentFixture(request, token, {
    entityId: ENTITY_ID,
    recordId: clearanceId,
    fileName: 'commercial-invoice.pdf',
    mimeType: 'application/pdf',
    buffer: readSamplePdf('commercial-invoice.pdf'),
  })

  const pl = await uploadAttachmentFixture(request, token, {
    entityId: ENTITY_ID,
    recordId: clearanceId,
    fileName: 'packing-list.pdf',
    mimeType: 'application/pdf',
    buffer: readSamplePdf('packing-list.pdf'),
  })

  return { blId: bl.id, invId: inv.id, plId: pl.id }
}

/**
 * Poll until all 3 attachments have their `content` column populated by OCR.
 * PDFs are processed asynchronously via LLM OCR after upload.
 */
export async function pollAttachmentOcrComplete(
  request: APIRequestContext,
  token: string,
  attachmentIds: string[],
  timeoutMs = 90_000,
): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    let allReady = true
    for (const id of attachmentIds) {
      const resp = await apiRequest(request, 'GET', `/api/attachments/library/${id}`, { token })
      if (!resp.ok()) { allReady = false; break }
      const body = await readJsonSafe<{ content?: string | null }>(resp)
      if (!body?.content) { allReady = false; break }
    }
    if (allReady) return
    await new Promise((r) => setTimeout(r, 3000))
  }
  throw new Error(
    `Timed out waiting for OCR to complete on attachments [${attachmentIds.join(',')}]`,
  )
}

// ── Clearance CRUD ───────────────────────────────────────────────────────

export async function createClearanceFixture(
  request: APIRequestContext,
  token: string,
  input: {
    title: string
    billOfLadingAttachmentId?: string
    commercialInvoiceAttachmentId?: string
    packingListAttachmentId?: string
  },
): Promise<string> {
  const response = await apiRequest(request, 'POST', '/api/customs_clearance/clearances', {
    token,
    data: input,
  })
  expect(response.status(), 'POST /api/customs_clearance/clearances should return 201').toBe(201)
  const body = await readJsonSafe<{ id?: string }>(response)
  expect(body?.id).toBeTruthy()
  return body!.id!
}

export async function createClearanceWithDocs(
  request: APIRequestContext,
  token: string,
) {
  // Upload attachments first with a temporary record ID.
  // We need OCR to finish BEFORE creating the clearance, because the
  // clearance.created event triggers the workflow which immediately
  // tries to read attachment content.
  const tempRecordId = crypto.randomUUID()

  const { blId, invId, plId } = await uploadSampleDocuments(request, token, tempRecordId)

  // Wait for OCR to extract text content from the uploaded PDFs
  await pollAttachmentOcrComplete(request, token, [blId, invId, plId])

  // Now create the clearance with all attachment IDs already linked.
  // The clearance.created event fires the workflow, which will find
  // attachments with content ready to classify.
  const clearanceId = await createClearanceFixture(request, token, {
    title: `Integration test clearance ${Date.now()}`,
    billOfLadingAttachmentId: blId,
    commercialInvoiceAttachmentId: invId,
    packingListAttachmentId: plId,
  })

  return { clearanceId, blId, invId, plId }
}

export async function readClearanceDetail(
  request: APIRequestContext,
  token: string,
  id: string,
): Promise<ClearanceDetail> {
  const response = await apiRequest(request, 'GET', `/api/customs_clearance/clearances/${id}`, { token })
  expect(response.status(), 'GET /api/customs_clearance/clearances/:id should return 200').toBe(200)
  const body = await readJsonSafe<ClearanceDetail>(response)
  expect(body).toBeTruthy()
  return body!
}

// ── Polling ──────────────────────────────────────────────────────────────

export async function pollClearanceStatus(
  request: APIRequestContext,
  token: string,
  id: string,
  targetStatuses: string[],
  timeoutMs = 60_000,
): Promise<ClearanceDetail> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const detail = await readClearanceDetail(request, token, id)
    if (targetStatuses.includes(detail.status)) return detail
    if (detail.status === 'failed') return detail
    await new Promise((r) => setTimeout(r, 2000))
  }
  const final = await readClearanceDetail(request, token, id)
  throw new Error(
    `Timed out waiting for clearance ${id} to reach [${targetStatuses.join(',')}]. Current status: ${final.status}`,
  )
}

// ── Actions ──────────────────────────────────────────────────────────────

export async function triggerParse(
  request: APIRequestContext,
  token: string,
  id: string,
) {
  return apiRequest(request, 'POST', `/api/customs_clearance/clearances/${id}/parse`, { token })
}

export async function triggerComplete(
  request: APIRequestContext,
  token: string,
  id: string,
) {
  return apiRequest(request, 'POST', `/api/customs_clearance/clearances/${id}/complete`, { token })
}

export async function selectHsCode(
  request: APIRequestContext,
  token: string,
  clearanceId: string,
  itemId: string,
  data: { hsCode: string; hsDescription: string },
) {
  return apiRequest(
    request,
    'POST',
    `/api/customs_clearance/clearances/${clearanceId}/items/${itemId}/hs-code`,
    { token, data },
  )
}

// ── Cleanup ──────────────────────────────────────────────────────────────

export async function deleteClearanceIfExists(
  request: APIRequestContext,
  token: string | null,
  id: string | null,
): Promise<void> {
  if (!token || !id) return
  await apiRequest(request, 'DELETE', `/api/customs_clearance/clearances?id=${encodeURIComponent(id)}`, {
    token,
  }).catch(() => undefined)
}

export async function cleanupAll(
  request: APIRequestContext,
  token: string | null,
  ids: {
    clearanceIds?: (string | null)[]
    attachmentIds?: (string | null)[]
  },
): Promise<void> {
  if (!token) return
  for (const id of ids.clearanceIds ?? []) {
    await deleteClearanceIfExists(request, token, id)
  }
  for (const id of ids.attachmentIds ?? []) {
    await deleteAttachmentIfExists(request, token, id)
  }
}

export { getAuthToken, readJsonSafe }
