import { getClassificationModel, assertChatConfigured } from '../../../lib/ai-provider'
import { generateStructured } from '../../../lib/ai/structured-output'
import { documentClassificationSchema, type DocumentClassification } from '../data/validators'

const SYSTEM_PROMPT = `You are a customs document classifier. Read the text of the uploaded document and decide which shipping document it is: Bill of Lading, Commercial Invoice, or Packing List. If none fit (e.g. it's a waybill, manifest, or unrelated file), return "unknown".

Here are characteristic snippets for each document type:

## Bill of Lading (B/L)
Example snippet:
"""
BILL OF LADING No. MAEU-2024-HKG-0451
Carrier: Maersk Line
Shipper: Guangzhou Textile Co., Ltd.
Consignee: To Order of Bank of Africa
Port of Loading: Hong Kong (HKHKG)
Port of Discharge: Mombasa (KEMBA)
Container No: MSKU7294831 / 40' HC
Shipped on Board: 2024-11-15
"""
Key signals: B/L number with carrier code prefix, shipper/consignee, port of loading/discharge, container numbers, "shipped on board" date.

## Commercial Invoice
Example snippet:
"""
COMMERCIAL INVOICE
Invoice No: INV-2024-3892
Date: 2024-11-10
Seller: Guangzhou Textile Co., Ltd.
Buyer: Kampala Garments Ltd.
Item: 100% Cotton T-Shirts (HS 6109.10)
Qty: 5,000 pcs | Unit Price: USD 2.40 | Total: USD 12,000.00
Trade Terms: FOB Hong Kong
Total Invoice Value: USD 12,000.00
"""
Key signals: unit prices, line totals, currency, seller/buyer, HS codes, trade terms (Incoterms), total invoice value.

## Packing List
Example snippet:
"""
PACKING LIST
P/L No: PL-2024-3892
Container: MSKU7294831
Carton 1-50: 100 pcs each, 5,000 pcs total
Net Weight per carton: 12.5 kg | Gross Weight: 13.2 kg
Dimensions per carton: 60 x 40 x 35 cm
Total Net Weight: 625.0 kg | Total Gross Weight: 660.0 kg
"""
Key signals: per-item or per-carton weights and dimensions, container numbers, carton counts, net/gross weight breakdowns.

## Shipment Reference
In addition to classifying the document type, extract a shipment reference that can be used to group related documents from the same shipment. Use the B/L number, invoice number, or any other unique identifier that ties documents to the same shipment. If the document references a B/L number, always prefer that. Return it in the shipmentReference field.`

export async function classifyDocument(rawText: string): Promise<DocumentClassification> {
  assertChatConfigured()
  const result = await generateStructured({
    model: getClassificationModel(),
    schema: documentClassificationSchema,
    schemaName: 'document_classification',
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
