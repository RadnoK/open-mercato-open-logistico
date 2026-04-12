import { z } from 'zod'
import { getAuthFromRequest } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import {
  ClearanceRequest,
  ClearanceDocument,
  ClearanceItem,
  ClearanceStatus,
} from '../../../../data/entities'
import { ClassificationError } from '../../../../lib/document-classifier'
import { customsClearanceTag } from '../../../openapi'

export const metadata = {
  POST: { requireAuth: true, requireFeatures: ['customs_clearance.manage'] },
}

export async function POST(req: Request, ctx: { params: { id: string } }) {
  const auth = await getAuthFromRequest(req)
  if (!auth?.orgId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
  }

  const container = await createRequestContainer()
  const em = (container.resolve('em') as EntityManager).fork()

  const clearance = await em.findOne(ClearanceRequest, {
    id: ctx.params.id,
    organizationId: auth.orgId,
    deletedAt: null,
  })

  if (!clearance) {
    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    })
  }

  if (clearance.status !== ClearanceStatus.DRAFT && clearance.status !== ClearanceStatus.FAILED && clearance.status !== ClearanceStatus.PARSED) {
    return new Response(
      JSON.stringify({ error: 'Only draft, failed, or parsed clearances can be re-parsed' }),
      { status: 422, headers: { 'content-type': 'application/json' } },
    )
  }

  // Clean up any previous parse attempts (idempotency)
  await em.nativeDelete(ClearanceDocument, { clearanceRequestId: clearance.id })
  await em.nativeDelete(ClearanceItem, { clearanceRequestId: clearance.id })

  // Reset to DRAFT so the classify activity proceeds
  clearance.status = ClearanceStatus.DRAFT
  clearance.consistencyReport = null
  await em.flush()

  try {
    const classifyDocuments = container.resolve<(args: { clearanceRequestId: string }) => Promise<void>>(
      'workflowFunction:customsClearance.classifyDocuments',
    )
    await classifyDocuments({ clearanceRequestId: clearance.id })
  } catch (err) {
    if (err instanceof ClassificationError || (err instanceof Error && 'code' in err && 'details' in err)) {
      return buildClassificationErrorResponse(err as ClassificationError)
    }
    throw err
  }

  // Re-read status — classify activity sets it to PARSING
  await em.refresh(clearance)

  return new Response(
    JSON.stringify({ id: clearance.id, status: clearance.status }),
    { status: 202, headers: { 'content-type': 'application/json' } },
  )
}

/**
 * Builds a 400 response from a ClassificationError.
 * Used by the workflow activity error handler to surface classification failures to the API.
 */
export function buildClassificationErrorResponse(err: ClassificationError): Response {
  return new Response(
    JSON.stringify({
      error: 'classification_failed',
      code: err.code,
      message: err.message,
      expected: err.details.expected,
      actual: err.details.actual,
    }),
    { status: 400, headers: { 'content-type': 'application/json' } },
  )
}

const pathParamsSchema = z.object({
  id: z.string().uuid(),
})

const parseResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.string(),
})

const postDoc: OpenApiMethodDoc = {
  summary: 'Trigger document parsing',
  description: 'Parses the uploaded documents, extracts structured data, creates ClearanceDocument and ClearanceItem records, runs consistency checks, and sets status to parsed.',
  tags: [customsClearanceTag],
  responses: [
    { status: 202, description: 'Parsing triggered.', schema: parseResponseSchema },
  ],
  errors: [
    { status: 400, description: 'Document classification failed (missing, duplicate, or unknown types)', schema: z.object({ error: z.literal('classification_failed'), code: z.string(), message: z.string(), expected: z.array(z.string()).optional(), actual: z.record(z.string(), z.number()).optional() }) },
    { status: 401, description: 'Authentication required', schema: z.object({ error: z.string() }) },
    { status: 404, description: 'Clearance request not found', schema: z.object({ error: z.string() }) },
    { status: 422, description: 'Clearance is not in draft status', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Parse clearance documents',
  pathParams: pathParamsSchema,
  methods: {
    POST: postDoc,
  },
}
