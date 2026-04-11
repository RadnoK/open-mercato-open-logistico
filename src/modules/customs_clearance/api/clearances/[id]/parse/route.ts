import { z } from 'zod'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiMethodDoc, OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import {
  ClearanceRequest,
  ClearanceDocument,
  ClearanceItem,
  ClearanceStatus,
  DocumentType,
} from '../../../../data/entities'
import { ClassificationError } from '../../../../lib/document-classifier'
import { customsClearanceTag } from '../../../openapi'

export const metadata = {
  POST: { requireAuth: true, requireFeatures: ['customs_clearance.manage'] },
}

export async function POST(_req: Request, ctx: { params: { id: string } }) {
  const auth = await getAuthFromCookies()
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

  if (clearance.status !== ClearanceStatus.DRAFT) {
    return new Response(
      JSON.stringify({ error: 'Only draft clearances can be parsed' }),
      { status: 422, headers: { 'content-type': 'application/json' } },
    )
  }

  clearance.status = ClearanceStatus.PARSING

  // Clean up any previous parse attempts (idempotency)
  await em.nativeDelete(ClearanceDocument, { clearanceRequestId: clearance.id })
  await em.nativeDelete(ClearanceItem, { clearanceRequestId: clearance.id })

  // Create stub ClearanceDocuments (will be replaced by real LLM parsing)
  const now = new Date()
  const blDoc = em.create(ClearanceDocument, {
    clearanceRequestId: clearance.id,
    document_type: DocumentType.BILL_OF_LADING,
    attachmentId: clearance.billOfLadingAttachmentId ?? null,
    organizationId: clearance.organizationId,
    tenantId: clearance.tenantId,
    createdAt: now,
    updatedAt: now,
    rawText: '[stub] Bill of Lading raw text — will be replaced by markitdown extraction',
    extractedData: {
      blNumber: 'STUB-BL-001',
      shipper: { name: 'Stub Shipper Co.', address: '123 Port St, Shanghai' },
      consignee: { name: 'Stub Consignee Ltd', address: '456 Warehouse Rd, Warsaw' },
      portOfLoading: 'CNSHA',
      portOfDischarge: 'PLGDY',
      containers: [{ number: 'STUB1234567', type: '40HC' }],
      goodsDescription: 'Used motor vehicles',
      totalPackages: 10,
      grossWeightKg: 5000,
      items: [
        { description: 'Used Toyota Corolla 2020', vin: 'JTDKN3DU5L0123456', quantity: 5 },
        { description: 'Used Honda Civic 2021', vin: 'SHHFK8G70MU234567', quantity: 5 },
      ],
    },
    extractionErrors: null,
  })

  const invoiceDoc = em.create(ClearanceDocument, {
    clearanceRequestId: clearance.id,
    document_type: DocumentType.COMMERCIAL_INVOICE,
    attachmentId: clearance.commercialInvoiceAttachmentId ?? null,
    organizationId: clearance.organizationId,
    tenantId: clearance.tenantId,
    createdAt: now,
    updatedAt: now,
    rawText: '[stub] Commercial Invoice raw text — will be replaced by markitdown extraction',
    extractedData: {
      invoiceNumber: 'STUB-INV-2026-001',
      invoiceDate: '2026-04-01',
      seller: { name: 'Stub Shipper Co.', country: 'CN' },
      buyer: { name: 'Stub Consignee Ltd' },
      currency: 'USD',
      items: [
        { description: 'Used Toyota Corolla 2020', vin: 'JTDKN3DU5L0123456', quantity: 5, unitPrice: 4500, totalAmount: 22500, grossWeightKg: 2500 },
        { description: 'Used Honda Civic 2021', vin: 'SHHFK8G70MU234567', quantity: 5, unitPrice: 5000, totalAmount: 25000, grossWeightKg: 2500 },
      ],
      totalQuantity: 10,
      totalAmount: 47500,
      totalGrossWeightKg: 5000,
    },
    extractionErrors: null,
  })

  const packingDoc = em.create(ClearanceDocument, {
    clearanceRequestId: clearance.id,
    document_type: DocumentType.PACKING_LIST,
    attachmentId: clearance.packingListAttachmentId ?? null,
    organizationId: clearance.organizationId,
    tenantId: clearance.tenantId,
    createdAt: now,
    updatedAt: now,
    rawText: '[stub] Packing List raw text — will be replaced by markitdown extraction',
    extractedData: {
      seller: { name: 'Stub Shipper Co.' },
      buyer: { name: 'Stub Consignee Ltd' },
      items: [
        { description: 'Used Toyota Corolla 2020', containerNumber: 'STUB1234567', quantity: 5, grossWeightKg: 2500 },
        { description: 'Used Honda Civic 2021', containerNumber: 'STUB1234567', quantity: 5, grossWeightKg: 2500 },
      ],
      totalQuantity: 10,
      totalGrossWeightKg: 5000,
    },
    extractionErrors: null,
  })

  em.persist([blDoc, invoiceDoc, packingDoc])

  // Create stub ClearanceItems (from invoice line items)
  const item1 = em.create(ClearanceItem, {
    clearanceRequestId: clearance.id,
    organizationId: clearance.organizationId,
    tenantId: clearance.tenantId,
    createdAt: now,
    updatedAt: now,
    description: 'Used Toyota Corolla 2020',
    descriptionPl: 'Używana Toyota Corolla 2020',
    quantity: '5.0000',
    unitPrice: '4500.0000',
    totalValue: '22500.0000',
    currency: 'USD',
    grossWeight: '2500.0000',
    netWeight: '2400.0000',
    containerNumber: 'STUB1234567',
    vin: 'JTDKN3DU5L0123456',
  })

  const item2 = em.create(ClearanceItem, {
    clearanceRequestId: clearance.id,
    organizationId: clearance.organizationId,
    tenantId: clearance.tenantId,
    createdAt: now,
    updatedAt: now,
    description: 'Used Honda Civic 2021',
    descriptionPl: 'Używana Honda Civic 2021',
    quantity: '5.0000',
    unitPrice: '5000.0000',
    totalValue: '25000.0000',
    currency: 'USD',
    grossWeight: '2500.0000',
    netWeight: '2400.0000',
    containerNumber: 'STUB1234567',
    vin: 'SHHFK8G70MU234567',
  })

  em.persist([item1, item2])

  // Stub consistency report
  clearance.consistencyReport = [
    {
      field: 'Total Gross Weight (kg)',
      source1: 'Bill of Lading',
      source2: 'Commercial Invoice',
      value1: 5000,
      value2: 5000,
      status: 'match',
      message: 'Gross weight matches across B/L and Invoice',
    },
    {
      field: 'Total Gross Weight (kg)',
      source1: 'Bill of Lading',
      source2: 'Packing List',
      value1: 5000,
      value2: 5000,
      status: 'match',
      message: 'Gross weight matches across B/L and Packing List',
    },
    {
      field: 'Total Packages',
      source1: 'Bill of Lading',
      source2: 'Packing List',
      value1: 10,
      value2: 10,
      status: 'match',
      message: 'Total packages match across B/L and Packing List',
    },
    {
      field: 'Sender / Shipper',
      source1: 'Bill of Lading',
      source2: 'Commercial Invoice',
      value1: 'Stub Shipper Co.',
      value2: 'Stub Shipper Co.',
      status: 'match',
      message: 'Shipper/seller names match',
    },
    {
      field: 'Receiver / Consignee',
      source1: 'Bill of Lading',
      source2: 'Commercial Invoice',
      value1: 'Stub Consignee Ltd',
      value2: 'Stub Consignee Ltd',
      status: 'match',
      message: 'Consignee/buyer names match',
    },
  ]

  clearance.status = ClearanceStatus.PARSED
  await em.flush()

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
