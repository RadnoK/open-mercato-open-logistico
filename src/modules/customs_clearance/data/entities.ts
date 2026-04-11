import { Entity, PrimaryKey, Property, Enum } from '@mikro-orm/core'

export enum ClearanceStatus {
  DRAFT = 'draft',
  PARSING = 'parsing',
  PARSED = 'parsed',
  VERIFIED = 'verified',
  CLASSIFYING = 'classifying',
  COMPLETED = 'completed',
  FAILED = 'failed',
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

  @Property({ name: 'consistency_report', type: 'jsonb', nullable: true })
  consistencyReport?: unknown | null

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
