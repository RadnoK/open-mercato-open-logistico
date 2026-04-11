# Customs Clearance Module

Automates customs clearance by classifying trade documents, extracting structured data, checking cross-document consistency, and matching goods to HS codes via vector search.

Three document types are supported: **Bill of Lading**, **Commercial Invoice**, and **Packing List**. All three must be uploaded to form a complete clearance request.

## Workflow

Each clearance request goes through a 4-step processing pipeline:

```
Start → Classify Documents → Parse Documents → Verify Consistency → Classify HS Codes → Completed
         (automated)         (automated)        (automated)          (manual gate)
```

- **Classify Documents** — LLM classifies each uploaded attachment by document type
- **Parse Documents** — LLM extracts structured data (parties, items, weights, amounts)
- **Verify Consistency** — Cross-document validation (weights, quantities, party names)
- **Classify HS Codes** — User reviews suggested tariff codes and confirms selection

Retry policy: 2 attempts, 5s initial backoff (exponential 2x, max 30s). Max 10 concurrent instances.

## Entities

| Entity | Table | Description |
|---|---|---|
| ClearanceRequest | `clearance_requests` | Top-level request with status lifecycle (DRAFT → PARSING → PARSED → VERIFIED → CLASSIFYING → COMPLETED / FAILED) |
| ClearanceDocument | `clearance_documents` | Uploaded document with classification result, raw text, and extracted structured data |
| ClearanceItem | `clearance_items` | Line item from commercial invoice — description, quantities, weights, identifiers, HS code suggestions |
| HsCodeIndexEntry | `customs_clearance_hs_code_index` | Vector index of HS tariff codes with 768-dim embeddings for semantic search (shared, not tenant-scoped) |

## AI Features

| Feature | File | What it does |
|---|---|---|
| Document Classification | `lib/document-classifier.ts` | Classifies uploaded docs as Bill of Lading, Commercial Invoice, or Packing List (with confidence score) |
| Document Parsing | `lib/document-parser.ts` | Extracts structured data from classified documents using LLM structured output |
| Consistency Checking | `lib/consistency-checker.ts` | Cross-document item matching (LLM-based with Dice coefficient fallback) — compares weights, quantities, shipper names across docs |
| HS Code Embeddings | `lib/embedding-provider.ts` | Embeds HS code descriptions into 768-dim vectors for semantic search |
| HS Code Indexing | `lib/hs-code-indexer.ts` | Fetches ISZTAR4 nomenclature, embeds it, stores in pgvector |
| Parse Pipeline | `subscribers/parse-triggered.ts` | Event-driven: classify -> parse -> create items -> consistency check |
| Reindex Worker | `workers/reindex-hs-codes.ts` | Background job to rebuild the HS code vector index |

## API Endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/api/clearances` | Create a new clearance request |
| GET | `/api/clearances` | List clearance requests (paginated, sortable) |
| GET | `/api/clearances/{id}` | Get clearance detail with documents, items, and consistency report |
| POST | `/api/clearances/{id}/parse` | Trigger document classification and parsing (202 Accepted) |
| POST | `/api/hs-code-index/reindex` | Queue HS code index rebuild (202 Accepted) |

## Events

| Event | Category | Client Broadcast |
|---|---|---|
| `customs_clearance.clearance.created` | crud | yes |
| `customs_clearance.clearance.updated` | crud | yes |
| `customs_clearance.clearance.deleted` | crud | yes |
| `customs_clearance.clearance.parse_triggered` | lifecycle | yes |
| `customs_clearance.clearance.classified` | lifecycle | yes |
| `customs_clearance.clearance.parsed` | lifecycle | yes |
| `customs_clearance.clearance.completed` | lifecycle | yes |
| `customs_clearance.hs_index.reindexed` | lifecycle | no |

## Background Jobs

**Reindex Worker** (`workers/reindex-hs-codes.ts`) — rebuilds the HS code vector index from ISZTAR4 nomenclature data. Concurrency: 1.

Two daily cron schedules are registered in `setup.ts`:
- `customs_clearance.hs_index.reindex.en` — English, 03:00 UTC
- `customs_clearance.hs_index.reindex.pl` — Polish, 03:00 UTC

## Permissions

| Feature | Description |
|---|---|
| `customs_clearance.view` | View clearance requests |
| `customs_clearance.create` | Create clearance requests |
| `customs_clearance.manage` | Manage requests (parse, reindex) |

Default roles: **superadmin** and **admin** get all features; **employee** gets view only.