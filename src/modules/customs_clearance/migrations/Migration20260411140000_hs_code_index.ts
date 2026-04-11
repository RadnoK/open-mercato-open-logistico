import { Migration } from '@mikro-orm/migrations'

export class Migration20260411140000_hs_code_index extends Migration {

  override async up(): Promise<void> {
    // pgvector extension — hand-added (not produced by the generator).
    this.addSql(`create extension if not exists vector;`)

    this.addSql(`create table "customs_clearance_hs_code_index" ("id" uuid not null default gen_random_uuid(), "code" text not null, "chapter" text not null, "heading" text not null, "description" text not null, "path_descriptions" jsonb not null, "language" text not null default 'EN', "embedding" vector(768) not null, "embedding_model" text not null, "source_date" date not null, "indexed_at" timestamptz not null, constraint "customs_clearance_hs_code_index_pkey" primary key ("id"));`)
    this.addSql(`create index "customs_clearance_hs_code_index_chapter_idx" on "customs_clearance_hs_code_index" ("chapter");`)
    this.addSql(`create index "customs_clearance_hs_code_index_heading_idx" on "customs_clearance_hs_code_index" ("heading");`)
    this.addSql(`create index "customs_clearance_hs_code_index_lang_date_chapter_idx" on "customs_clearance_hs_code_index" ("language", "source_date", "chapter");`)
    this.addSql(`alter table "customs_clearance_hs_code_index" add constraint "customs_clearance_hs_code_index_code_lang_date_uniq" unique ("code", "language", "source_date");`)

    // HNSW index for cosine similarity — hand-added, not produced by the generator.
    this.addSql(`create index "customs_clearance_hs_code_index_embedding_hnsw" on "customs_clearance_hs_code_index" using hnsw ("embedding" vector_cosine_ops);`)

    // View alias so the query engine (which derives table name from entity class
    // name as "hs_code_index_entries") can find the table during reindex.
    this.addSql(`create or replace view "hs_code_index_entries" as select * from "customs_clearance_hs_code_index";`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop view if exists "hs_code_index_entries";`)
    this.addSql(`drop table if exists "customs_clearance_hs_code_index" cascade;`)
  }

}
