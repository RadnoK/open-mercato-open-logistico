import { expect, type APIRequestContext } from '@playwright/test'
import { getAuthToken, apiRequest } from '@open-mercato/core/helpers/integration/api'
import { readJsonSafe } from '@open-mercato/core/helpers/integration/generalFixtures'
import { uploadAttachmentFixture, deleteAttachmentIfExists } from '@open-mercato/core/helpers/integration/attachmentsFixtures'
import {
  BILL_OF_LADING_SAMPLES,
  COMMERCIAL_INVOICE_SAMPLES,
  PACKING_LIST_SAMPLES,
} from '../../lib/__tests__/fixtures/sample-documents'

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

export async function uploadSampleDocuments(
  request: APIRequestContext,
  token: string,
  clearanceId: string,
) {
  const bl = await uploadAttachmentFixture(request, token, {
    entityId: ENTITY_ID,
    recordId: clearanceId,
    fileName: 'bill-of-lading.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(BILL_OF_LADING_SAMPLES[0].text, 'utf-8'),
  })

  const inv = await uploadAttachmentFixture(request, token, {
    entityId: ENTITY_ID,
    recordId: clearanceId,
    fileName: 'commercial-invoice.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(COMMERCIAL_INVOICE_SAMPLES[0].text, 'utf-8'),
  })

  const pl = await uploadAttachmentFixture(request, token, {
    entityId: ENTITY_ID,
    recordId: clearanceId,
    fileName: 'packing-list.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(PACKING_LIST_SAMPLES[0].text, 'utf-8'),
  })

  return { blId: bl.id, invId: inv.id, plId: pl.id }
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
  const response = await apiRequest(request, 'POST', '/api/clearances', {
    token,
    data: input,
  })
  expect(response.status(), 'POST /api/clearances should return 200').toBe(200)
  const body = await readJsonSafe<{ id?: string }>(response)
  expect(body?.id).toBeTruthy()
  return body!.id!
}

export async function createClearanceWithDocs(
  request: APIRequestContext,
  token: string,
) {
  // Create a placeholder clearance first so we have a recordId for attachments
  const clearanceId = await createClearanceFixture(request, token, {
    title: `Integration test clearance ${Date.now()}`,
  })

  const { blId, invId, plId } = await uploadSampleDocuments(request, token, clearanceId)

  // Update the clearance with attachment IDs
  const updateResponse = await apiRequest(request, 'PUT', `/api/clearances?id=${clearanceId}`, {
    token,
    data: {
      billOfLadingAttachmentId: blId,
      commercialInvoiceAttachmentId: invId,
      packingListAttachmentId: plId,
    },
  })
  expect(updateResponse.status(), 'PUT /api/clearances should return 200').toBe(200)

  return { clearanceId, blId, invId, plId }
}

export async function readClearanceDetail(
  request: APIRequestContext,
  token: string,
  id: string,
): Promise<ClearanceDetail> {
  const response = await apiRequest(request, 'GET', `/api/clearances/${id}`, { token })
  expect(response.status(), 'GET /api/clearances/:id should return 200').toBe(200)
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
  return apiRequest(request, 'POST', `/api/clearances/${id}/parse`, { token })
}

export async function triggerComplete(
  request: APIRequestContext,
  token: string,
  id: string,
) {
  return apiRequest(request, 'POST', `/api/clearances/${id}/complete`, { token })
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
    `/api/clearances/${clearanceId}/items/${itemId}/hs-code`,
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
  await apiRequest(request, 'DELETE', `/api/clearances?id=${encodeURIComponent(id)}`, {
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
