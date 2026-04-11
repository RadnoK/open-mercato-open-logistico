import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { customsClearanceTag } from '../openapi'
import { classifyDocument } from '../../lib/document-classifier'

const bodySchema = z.object({
  attachmentIds: z.array(z.string().uuid()).min(1).max(50),
})

export const metadata = {
  POST: { requireAuth: true, requireFeatures: ['customs_clearance.view'] },
}

function extractTextFromFile(storagePath: string, mimeType: string | null): string | null {
  const fullPath = join(process.cwd(), 'storage', 'attachments', 'privateAttachments', storagePath)
  if (!existsSync(fullPath)) return null
  if (mimeType === 'application/pdf') {
    try {
      return execSync(`pdftotext "${fullPath}" -`, { encoding: 'utf-8', timeout: 30000 }).trim() || null
    } catch {
      return null
    }
  }
  if (mimeType?.startsWith('text/')) {
    try {
      return execSync(`cat "${fullPath}"`, { encoding: 'utf-8', timeout: 5000 }).trim() || null
    } catch {
      return null
    }
  }
  return null
}

export async function POST(req: Request) {
  const auth = await getAuthFromCookies()
  if (!auth?.orgId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
  }

  const body = await req.json()
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Invalid input' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    })
  }

  const container = await createRequestContainer()
  const em = (container.resolve('em') as EntityManager).fork()

  const rows: { id: string; storage_path: string; mime_type: string; file_name: string }[] = await em.getConnection().execute(
    `SELECT id, storage_path, mime_type, file_name FROM attachments WHERE id = ANY(?::uuid[]) AND organization_id = ?`,
    [`{${parsed.data.attachmentIds.join(',')}}`, auth.orgId],
  )

  const results: { attachmentId: string; fileName: string; documentType: string; confidence: string; shipmentReference: string | null }[] = []

  for (const row of rows) {
    const rawText = extractTextFromFile(row.storage_path, row.mime_type)
    if (!rawText) {
      results.push({ attachmentId: row.id, fileName: row.file_name, documentType: 'unknown', confidence: 'low', shipmentReference: null })
      continue
    }
    try {
      const classification = await classifyDocument(rawText)
      results.push({
        attachmentId: row.id,
        fileName: row.file_name,
        documentType: classification.documentType,
        confidence: classification.confidence,
        shipmentReference: classification.shipmentReference ?? null,
      })
    } catch {
      results.push({ attachmentId: row.id, fileName: row.file_name, documentType: 'unknown', confidence: 'low', shipmentReference: null })
    }
  }

  return new Response(JSON.stringify({ results }), {
    headers: { 'content-type': 'application/json' },
  })
}

const responseSchema = z.object({
  results: z.array(z.object({
    attachmentId: z.string(),
    fileName: z.string(),
    documentType: z.string(),
    confidence: z.string(),
  })),
})

const postDoc: OpenApiMethodDoc = {
  summary: 'Classify uploaded files by content',
  description: 'Extracts text from uploaded attachments and classifies each as bill_of_lading, commercial_invoice, packing_list, or unknown.',
  tags: [customsClearanceTag],
  responses: [{ status: 200, description: 'Classification results.', schema: responseSchema }],
  errors: [
    { status: 401, description: 'Unauthorized', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Classify files by content',
  methods: { POST: postDoc },
}
