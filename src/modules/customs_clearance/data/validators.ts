import { z } from 'zod'
import { ClearanceStatus, DocumentType } from './entities'

// ── Enums ──────────────────────────────────────────────────────────────

export const clearanceStatusSchema = z.nativeEnum(ClearanceStatus)
export const documentTypeSchema = z.nativeEnum(DocumentType)

// ── Document Classification Schema ────────────────────────────────────

export const documentClassificationSchema = z.object({
  documentType: z.enum(['bill_of_lading', 'commercial_invoice', 'packing_list', 'unknown']),
  confidence: z.enum(['high', 'medium', 'low']),
  reasoning: z.string(),
  shipmentReference: z.string().optional(),
})

export type DocumentClassification = z.infer<typeof documentClassificationSchema>

// ── Item Identifiers ──────────────────────────────────────────────────

export const itemIdentifierSchema = z.object({
  type: z.string().min(1),
  value: z.string().min(1),
})

export type ItemIdentifier = z.infer<typeof itemIdentifierSchema>

// ── LLM Extraction Schemas ─────────────────────────────────────────────

export const billOfLadingSchema = z.object({
  blNumber: z.string(),
  shipper: z.object({ name: z.string(), address: z.string().optional() }),
  consignee: z.object({ name: z.string(), address: z.string().optional() }),
  notifyParty: z.string().optional(),
  vessel: z.string().optional(),
  voyage: z.string().optional(),
  portOfLoading: z.string(),
  portOfDischarge: z.string(),
  containers: z.array(z.object({
    number: z.string(),
    sealNumber: z.string().optional(),
    type: z.string().optional(),
  })),
  goodsDescription: z.string(),
  totalPackages: z.number(),
  grossWeightKg: z.number(),
  measurementCbm: z.number().optional(),
  shippedOnBoardDate: z.string().optional(),
  items: z.array(z.object({
    description: z.string(),
    identifiers: z.array(itemIdentifierSchema).optional(),
    quantity: z.number().optional(),
  })).optional(),
})

export type BillOfLadingData = z.infer<typeof billOfLadingSchema>

export const commercialInvoiceSchema = z.object({
  invoiceNumber: z.string(),
  invoiceDate: z.string(),
  seller: z.object({ name: z.string(), address: z.string().optional(), country: z.string().optional() }),
  buyer: z.object({ name: z.string(), address: z.string().optional() }),
  incoterms: z.string().optional(),
  currency: z.string(),
  items: z.array(z.object({
    description: z.string(),
    containerNumber: z.string().optional(),
    identifiers: z.array(itemIdentifierSchema).optional(),
    quantity: z.number(),
    unitPrice: z.number(),
    totalAmount: z.number(),
    grossWeightKg: z.number().nullable().optional(),
    netWeightKg: z.number().nullable().optional(),
    hsCode: z.string().optional(),
  })),
  totalQuantity: z.number(),
  totalAmount: z.number(),
  totalGrossWeightKg: z.number().nullable().optional(),
  totalNetWeightKg: z.number().nullable().optional(),
})

export type CommercialInvoiceData = z.infer<typeof commercialInvoiceSchema>

export const packingListSchema = z.object({
  packingListNumber: z.string().optional(),
  seller: z.object({ name: z.string(), address: z.string().optional() }),
  buyer: z.object({ name: z.string().optional(), address: z.string().optional() }).optional(),
  items: z.array(z.object({
    description: z.string(),
    containerNumber: z.string().optional(),
    identifiers: z.array(itemIdentifierSchema).optional(),
    quantity: z.number(),
    grossWeightKg: z.number(),
    netWeightKg: z.number().optional(),
    measurementCbm: z.number().optional(),
  })),
  totalQuantity: z.number(),
  totalGrossWeightKg: z.number(),
  totalNetWeightKg: z.number().optional(),
  totalMeasurementCbm: z.number().optional(),
})

export type PackingListData = z.infer<typeof packingListSchema>

// ── Consistency Check Types ────────────────────────────────────────────

export const consistencyCheckResultSchema = z.object({
  field: z.string(),
  source1: z.string(),
  source2: z.string(),
  value1: z.union([z.string(), z.number()]),
  value2: z.union([z.string(), z.number()]),
  status: z.enum(['match', 'mismatch', 'warning']),
  tolerance: z.string().optional(),
  message: z.string().optional(),
})

export type ConsistencyCheckResult = z.infer<typeof consistencyCheckResultSchema>

// ── Item Matching Types (LLM-based, OPE-98) ──────────────────────────

export const itemMatchGroupSchema = z.object({
  invoiceItemIndices: z.array(z.number().int().min(0)),
  packingListItemIndices: z.array(z.number().int().min(0)),
  billOfLadingItemIndices: z.array(z.number().int().min(0)),
  confidence: z.enum(['high', 'medium', 'low']),
  reasoning: z.string(),
})

export const itemMatchingResultSchema = z.object({
  matchGroups: z.array(itemMatchGroupSchema),
  unmatchedInvoiceIndices: z.array(z.number().int().min(0)),
  unmatchedPackingListIndices: z.array(z.number().int().min(0)),
  unmatchedBillOfLadingIndices: z.array(z.number().int().min(0)),
})

export type ItemMatchGroup = z.infer<typeof itemMatchGroupSchema>
export type ItemMatchingResult = z.infer<typeof itemMatchingResultSchema>

export const consistencyErrorSchema = z.object({
  field: z.string(),
  message: z.string(),
  severity: z.enum(['error', 'warning']),
})

export type ConsistencyError = z.infer<typeof consistencyErrorSchema>

// ── HS Code Types ──────────────────────────────────────────────────────

export const hsCodeSuggestionSchema = z.object({
  code: z.string(),
  description: z.string(),
  confidence: z.enum(['high', 'medium', 'low']),
  reasoning: z.string(),
  dutyRate: z.string().optional(),
  measures: z.unknown().optional(),
})

export type HsCodeSuggestion = z.infer<typeof hsCodeSuggestionSchema>

// ── ClearanceRequest Validators ────────────────────────────────────────

export const createClearanceRequestSchema = z.object({
  title: z.string().min(1).max(500),
  billOfLadingAttachmentId: z.string().uuid().optional(),
  commercialInvoiceAttachmentId: z.string().uuid().optional(),
  packingListAttachmentId: z.string().uuid().optional(),
})

export type CreateClearanceRequestInput = z.infer<typeof createClearanceRequestSchema>

export const updateClearanceRequestSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  status: clearanceStatusSchema.optional(),
  billOfLadingAttachmentId: z.string().uuid().nullable().optional(),
  commercialInvoiceAttachmentId: z.string().uuid().nullable().optional(),
  packingListAttachmentId: z.string().uuid().nullable().optional(),
  consistencyReport: z.array(consistencyCheckResultSchema).nullable().optional(),
})

export type UpdateClearanceRequestInput = z.infer<typeof updateClearanceRequestSchema>

export const listClearanceRequestsSchema = z.object({
  id: z.string().uuid().optional(),
  status: clearanceStatusSchema.optional(),
  page: z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(50),
  sortField: z.string().optional().default('created_at'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
})

export type ListClearanceRequestsQuery = z.infer<typeof listClearanceRequestsSchema>

export const clearanceRequestListItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: clearanceStatusSchema,
  organization_id: z.string().nullable().optional(),
  tenant_id: z.string().nullable().optional(),
  bill_of_lading_attachment_id: z.string().nullable().optional(),
  commercial_invoice_attachment_id: z.string().nullable().optional(),
  packing_list_attachment_id: z.string().nullable().optional(),
  created_by: z.string().nullable().optional(),
  created_at: z.coerce.date().optional(),
  updated_at: z.coerce.date().optional(),
  completed_at: z.coerce.date().nullable().optional(),
})

// ── ClearanceRequest Detail ───────────────────────────────────────────

export const clearanceRequestDetailSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: clearanceStatusSchema,
  organization_id: z.string().nullable(),
  tenant_id: z.string().nullable(),
  bill_of_lading_attachment_id: z.string().nullable(),
  commercial_invoice_attachment_id: z.string().nullable(),
  packing_list_attachment_id: z.string().nullable(),
  consistency_report: z.unknown().nullable(),
  created_by: z.string().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
  completed_at: z.coerce.date().nullable(),
  documents: z.array(z.unknown()),
  items: z.array(z.unknown()),
})

// ── ClearanceItem Validators ───────────────────────────────────────────

export const createClearanceItemSchema = z.object({
  clearanceRequestId: z.string().uuid(),
  description: z.string().min(1),
  descriptionPl: z.string().nullable().optional(),
  quantity: z.number().nullable().optional(),
  unitPrice: z.number().nullable().optional(),
  totalValue: z.number().nullable().optional(),
  currency: z.string().max(10).nullable().optional(),
  grossWeight: z.number().nullable().optional(),
  netWeight: z.number().nullable().optional(),
  containerNumber: z.string().max(50).nullable().optional(),
  identifiers: z.array(itemIdentifierSchema).nullable().optional(),
})

export type CreateClearanceItemInput = z.infer<typeof createClearanceItemSchema>

export const updateClearanceItemSchema = z.object({
  description: z.string().min(1).optional(),
  descriptionPl: z.string().nullable().optional(),
  quantity: z.number().nullable().optional(),
  unitPrice: z.number().nullable().optional(),
  totalValue: z.number().nullable().optional(),
  currency: z.string().max(10).nullable().optional(),
  grossWeight: z.number().nullable().optional(),
  netWeight: z.number().nullable().optional(),
  containerNumber: z.string().max(50).nullable().optional(),
  identifiers: z.array(itemIdentifierSchema).nullable().optional(),
  selectedHsCode: z.string().max(20).nullable().optional(),
  selectedHsDescription: z.string().nullable().optional(),
  selectedHsMeasures: z.unknown().nullable().optional(),
  hsCodeSuggestions: z.array(hsCodeSuggestionSchema).nullable().optional(),
  consistencyErrors: z.array(consistencyErrorSchema).nullable().optional(),
})

export type UpdateClearanceItemInput = z.infer<typeof updateClearanceItemSchema>
