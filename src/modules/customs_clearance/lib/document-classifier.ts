import { generateObject } from 'ai'
import { getClassificationModelId, assertChatConfigured } from '../../../lib/ai-provider'
import { documentClassificationSchema, type DocumentClassification } from '../data/validators'

const SYSTEM_PROMPT = `You are a customs document classifier. Read the text of the uploaded document and decide which shipping document it is: Bill of Lading, Commercial Invoice, or Packing List. If none fit (e.g. it's a waybill, manifest, or unrelated file), return "unknown".`

export async function classifyDocument(rawText: string): Promise<DocumentClassification> {
  assertChatConfigured()
  const result = await generateObject({
    model: getClassificationModelId(),
    schema: documentClassificationSchema,
    system: SYSTEM_PROMPT,
    prompt: `Classify this document:\n\n${rawText.slice(0, 4000)}`,
  })
  return result.object
}

export interface ClassifiedAttachment {
  attachmentId: string
  rawText: string
  classification: DocumentClassification
}

export interface ClassifiedSet {
  billOfLading: ClassifiedAttachment
  commercialInvoice: ClassifiedAttachment
  packingList: ClassifiedAttachment
}

export class ClassificationError extends Error {
  constructor(
    message: string,
    readonly code: 'missing_type' | 'duplicate_type' | 'unknown_type' | 'empty_set' | 'low_confidence',
    readonly details: { expected?: string[]; actual: Record<string, number> },
  ) {
    super(message)
    this.name = 'ClassificationError'
  }
}

const EXPECTED_TYPES = ['bill_of_lading', 'commercial_invoice', 'packing_list'] as const

/**
 * Classifies all attachments in parallel and asserts the set is complete.
 * Throws ClassificationError when the set is incomplete or has duplicates.
 */
export async function classifyAndValidateSet(
  attachments: Array<{ attachmentId: string; rawText: string }>,
): Promise<ClassifiedSet> {
  if (attachments.length === 0) {
    throw new ClassificationError(
      'No attachments provided for classification',
      'empty_set',
      { expected: [...EXPECTED_TYPES], actual: {} },
    )
  }

  const classified = await Promise.all(
    attachments.map(async (att) => {
      const classification = await classifyDocument(att.rawText)
      return { ...att, classification }
    }),
  )

  // Reject low-confidence classifications before further validation —
  // a wrong classification cascades into using the wrong extraction schema.
  const lowConfidence = classified.filter((c) => c.classification.confidence === 'low')
  if (lowConfidence.length > 0) {
    const counts: Record<string, number> = {}
    for (const c of classified) {
      counts[c.classification.documentType] = (counts[c.classification.documentType] || 0) + 1
    }
    throw new ClassificationError(
      `Low confidence classification for ${lowConfidence.length} attachment(s): ${lowConfidence.map((c) => c.attachmentId).join(', ')}`,
      'low_confidence',
      { expected: [...EXPECTED_TYPES], actual: counts },
    )
  }

  // Count by document type
  const counts: Record<string, number> = {}
  for (const c of classified) {
    counts[c.classification.documentType] = (counts[c.classification.documentType] || 0) + 1
  }

  // Check for unknown types
  const unknowns = classified.filter((c) => c.classification.documentType === 'unknown')
  if (unknowns.length > 0) {
    throw new ClassificationError(
      `Could not classify ${unknowns.length} attachment(s): ${unknowns.map((u) => u.attachmentId).join(', ')}`,
      'unknown_type',
      { expected: [...EXPECTED_TYPES], actual: counts },
    )
  }

  // Check for duplicates
  for (const type of EXPECTED_TYPES) {
    if ((counts[type] || 0) > 1) {
      throw new ClassificationError(
        `Duplicate document type: ${type} appears ${counts[type]} times`,
        'duplicate_type',
        { expected: [...EXPECTED_TYPES], actual: counts },
      )
    }
  }

  // Check for missing types
  const missing = EXPECTED_TYPES.filter((t) => !counts[t])
  if (missing.length > 0) {
    throw new ClassificationError(
      `Uploaded set is missing required document types: ${missing.join(', ')}`,
      'missing_type',
      { expected: [...EXPECTED_TYPES], actual: counts },
    )
  }

  const byType = new Map(classified.map((c) => [c.classification.documentType, c]))

  return {
    billOfLading: byType.get('bill_of_lading')!,
    commercialInvoice: byType.get('commercial_invoice')!,
    packingList: byType.get('packing_list')!,
  }
}
