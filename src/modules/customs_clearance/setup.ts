import type { ModuleSetupConfig } from "@open-mercato/shared/modules/setup";

const WORKFLOW_ID = "customs_clearance_processing";

/**
 * Daily ISZTAR4 reindex cron (OPE-103).
 *
 * One system-scoped schedule per language — the OPE-90 worker takes one
 * `{ language }` payload per job, and running both in a single cron would
 * serialize them on the concurrency-1 `customs-clearance-index` queue with
 * no benefit. Independent schedules let the scheduler enqueue both at 03:00
 * and the queue handles them one at a time.
 *
 * Registration is idempotent by id — safe to re-run seedDefaults per tenant
 * (SchedulerService.register() upserts). IDs are deterministic UUIDs
 * pre-computed via UUIDv5 from human-readable keys.
 */
type HsIndexSchedule = { id: string; name: string; language: "EN" | "PL" };
const HS_INDEX_SCHEDULES: HsIndexSchedule[] = [
  {
    id: "28925112-4fc3-5c7b-be93-7cfed1e2e572",
    name: "Customs Clearance — HS code index daily reindex (EN)",
    language: "EN",
  },
  {
    id: "5239308a-69d9-5b97-bf89-37494f5e098d",
    name: "Customs Clearance — HS code index daily reindex (PL)",
    language: "PL",
  },
];

type SchedulerServiceLike = {
  register: (registration: {
    id: string;
    name: string;
    description?: string;
    scopeType: "system" | "organization" | "tenant";
    organizationId?: string;
    tenantId?: string;
    scheduleType: "cron" | "interval";
    scheduleValue: string;
    timezone?: string;
    targetType: "queue" | "command";
    targetQueue?: string;
    targetPayload?: unknown;
    sourceType?: "user" | "module";
    sourceModule?: string;
    isEnabled?: boolean;
  }) => Promise<void>;
};

const workflowDefinition = {
  steps: [
    {
      stepId: "start",
      stepName: "Start",
      stepType: "START",
      description: "Clearance request created with uploaded documents",
    },
    {
      stepId: "extract_text",
      stepName: "Extract Text",
      stepType: "AUTOMATED",
      description: "Extract text from uploaded document files via OCR/LLM",
    },
    {
      stepId: "classify_documents",
      stepName: "Classify Documents",
      stepType: "AUTOMATED",
      description:
        "Classify each uploaded attachment as B/L, Invoice, or Packing List and validate the set is complete",
    },
    {
      stepId: "parse_documents",
      stepName: "Parse Documents",
      stepType: "AUTOMATED",
      description:
        "Extract structured data from uploaded shipping documents via LLM",
    },
    {
      stepId: "verify_consistency",
      stepName: "Verify Consistency",
      stepType: "AUTOMATED",
      description: "Cross-validate extracted data across all three documents",
    },
    {
      stepId: "suggest_hs",
      stepName: "Suggest HS Codes",
      stepType: "AUTOMATED",
      description:
        "Run AI-powered HS code suggestions for all parsed line items",
    },
    {
      stepId: "classify_hs",
      stepName: "Classify HS Codes",
      stepType: "USER_TASK",
      description:
        "Review extracted data, consistency report, and select HS codes for each item",
      userTaskConfig: {
        taskName: "Review and Select HS Codes",
        description:
          "Review parsed document data, resolve any consistency issues, and select the correct HS tariff code for each line item",
        formSchema: {
          type: "object",
          properties: {
            confirmed: {
              type: "boolean",
              description: "All HS codes have been selected and verified",
            },
          },
          required: ["confirmed"],
        },
      },
    },
    {
      stepId: "end",
      stepName: "Completed",
      stepType: "END",
      description: "Clearance processing complete",
    },
  ],
  transitions: [
    {
      transitionId: "start_to_extract",
      transitionName: "Begin Text Extraction",
      fromStepId: "start",
      toStepId: "extract_text",
      trigger: "auto",
      priority: 100,
      activities: [
        {
          activityId: "link_workflow",
          activityName: "Link Workflow Instance",
          activityType: "EXECUTE_FUNCTION",
          config: {
            functionName: "customsClearance.linkWorkflowInstance",
            args: { clearanceRequestId: "{{context.clearanceRequestId}}" },
          },
        },
        {
          activityId: "extract_text",
          activityName: "Extract Text from Documents",
          activityType: "EXECUTE_FUNCTION",
          config: {
            functionName: "customsClearance.extractText",
            args: { clearanceRequestId: "{{context.clearanceRequestId}}" },
          },
          retryPolicy: {
            maxAttempts: 2,
            initialIntervalMs: 5000,
            backoffCoefficient: 2,
            maxIntervalMs: 30000,
          },
        },
      ],
    },
    {
      transitionId: "extract_to_classify",
      transitionName: "Text Extraction Complete",
      fromStepId: "extract_text",
      toStepId: "classify_documents",
      trigger: "auto",
      priority: 100,
      activities: [
        {
          activityId: "classify_docs",
          activityName: "Classify Shipping Documents",
          activityType: "EXECUTE_FUNCTION",
          config: {
            functionName: "customsClearance.classifyDocuments",
            args: { clearanceRequestId: "{{context.clearanceRequestId}}" },
          },
          retryPolicy: {
            maxAttempts: 2,
            initialIntervalMs: 5000,
            backoffCoefficient: 2,
            maxIntervalMs: 30000,
          },
        },
      ],
    },
    {
      transitionId: "classify_to_parse",
      transitionName: "Classification Complete",
      fromStepId: "classify_documents",
      toStepId: "parse_documents",
      trigger: "auto",
      priority: 100,
    },
    {
      transitionId: "parse_to_verify",
      transitionName: "Parsing Complete",
      fromStepId: "parse_documents",
      toStepId: "verify_consistency",
      trigger: "auto",
      priority: 100,
      activities: [
        {
          activityId: "parse_docs",
          activityName: "Parse Shipping Documents",
          activityType: "EXECUTE_FUNCTION",
          config: {
            functionName: "customsClearance.parseDocuments",
            args: { clearanceRequestId: "{{context.clearanceRequestId}}" },
          },
          retryPolicy: {
            maxAttempts: 2,
            initialIntervalMs: 5000,
            backoffCoefficient: 2,
            maxIntervalMs: 30000,
          },
        },
      ],
    },
    {
      transitionId: "verify_to_suggest",
      transitionName: "Consistency Check Complete",
      fromStepId: "verify_consistency",
      toStepId: "suggest_hs",
      trigger: "auto",
      priority: 100,
      activities: [
        {
          activityId: "run_consistency_check",
          activityName: "Check Cross-Document Consistency",
          activityType: "EXECUTE_FUNCTION",
          config: {
            functionName: "customsClearance.checkConsistency",
            args: { clearanceRequestId: "{{context.clearanceRequestId}}" },
          },
        },
      ],
    },
    {
      transitionId: "suggest_to_classify",
      transitionName: "HS Suggestions Complete",
      fromStepId: "suggest_hs",
      toStepId: "classify_hs",
      trigger: "auto",
      priority: 100,
      activities: [
        {
          activityId: "suggest_hs_codes",
          activityName: "Suggest HS Codes for Items",
          activityType: "EXECUTE_FUNCTION",
          async: true,
          config: {
            functionName: "customsClearance.suggestHsCodes",
            args: { clearanceRequestId: "{{context.clearanceRequestId}}" },
          },
          retryPolicy: {
            maxAttempts: 2,
            initialIntervalMs: 5000,
            backoffCoefficient: 2,
            maxIntervalMs: 30000,
          },
        },
      ],
    },
    {
      transitionId: "classify_to_end",
      transitionName: "Classification Confirmed",
      fromStepId: "classify_hs",
      toStepId: "end",
      trigger: "manual",
      priority: 100,
      activities: [
        {
          activityId: "complete_clearance",
          activityName: "Mark Clearance Completed",
          activityType: "EXECUTE_FUNCTION",
          config: {
            functionName: "customsClearance.completeClearance",
            args: { clearanceRequestId: "{{context.clearanceRequestId}}" },
          },
        },
      ],
    },
  ],
  triggers: [
    {
      triggerId: "on_clearance_created",
      name: "Start on Clearance Created",
      description:
        "Automatically start the clearance processing workflow when a new clearance request is created",
      eventPattern: "customs_clearance.clearance.created",
      config: {
        contextMapping: [
          { targetKey: "clearanceRequestId", sourceExpression: "id" },
        ],
        maxConcurrentInstances: 10,
        entityType: "ClearanceRequest",
      },
      enabled: true,
      priority: 100,
    },
  ],
};

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    superadmin: ["customs_clearance.*", "workflows.*"],
    admin: ["customs_clearance.*", "workflows.*"],
    employee: ["customs_clearance.view", "workflows.view"],
  },

  seedDefaults: async (ctx) => {
    const { WorkflowDefinition } =
      await import("@open-mercato/core/modules/workflows/data/entities");

    const existing = await ctx.em.findOne(WorkflowDefinition, {
      workflowId: WORKFLOW_ID,
      tenantId: ctx.tenantId,
      organizationId: ctx.organizationId,
    });

    if (existing) {
      const existingTriggers = existing.definition?.triggers ?? [];
      const needsUpdate =
        existing.definition.steps.length !== workflowDefinition.steps.length ||
        existing.definition.transitions.length !==
          workflowDefinition.transitions.length ||
        existingTriggers.length !== workflowDefinition.triggers.length;
      if (needsUpdate) {
        existing.definition = workflowDefinition;
        await ctx.em.flush();
      }
      return;
    }

    const workflow = ctx.em.create(WorkflowDefinition, {
      workflowId: WORKFLOW_ID,
      workflowName: "Customs Clearance Document Processing",
      description:
        "5-step clearance pipeline: Upload → Parse Documents → Verify Consistency → Suggest HS Codes → Classify HS Codes",
      version: 1,
      enabled: true,
      metadata: {
        category: "Customs",
        tags: ["customs", "clearance", "documents", "hs-codes"],
        icon: "file-search",
      },
      definition: workflowDefinition,
      tenantId: ctx.tenantId,
      organizationId: ctx.organizationId,
    });
    ctx.em.persist(workflow);
    await ctx.em.flush();

    // Register the daily ISZTAR4 reindex cron schedules (OPE-103). System-
    // scoped, so they only get persisted once even though seedDefaults runs
    // per tenant — the scheduler upserts by id. Fail soft if the scheduler
    // module is absent so tenant init keeps working.
    let schedulerService: SchedulerServiceLike | null = null;
    try {
      schedulerService =
        ctx.container.resolve<SchedulerServiceLike>("schedulerService");
    } catch {
      // eslint-disable-next-line no-console
      console.warn(
        "[customs_clearance] schedulerService not available — skipping HS index cron registration",
      );
    }

    if (schedulerService) {
      for (const schedule of HS_INDEX_SCHEDULES) {
        await schedulerService.register({
          id: schedule.id,
          name: schedule.name,
          description:
            "Rebuilds the customs_clearance_hs_code_index table from the ISZTAR4 nomenclature tree. Idempotent — the worker skips entries whose (code, language, source_date, embedding_model) already matches.",
          scopeType: "system",
          scheduleType: "cron",
          scheduleValue: "0 3 * * *",
          timezone: "UTC",
          targetType: "queue",
          targetQueue: "customs-clearance-index",
          targetPayload: { language: schedule.language },
          sourceType: "module",
          sourceModule: "customs_clearance",
          isEnabled: true,
        });
      }
    }
  },
};

export default setup;
