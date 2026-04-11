import { Migration } from '@mikro-orm/migrations'

export class Migration20260411120000_clearance_documents_items extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table "clearance_documents" ("id" uuid not null default gen_random_uuid(), "clearance_request_id" uuid not null, "document_type" text not null, "attachment_id" uuid null, "raw_text" text null, "extracted_data" jsonb null, "extraction_errors" jsonb null, "organization_id" uuid not null, "tenant_id" uuid not null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, constraint "clearance_documents_pkey" primary key ("id"));`)
    this.addSql(`create index "clearance_documents_clearance_request_id_idx" on "clearance_documents" ("clearance_request_id");`)
    this.addSql(`create index "clearance_documents_org_idx" on "clearance_documents" ("organization_id");`)
    this.addSql(`create index "clearance_documents_tenant_idx" on "clearance_documents" ("tenant_id");`)

    this.addSql(`create table "clearance_items" ("id" uuid not null default gen_random_uuid(), "clearance_request_id" uuid not null, "description" text not null, "description_pl" text null, "quantity" numeric(12,4) null, "unit_price" numeric(14,4) null, "total_value" numeric(14,4) null, "currency" varchar(10) null, "gross_weight" numeric(12,4) null, "net_weight" numeric(12,4) null, "container_number" varchar(50) null, "vin" varchar(50) null, "engine_number" varchar(100) null, "hs_code_suggestions" jsonb null, "selected_hs_code" varchar(20) null, "selected_hs_description" text null, "selected_hs_measures" jsonb null, "consistency_errors" jsonb null, "organization_id" uuid not null, "tenant_id" uuid not null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, constraint "clearance_items_pkey" primary key ("id"));`)
    this.addSql(`create index "clearance_items_clearance_request_id_idx" on "clearance_items" ("clearance_request_id");`)
    this.addSql(`create index "clearance_items_org_idx" on "clearance_items" ("organization_id");`)
    this.addSql(`create index "clearance_items_tenant_idx" on "clearance_items" ("tenant_id");`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "clearance_items" cascade;`)
    this.addSql(`drop table if exists "clearance_documents" cascade;`)
  }

}
