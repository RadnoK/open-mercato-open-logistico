import type { ZodSchema } from 'zod'
import { getParsingModel } from '../../../lib/ai-provider'
import { generateStructured } from '../../../lib/ai/structured-output'
import { DocumentType } from '../data/entities'
import {
  billOfLadingSchema,
  commercialInvoiceSchema,
  packingListSchema,
} from '../data/validators'

const SYSTEM_PROMPT = `You are a customs document parser. Extract structured data from the provided shipping document text. Be precise with numbers, dates, and identifiers. If a field is not present in the document, omit it.

For each line item, extract all unique identifiers into the "identifiers" array using snake_case type labels. Common types: vin, engine_number, serial_number, chassis_number, imei. Use whatever label best describes the identifier found in the document.`

const schemaByType: Record<DocumentType, ZodSchema> = {
  [DocumentType.BILL_OF_LADING]: billOfLadingSchema,
  [DocumentType.COMMERCIAL_INVOICE]: commercialInvoiceSchema,
  [DocumentType.PACKING_LIST]: packingListSchema,
}

const labelByType: Record<DocumentType, string> = {
  [DocumentType.BILL_OF_LADING]: 'Bill of Lading',
  [DocumentType.COMMERCIAL_INVOICE]: 'Commercial Invoice',
  [DocumentType.PACKING_LIST]: 'Packing List',
}

const schemaNameByType: Record<DocumentType, string> = {
  [DocumentType.BILL_OF_LADING]: 'bill_of_lading',
  [DocumentType.COMMERCIAL_INVOICE]: 'commercial_invoice',
  [DocumentType.PACKING_LIST]: 'packing_list',
}

export function getSchemaForDocumentType(documentType: DocumentType): ZodSchema {
  return schemaByType[documentType]
}

const MAX_RETRIES = 3

export async function parseDocument(
  rawText: string,
  documentType: DocumentType,
): Promise<{ data: unknown; errors: string[] }> {
  const schema = schemaByType[documentType]
  const label = labelByType[documentType]

  const errors: string[] = []

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await generateStructured({
        model: getParsingModel(),
        schema,
        schemaName: schemaNameByType[documentType],
        system: SYSTEM_PROMPT,
        prompt: `Extract all fields from this ${label} document:\n\n${rawText}`,
      })

      return { data: result.object, errors: [] }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      errors.push(`Attempt ${attempt}/${MAX_RETRIES}: ${message}`)
      // eslint-disable-next-line no-console
      console.warn(`[customs_clearance] Parse attempt ${attempt}/${MAX_RETRIES} failed for ${label}:`, message)
    }
  }

  return { data: null, errors }
}
