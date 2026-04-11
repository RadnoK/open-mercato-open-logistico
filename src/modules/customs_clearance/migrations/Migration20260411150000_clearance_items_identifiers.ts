import { Migration } from '@mikro-orm/migrations'

export class Migration20260411150000_clearance_items_identifiers extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "clearance_items" drop column if exists "vin";`)
    this.addSql(`alter table "clearance_items" drop column if exists "engine_number";`)
    this.addSql(`alter table "clearance_items" add column "identifiers" jsonb null;`)
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "clearance_items" drop column if exists "identifiers";`)
    this.addSql(`alter table "clearance_items" add column "vin" varchar(50) null;`)
    this.addSql(`alter table "clearance_items" add column "engine_number" varchar(100) null;`)
  }

}
