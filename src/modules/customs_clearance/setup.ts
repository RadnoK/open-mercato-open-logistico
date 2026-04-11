import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'

const WORKFLOW_ID = 'customs_clearance_processing'

const workflowDefinition = {
  steps: [
    { stepId: 'start', stepName: 'Start', stepType: 'START', description: 'Clearance request created with uploaded documents' },
    { stepId: 'classify_documents', stepName: 'Classify Documents', stepType: 'AUTOMATED', description: 'Classify each uploaded attachment as B/L, Invoice, or Packing List and validate the set is complete' },
    { stepId: 'parse_documents', stepName: 'Parse Documents', stepType: 'AUTOMATED', description: 'Extract structured data from uploaded shipping documents via LLM' },
    { stepId: 'verify_consistency', stepName: 'Verify Consistency', stepType: 'AUTOMATED', description: 'Cross-validate extracted data across all three documents' },
    {
      stepId: 'classify_hs', stepName: 'Classify HS Codes', stepType: 'USER_TASK',
      description: 'Review extracted data, consistency report, and select HS codes for each item',
      userTaskConfig: {
        taskName: 'Review and Select HS Codes',
        description: 'Review parsed document data, resolve any consistency issues, and select the correct HS tariff code for each line item',
        formSchema: {
          type: 'object',
          properties: { confirmed: { type: 'boolean', description: 'All HS codes have been selected and verified' } },
          required: ['confirmed'],
        },
      },
    },
    { stepId: 'end', stepName: 'Completed', stepType: 'END', description: 'Clearance processing complete' },
  ],
  transitions: [
    {
      transitionId: 'start_to_classify', transitionName: 'Begin Document Classification', fromStepId: 'start', toStepId: 'classify_documents', trigger: 'auto', priority: 100,
      activities: [{
        activityId: 'classify_docs', activityName: 'Classify Shipping Documents', activityType: 'EXECUTE_FUNCTION', async: true,
        config: { functionName: 'customsClearance.classifyDocuments', args: { clearanceRequestId: '{{context.clearanceRequestId}}' } },
        retryPolicy: { maxAttempts: 2, initialIntervalMs: 5000, backoffCoefficient: 2, maxIntervalMs: 30000 },
      }],
    },
    { transitionId: 'classify_to_parse', transitionName: 'Classification Complete', fromStepId: 'classify_documents', toStepId: 'parse_documents', trigger: 'auto', priority: 100 },
    {
      transitionId: 'parse_to_verify', transitionName: 'Parsing Complete', fromStepId: 'parse_documents', toStepId: 'verify_consistency', trigger: 'auto', priority: 100,
      activities: [{
        activityId: 'parse_docs', activityName: 'Parse Shipping Documents', activityType: 'EXECUTE_FUNCTION', async: true,
        config: { functionName: 'customsClearance.parseDocuments', args: { clearanceRequestId: '{{context.clearanceRequestId}}' } },
        retryPolicy: { maxAttempts: 2, initialIntervalMs: 5000, backoffCoefficient: 2, maxIntervalMs: 30000 },
      }],
    },
    {
      transitionId: 'verify_to_classify', transitionName: 'Consistency Check Complete', fromStepId: 'verify_consistency', toStepId: 'classify_hs', trigger: 'auto', priority: 100,
      activities: [{
        activityId: 'run_consistency_check', activityName: 'Check Cross-Document Consistency', activityType: 'EXECUTE_FUNCTION',
        config: { functionName: 'customsClearance.checkConsistency', args: { clearanceRequestId: '{{context.clearanceRequestId}}' } },
      }],
    },
    {
      transitionId: 'classify_to_end', transitionName: 'Classification Confirmed', fromStepId: 'classify_hs', toStepId: 'end', trigger: 'manual', priority: 100,
      activities: [{
        activityId: 'emit_clearance_completed', activityName: 'Emit Clearance Completed Event', activityType: 'EMIT_EVENT', async: true,
        config: { eventType: 'customs_clearance.clearance.completed', payload: { clearanceRequestId: '{{context.clearanceRequestId}}', completedBy: '{{task.completedBy}}', timestamp: '{{now}}' } },
      }],
    },
  ],
  triggers: [{
    triggerId: 'on_clearance_created', name: 'Start on Clearance Created',
    description: 'Automatically start the clearance processing workflow when a new clearance request is created',
    eventPattern: 'customs_clearance.clearance.created',
    config: {
      contextMapping: [
        { targetKey: 'clearanceRequestId', sourceExpression: 'entity.id' },
        { targetKey: 'title', sourceExpression: 'entity.title' },
      ],
      maxConcurrentInstances: 10,
      entityType: 'ClearanceRequest',
    },
    enabled: true, priority: 100,
  }],
}

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    superadmin: ['customs_clearance.*'],
    admin: ['customs_clearance.*'],
    employee: ['customs_clearance.view'],
  },

  seedDefaults: async (ctx) => {
    const { WorkflowDefinition } = await import('@open-mercato/core/modules/workflows/data/entities')

    const existing = await ctx.em.findOne(WorkflowDefinition, {
      workflowId: WORKFLOW_ID,
      tenantId: ctx.tenantId,
      organizationId: ctx.organizationId,
    })

    if (existing) {
      const needsUpdate =
        existing.definition.steps.length !== workflowDefinition.steps.length ||
        existing.definition.transitions.length !== workflowDefinition.transitions.length
      if (needsUpdate) {
        existing.definition = workflowDefinition
        await ctx.em.flush()
      }
      return
    }

    const workflow = ctx.em.create(WorkflowDefinition, {
      workflowId: WORKFLOW_ID,
      workflowName: 'Customs Clearance Document Processing',
      description: '4-step clearance pipeline: Upload → Parse Documents → Verify Consistency → Classify HS Codes',
      version: 1,
      enabled: true,
      metadata: { category: 'Customs', tags: ['customs', 'clearance', 'documents', 'hs-codes'], icon: 'file-search' },
      definition: workflowDefinition,
      tenantId: ctx.tenantId,
      organizationId: ctx.organizationId,
    })
    ctx.em.persist(workflow)
    await ctx.em.flush()
  },
}

export default setup
