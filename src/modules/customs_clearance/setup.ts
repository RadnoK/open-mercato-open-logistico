import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    superadmin: ['customs_clearance.*'],
    admin: ['customs_clearance.*'],
    employee: ['customs_clearance.view'],
  },
}

export const workflowDefinition = {
  workflowId: 'customs_clearance_processing',
  workflowName: 'Customs Clearance Document Processing',
  version: 1,
  definition: {
    steps: [
      { stepId: 'start', stepName: 'Start', stepType: 'START' },
      { stepId: 'parse_documents', stepName: 'Parse Documents', stepType: 'AUTOMATED' },
      { stepId: 'verify_consistency', stepName: 'Verify Consistency', stepType: 'AUTOMATED' },
      {
        stepId: 'classify_hs',
        stepName: 'Classify HS Codes',
        stepType: 'USER_TASK',
        userTaskConfig: {
          taskName: 'Review and Select HS Codes',
          description: 'Review extracted data, consistency report, and select HS codes for each item',
          formSchema: {
            type: 'object',
            properties: {
              confirmed: { type: 'boolean', description: 'All HS codes selected and verified' },
            },
            required: ['confirmed'],
          },
        },
      },
      { stepId: 'end', stepName: 'Completed', stepType: 'END' },
    ],
    transitions: [
      { transitionId: 'start_to_parse', fromStepId: 'start', toStepId: 'parse_documents', trigger: 'auto', priority: 100 },
      {
        transitionId: 'parse_to_verify',
        fromStepId: 'parse_documents',
        toStepId: 'verify_consistency',
        trigger: 'auto',
        priority: 100,
        activities: [{
          activityId: 'parse_docs',
          activityType: 'EXECUTE_FUNCTION',
          async: true,
          config: { functionName: 'customsClearance.parseDocuments', args: { clearanceRequestId: '{{context.clearanceRequestId}}' } },
        }],
      },
      {
        transitionId: 'verify_to_classify',
        fromStepId: 'verify_consistency',
        toStepId: 'classify_hs',
        trigger: 'auto',
        priority: 100,
        activities: [{
          activityId: 'run_consistency_check',
          activityType: 'EXECUTE_FUNCTION',
          config: { functionName: 'customsClearance.checkConsistency', args: { clearanceRequestId: '{{context.clearanceRequestId}}' } },
        }],
      },
      { transitionId: 'classify_to_end', fromStepId: 'classify_hs', toStepId: 'end', trigger: 'manual', priority: 100 },
    ],
  },
} as const

export default setup
