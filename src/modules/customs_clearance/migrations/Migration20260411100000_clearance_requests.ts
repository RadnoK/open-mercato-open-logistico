import { Migration } from '@mikro-orm/migrations'

export class Migration20260411100000_clearance_requests extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table "clearance_requests" ("id" uuid not null default gen_random_uuid(), "organization_id" uuid not null, "tenant_id" uuid not null, "title" text not null, "status" text not null default 'draft', "bill_of_lading_attachment_id" uuid null, "commercial_invoice_attachment_id" uuid null, "packing_list_attachment_id" uuid null, "consistency_report" jsonb null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "completed_at" timestamptz null, "deleted_at" timestamptz null, constraint "clearance_requests_pkey" primary key ("id"));`)
    this.addSql(`create index "clearance_requests_org_tenant_idx" on "clearance_requests" ("organization_id", "tenant_id");`)
    this.addSql(`create index "clearance_requests_status_idx" on "clearance_requests" ("status");`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "clearance_requests" cascade;`)
  }

}
