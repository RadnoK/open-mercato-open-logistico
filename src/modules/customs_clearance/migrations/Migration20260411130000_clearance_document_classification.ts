import { Migration } from '@mikro-orm/migrations'

export class Migration20260411130000_clearance_document_classification extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "clearance_documents" add column "classified_type" text null;`)
    this.addSql(`alter table "clearance_documents" add column "classification_confidence" text null;`)
    this.addSql(`alter table "clearance_documents" add column "classification_reasoning" text null;`)
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "clearance_documents" drop column "classified_type";`)
    this.addSql(`alter table "clearance_documents" drop column "classification_confidence";`)
    this.addSql(`alter table "clearance_documents" drop column "classification_reasoning";`)
  }

}
