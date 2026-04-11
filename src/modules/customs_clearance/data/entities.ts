import { Entity, PrimaryKey, Property, Enum, Index } from '@mikro-orm/core'

export enum ClearanceStatus {
  DRAFT = 'draft',
  PARSING = 'parsing',
  PARSED = 'parsed',
  VERIFIED = 'verified',
  CLASSIFYING = 'classifying',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum DocumentType {
  BILL_OF_LADING = 'bill_of_lading',
  COMMERCIAL_INVOICE = 'commercial_invoice',
  PACKING_LIST = 'packing_list',
}

@Entity({ tableName: 'clearance_requests' })
export class ClearanceRequest {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ type: 'text' })
  title!: string

  @Enum({ items: () => ClearanceStatus, default: ClearanceStatus.DRAFT })
  status: ClearanceStatus = ClearanceStatus.DRAFT

  @Property({ name: 'bill_of_lading_attachment_id', type: 'uuid', nullable: true })
  billOfLadingAttachmentId?: string | null

  @Property({ name: 'commercial_invoice_attachment_id', type: 'uuid', nullable: true })
  commercialInvoiceAttachmentId?: string | null

  @Property({ name: 'packing_list_attachment_id', type: 'uuid', nullable: true })
  packingListAttachmentId?: string | null

  @Property({ name: 'workflow_instance_id', type: 'uuid', nullable: true })
  workflowInstanceId?: string | null

  @Property({ name: 'consistency_report', type: 'jsonb', nullable: true })
  consistencyReport?: unknown | null

  @Property({ name: 'workflow_instance_id', type: 'uuid', nullable: true })
  workflowInstanceId?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'clearance_documents' })
export class ClearanceDocument {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Index()
  @Property({ name: 'clearance_request_id', type: 'uuid' })
  clearanceRequestId!: string

  @Enum({ items: () => DocumentType })
  document_type!: DocumentType

  @Property({ name: 'attachment_id', type: 'uuid', nullable: true })
  attachmentId?: string | null

  @Property({ name: 'raw_text', type: 'text', nullable: true })
  rawText?: string | null

  @Property({ name: 'extracted_data', type: 'jsonb', nullable: true })
  extractedData?: unknown | null

  @Property({ name: 'classified_type', type: 'text', nullable: true })
  classifiedType?: 'bill_of_lading' | 'commercial_invoice' | 'packing_list' | 'unknown' | null

  @Property({ name: 'classification_confidence', type: 'text', nullable: true })
  classificationConfidence?: 'high' | 'medium' | 'low' | null

  @Property({ name: 'classification_reasoning', type: 'text', nullable: true })
  classificationReasoning?: string | null

  @Property({ name: 'extraction_errors', type: 'jsonb', nullable: true })
  extractionErrors?: string[] | null

  @Index()
  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Index()
  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

/**
 * Shared HS-code vector index for the ISZTAR4 nomenclature tree.
 *
 * NOT tenant-scoped — HS tariff data is public and identical for every tenant,
 * so a single shared table avoids duplicating ~15k rows per organization.
 *
 * The `embedding` column is declared as a raw `vector(768)` DDL type; the
 * migration hand-adds `CREATE EXTENSION vector` before this table is created.
 * We don't read or write it through MikroORM — upserts go via raw SQL in the
 * reindex worker, and the cosine-similarity queries in OPE-68 use raw SQL too.
 * Declaring it here keeps the migration generator aware of the column.
 */
@Entity({ tableName: 'customs_clearance_hs_code_index' })
export class HsCodeIndexEntry {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ type: 'text' })
  code!: string

  @Index()
  @Property({ type: 'text' })
  chapter!: string

  @Index()
  @Property({ type: 'text' })
  heading!: string

  @Property({ type: 'text' })
  description!: string

  @Property({ name: 'path_descriptions', type: 'jsonb' })
  pathDescriptions!: string[]

  @Property({ type: 'text', default: 'EN' })
  language: string = 'EN'

  @Property({ type: 'string', columnType: 'vector(768)' })
  embedding!: string

  @Property({ name: 'embedding_model', type: 'text' })
  embeddingModel!: string

  @Property({ name: 'source_date', type: 'date' })
  sourceDate!: string

  @Property({ name: 'indexed_at', type: Date, onCreate: () => new Date() })
  indexedAt: Date = new Date()
}

@Entity({ tableName: 'clearance_items' })
export class ClearanceItem {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Index()
  @Property({ name: 'clearance_request_id', type: 'uuid' })
  clearanceRequestId!: string

  @Property({ type: 'text' })
  description!: string

  @Property({ name: 'description_pl', type: 'text', nullable: true })
  descriptionPl?: string | null

  @Property({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  quantity?: string | null

  @Property({ name: 'unit_price', type: 'decimal', precision: 14, scale: 4, nullable: true })
  unitPrice?: string | null

  @Property({ name: 'total_value', type: 'decimal', precision: 14, scale: 4, nullable: true })
  totalValue?: string | null

  @Property({ type: 'varchar', length: 10, nullable: true })
  currency?: string | null

  @Property({ name: 'gross_weight', type: 'decimal', precision: 12, scale: 4, nullable: true })
  grossWeight?: string | null

  @Property({ name: 'net_weight', type: 'decimal', precision: 12, scale: 4, nullable: true })
  netWeight?: string | null

  @Property({ name: 'container_number', type: 'varchar', length: 50, nullable: true })
  containerNumber?: string | null

  @Property({ type: 'jsonb', nullable: true })
  identifiers?: { type: string; value: string }[] | null

  @Property({ name: 'hs_code_suggestions', type: 'jsonb', nullable: true })
  hsCodeSuggestions?: unknown | null

  @Property({ name: 'selected_hs_code', type: 'varchar', length: 20, nullable: true })
  selectedHsCode?: string | null

  @Property({ name: 'selected_hs_description', type: 'text', nullable: true })
  selectedHsDescription?: string | null

  @Property({ name: 'selected_hs_measures', type: 'jsonb', nullable: true })
  selectedHsMeasures?: unknown | null

  @Property({ name: 'hs_search_status', type: 'varchar', length: 20, default: 'pending' })
  hsSearchStatus: 'pending' | 'running' | 'done' | 'failed' = 'pending'

  @Property({ name: 'hs_search_error', type: 'text', nullable: true })
  hsSearchError?: string | null

  @Property({ name: 'consistency_errors', type: 'jsonb', nullable: true })
  consistencyErrors?: unknown | null

  @Index()
  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Index()
  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}
