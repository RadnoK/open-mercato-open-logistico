import { z } from 'zod'
import { getAuthFromRequest } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { ClearanceRequest } from '../../../../data/entities'
import { UserTask } from '@open-mercato/core/modules/workflows/data/entities'
import { completeUserTask } from '@open-mercato/core/modules/workflows/lib/task-handler'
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

  if (!clearance.workflowInstanceId) {
    return new Response(JSON.stringify({ error: 'No workflow instance linked to this clearance' }), {
      status: 422,
      headers: { 'content-type': 'application/json' },
    })
  }

  // Find the active UserTask for this workflow instance
  const task = await em.findOne(UserTask, {
    workflowInstanceId: clearance.workflowInstanceId,
    status: { $in: ['PENDING', 'IN_PROGRESS'] },
  })

  if (!task) {
    return new Response(JSON.stringify({ error: 'No active user task found for this clearance' }), {
      status: 422,
      headers: { 'content-type': 'application/json' },
    })
  }

  // Complete the workflow UserTask — the engine handles the transition
  // to END and runs the completeClearance activity (sets status + emits event)
  await completeUserTask(em, container, {
    taskId: task.id,
    formData: { confirmed: true },
    userId: auth.sub,
  })

  // Re-read clearance to get the updated status from the completeClearance activity
  await em.refresh(clearance)

  return new Response(
    JSON.stringify({ id: clearance.id, status: clearance.status }),
    { headers: { 'content-type': 'application/json' } },
  )
}

const pathParamsSchema = z.object({ id: z.string().uuid() })
const responseSchema = z.object({ id: z.string().uuid(), status: z.string() })

const postDoc: OpenApiMethodDoc = {
  summary: 'Complete classification',
  description: 'Completes the workflow user task for a clearance request, marking it as completed after HS code classification.',
  tags: [customsClearanceTag],
  responses: [
    { status: 200, description: 'Clearance completed.', schema: responseSchema },
  ],
  errors: [
    { status: 401, description: 'Authentication required', schema: z.object({ error: z.string() }) },
    { status: 404, description: 'Not found', schema: z.object({ error: z.string() }) },
    { status: 422, description: 'No workflow or active task', schema: z.object({ error: z.string() }) },
  ],
}

export const openApi: OpenApiRouteDoc = {
  tag: customsClearanceTag,
  summary: 'Complete clearance classification',
  pathParams: pathParamsSchema,
  methods: { POST: postDoc },
}
