import type { EntityManager } from '@mikro-orm/postgresql'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'node:url'

const __esmDirname = path.dirname(fileURLToPath(import.meta.url))

type WorkflowSeedScope = { tenantId: string; organizationId: string }

export async function seedClearanceWorkflow(
  em: EntityManager,
  scope: WorkflowSeedScope,
): Promise<void> {
  const filePath = path.join(__esmDirname, '..', 'examples', 'clearance-processing-definition.json')
  if (!fs.existsSync(filePath)) {
    console.warn('[customs_clearance] Workflow seed file not found:', filePath)
    return
  }

  const seed = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  const workflowId = seed.workflowId as string

  // Dynamically import the WorkflowDefinition entity to avoid hard coupling
  const { WorkflowDefinition } = await import('@open-mercato/core/modules/workflows/data/entities')

  const existing = await em.findOne(WorkflowDefinition, {
    workflowId,
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
  })

  if (existing) {
    const seedStepCount = seed.definition.steps.length
    const existingStepCount = existing.definition.steps.length
    const seedTransitionCount = seed.definition.transitions.length
    const existingTransitionCount = existing.definition.transitions.length

    if (seedStepCount !== existingStepCount || seedTransitionCount !== existingTransitionCount) {
      console.log(
        `[customs_clearance] Updating workflow ${workflowId} (steps: ${existingStepCount}→${seedStepCount}, transitions: ${existingTransitionCount}→${seedTransitionCount})`,
      )
      existing.definition = seed.definition
      await em.flush()
    }

    return
  }

  const workflow = em.create(WorkflowDefinition, {
    ...seed,
    workflowId,
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
  })
  em.persist(workflow)
  await em.flush()
  console.log(`[customs_clearance] Seeded workflow: ${workflowId}`)
}
