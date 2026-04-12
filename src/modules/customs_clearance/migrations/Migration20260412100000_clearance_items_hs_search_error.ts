import { Migration } from '@mikro-orm/migrations'

export class Migration20260412100000_clearance_items_hs_search_error extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "clearance_items" add column if not exists "hs_search_error" text null;`)
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "clearance_items" drop column if exists "hs_search_error";`)
  }

}
