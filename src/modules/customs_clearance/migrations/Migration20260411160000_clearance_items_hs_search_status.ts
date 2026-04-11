import { Migration } from '@mikro-orm/migrations'

export class Migration20260411160000_clearance_items_hs_search_status extends Migration {

  override async up(): Promise<void> {
    this.addSql(
      `alter table "clearance_items" add column "hs_search_status" varchar(20) not null default 'pending';`,
    )
    this.addSql(
      `alter table "clearance_items" add column "hs_search_error" text null;`,
    )
    this.addSql(
      `create index "clearance_items_hs_search_status_index" on "clearance_items" ("hs_search_status");`,
    )
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "clearance_items_hs_search_status_index";`)
    this.addSql(`alter table "clearance_items" drop column if exists "hs_search_error";`)
    this.addSql(`alter table "clearance_items" drop column if exists "hs_search_status";`)
  }

}
