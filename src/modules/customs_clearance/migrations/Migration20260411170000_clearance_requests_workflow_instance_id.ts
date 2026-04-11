import { Migration } from '@mikro-orm/migrations'

export class Migration20260411170000_clearance_requests_workflow_instance_id extends Migration {

  override async up(): Promise<void> {
    this.addSql(
      `alter table "clearance_requests" add column "workflow_instance_id" uuid null;`,
    )
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "clearance_requests" drop column if exists "workflow_instance_id";`)
  }

}
