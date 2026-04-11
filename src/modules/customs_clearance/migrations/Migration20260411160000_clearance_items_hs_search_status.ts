import { Migration } from '@mikro-orm/migrations'

export class Migration20260411160000_clearance_items_hs_search_status extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "clearance_items" add column if not exists "hs_search_status" varchar(20) not null default 'pending';`)
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "clearance_items" drop column if exists "hs_search_status";`)
  }

}
