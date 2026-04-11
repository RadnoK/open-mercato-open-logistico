import { z } from 'zod'
import { ClearanceStatus } from './entities'

export const clearanceStatusSchema = z.nativeEnum(ClearanceStatus)

export const createClearanceRequestSchema = z.object({
  title: z.string().min(1).max(500),
  billOfLadingAttachmentId: z.string().uuid().optional(),
  commercialInvoiceAttachmentId: z.string().uuid().optional(),
  packingListAttachmentId: z.string().uuid().optional(),
})

export type CreateClearanceRequestInput = z.infer<typeof createClearanceRequestSchema>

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
