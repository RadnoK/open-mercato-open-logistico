# SPEC-001 — Customs Clearance Document Processing

| Field | Value |
|-------|-------|
| **Status** | Draft |
| **Created** | 2026-04-11 |
| **Builds on** | `packages/core/src/modules/attachments` (file upload, markitdown text extraction), `packages/core/src/modules/workflows` (step orchestration, user tasks, async activities), `packages/ai-assistant` (AI SDK, LLM provider patterns) |
| **Related** | ISZTAR4 REST API (`ext-isztar4.mf.gov.pl`), Vercel AI Gateway, pgvector |

## TLDR

**Key Points:**
- New `customs_clearance` module that automates the first step of customs clearance: classifying shipping documents, parsing them, cross-validating consistency, and suggesting HS tariff codes via the Polish ISZTAR4 API.
- The AI layer is **provider-agnostic**: chat completions route through Vercel AI Gateway (plain `provider/model` strings, swap by env var), embeddings route through any OpenAI-compatible endpoint via `@ai-sdk/openai` with a custom `baseURL`. No vendor-specific package is hard-coded in the module.
- Uploaded attachments are text-extracted via markitdown, then **classified** by an LLM to decide which file is a B/L vs Invoice vs Packing List (also validates the set is complete), then parsed into structured data with the appropriate Zod schema.
- A consistency checker compares shared fields across all three documents (weights, quantities, sender/receiver, item descriptions) and flags mismatches.
- HS code lookup uses a **hybrid strategy**: a local pgvector semantic index over the ISZTAR4 tariff tree is queried first; if empty or no good match, the system falls back to LLM-guided tree walking. An LLM reranker picks the top 5 candidates, and the customs agent makes the final selection.
- The 4-step flow (Upload → Classify → Parse → Verify → Classify HS) is orchestrated by a seeded workflow definition with automated steps and a user task for HS code selection.

**Scope:**
- `ClearanceRequest`, `ClearanceDocument`, `ClearanceItem`, `HsCodeIndexEntry` entities
- Provider-agnostic AI layer (`src/lib/ai-provider.ts`) for chat + embeddings
- LLM document **classification** (new stage) + structured **extraction** (both via AI Gateway)
- Cross-document consistency checker (pure logic)
- ISZTAR4 API client + pgvector semantic index + reindex worker
- Hybrid HS code search (vector first, LLM tree-walk fallback, LLM reranker)
- Backend pages: clearance list, new clearance (upload), clearance detail (parse results, consistency report, HS classification)
- Workflow definition seeded in `setup.ts` orchestrating the full pipeline
- Async workers for document parsing and HS index ingest
- i18n support (EN, PL)

**Deferred:**
- Batch processing (multiple clearance sets at once)
- Export to WinSAD or other customs declaration systems
- Historical HS code classification lookup (past decisions for similar goods)
- AI confidence scoring for HS code suggestions
- Automatic HS code selection without agent confirmation
- Customer portal access for clearance status tracking

**Concerns:**
- LLM extraction accuracy varies by document quality and language — agent must always verify parsed data
- ISZTAR4 API returns a tree structure, not a search endpoint — finding relevant codes requires navigating the hierarchy, likely with LLM assistance
- ISZTAR4 has no documented rate limits but is a government API — must handle timeouts and failures gracefully
- OpenRouter adds a dependency on a third-party LLM routing service — API key required via `OPENROUTER_API_KEY` env var

## Overview

Customs clearance begins with a repetitive, error-prone manual step: the customs agent receives three shipping documents (Bill of Lading, Commercial Invoice, Packing List), reads them, transcribes data, cross-checks consistency between documents, and looks up HS tariff codes in the customs tariff system. A single transcription error can block a container at the border.

This module automates that first step: upload the three PDFs, extract structured data via LLM, validate cross-document consistency, and present HS code suggestions from the ISZTAR4 API for the agent to confirm.

### Market Reference

**Studied:** WinSAD (Polish customs declaration software), KGH Customs (AI customs classification), Customs4Trade (HS code lookup)

**Adopted:**
- LLM-based document extraction (emerging pattern in logistics/customs tech)
- ISZTAR4 as the authoritative HS code source (official Polish/EU tariff API)
- Human-in-the-loop for final HS code selection (regulatory requirement — automated selection is not legally valid)

**Rejected:**
- OCR-only approach — structured PDFs parse better with LLM than traditional OCR pipelines
- Building a custom HS code database — ISZTAR4 is authoritative and free; maintaining a mirror adds complexity without benefit
- Fully automated classification — customs regulations require human verification of tariff codes

## Problem Statement

1. **Manual data entry**: Customs agents manually read and transcribe data from 3 documents per clearance. Each document has 10-15 fields. This takes 15-30 minutes per shipment.
2. **Cross-document errors**: Weights, quantities, and party names must match across documents. Manual comparison is tedious and errors slip through, causing border delays.
3. **HS code lookup friction**: Finding the right 10-digit HS code in a tree of ~15,000 codes requires domain expertise and time. The agent must navigate the ISZTAR4 web interface manually.
4. **No structured data**: Documents arrive as PDFs. There is no machine-readable intermediary — everything lives in the agent's head or a spreadsheet.

## Proposed Solution

### Phase 1: Module Scaffold & Data Model

Create the `customs_clearance` module with entities, validators, ACL, and basic API routes.

#### Entities

**ClearanceRequest** — one customs clearance job:

```typescript
@Entity({ tableName: 'clearance_requests' })
class ClearanceRequest {
  @PrimaryKey() id: string                          // UUID
  @Property() status: ClearanceStatus               // enum below
  @Property() title: string                         // e.g. "B/L SZSY26010596"
  @ManyToOne() organization: Organization
  @Property() tenantId: string
  @Property({ type: 'jsonb', nullable: true })
  consistencyReport: ConsistencyCheckResult[] | null
  @Property({ nullable: true }) billOfLadingAttachmentId: string
  @Property({ nullable: true }) commercialInvoiceAttachmentId: string
  @Property({ nullable: true }) packingListAttachmentId: string
  @Property() createdAt: Date
  @Property() updatedAt: Date
  @Property({ nullable: true }) completedAt: Date
  @Property({ nullable: true }) createdBy: string   // user ID
}

enum ClearanceStatus {
  DRAFT = 'draft',
  PARSING = 'parsing',
  PARSED = 'parsed',
  VERIFIED = 'verified',
  CLASSIFYING = 'classifying',
  COMPLETED = 'completed',
  FAILED = 'failed',
}
```

**ClearanceDocument** — extracted data per document:

```typescript
@Entity({ tableName: 'clearance_documents' })
class ClearanceDocument {
  @PrimaryKey() id: string
  @ManyToOne() clearanceRequest: ClearanceRequest
  @Property() documentType: DocumentType            // bill_of_lading | commercial_invoice | packing_list
  @Property({ nullable: true }) attachmentId: string
  @Property({ type: 'text', nullable: true }) rawText: string
  @Property({ type: 'jsonb', nullable: true })
  extractedData: BillOfLadingData | CommercialInvoiceData | PackingListData
  @Property({ type: 'jsonb', nullable: true }) extractionErrors: string[]
  @Property() tenantId: string
  @Property() organizationId: string
}
```

**ClearanceItem** — per line item across documents:

```typescript
@Entity({ tableName: 'clearance_items' })
class ClearanceItem {
  @PrimaryKey() id: string
  @ManyToOne() clearanceRequest: ClearanceRequest
  @Property() description: string                   // from Commercial Invoice
  @Property({ nullable: true }) descriptionPl: string // Polish translation for ISZTAR4
  @Property({ type: 'decimal', nullable: true }) quantity: number
  @Property({ type: 'decimal', nullable: true }) unitPrice: number
  @Property({ type: 'decimal', nullable: true }) totalValue: number
  @Property({ nullable: true }) currency: string
  @Property({ type: 'decimal', nullable: true }) grossWeight: number
  @Property({ type: 'decimal', nullable: true }) netWeight: number
  @Property({ nullable: true }) containerNumber: string
  @Property({ type: 'jsonb', nullable: true })
  identifiers: { type: string; value: string }[] | null  // e.g. [{type:'vin', value:'...'}, {type:'serial_number', value:'...'}]
  @Property({ type: 'jsonb', nullable: true })
  hsCodeSuggestions: HsCodeSuggestion[]
  @Property({ nullable: true }) selectedHsCode: string
  @Property({ nullable: true }) selectedHsDescription: string
  @Property({ type: 'jsonb', nullable: true })
  selectedHsMeasures: any                           // duty rates from ISZTAR4
  @Property({ type: 'jsonb', nullable: true })
  consistencyErrors: ConsistencyError[]
  @Property() tenantId: string
  @Property() organizationId: string
}
```

#### Zod Schemas for LLM Extraction

Item identifiers are generic — the LLM extracts whatever identifiers it finds (VIN, engine number, serial number, chassis number, IMEI, etc.) as `{type, value}` pairs. This keeps the system goods-type agnostic.

```typescript
const itemIdentifierSchema = z.object({
  type: z.string().min(1),   // free-form: 'vin', 'engine_number', 'serial_number', etc.
  value: z.string().min(1),
})

// Bill of Lading extraction schema
const billOfLadingSchema = z.object({
  blNumber: z.string(),
  shipper: z.object({ name: z.string(), address: z.string().optional() }),
  consignee: z.object({ name: z.string(), address: z.string().optional() }),
  notifyParty: z.string().optional(),
  vessel: z.string().optional(),
  voyage: z.string().optional(),
  portOfLoading: z.string(),
  portOfDischarge: z.string(),
  containers: z.array(z.object({
    number: z.string(),
    sealNumber: z.string().optional(),
    type: z.string().optional(),
  })),
  goodsDescription: z.string(),
  totalPackages: z.number(),
  grossWeightKg: z.number(),
  measurementCbm: z.number().optional(),
  shippedOnBoardDate: z.string().optional(),
  items: z.array(z.object({
    description: z.string(),
    identifiers: z.array(itemIdentifierSchema).optional(),
    quantity: z.number().optional(),
  })).optional(),
})

// Commercial Invoice extraction schema
const commercialInvoiceSchema = z.object({
  invoiceNumber: z.string(),
  invoiceDate: z.string(),
  seller: z.object({ name: z.string(), address: z.string().optional(), country: z.string().optional() }),
  buyer: z.object({ name: z.string(), address: z.string().optional() }),
  incoterms: z.string().optional(),
  currency: z.string(),
  items: z.array(z.object({
    description: z.string(),
    containerNumber: z.string().optional(),
    identifiers: z.array(itemIdentifierSchema).optional(),
    quantity: z.number(),
    unitPrice: z.number(),
    totalAmount: z.number(),
    grossWeightKg: z.number().optional(),
    netWeightKg: z.number().optional(),
    hsCode: z.string().optional(),
  })),
  totalQuantity: z.number(),
  totalAmount: z.number(),
  totalGrossWeightKg: z.number().optional(),
  totalNetWeightKg: z.number().optional(),
})

// Packing List extraction schema
const packingListSchema = z.object({
  packingListNumber: z.string().optional(),
  seller: z.object({ name: z.string(), address: z.string().optional() }),
  buyer: z.object({ name: z.string(), address: z.string().optional() }),
  items: z.array(z.object({
    description: z.string(),
    containerNumber: z.string().optional(),
    identifiers: z.array(itemIdentifierSchema).optional(),
    quantity: z.number(),
    grossWeightKg: z.number(),
    netWeightKg: z.number().optional(),
    measurementCbm: z.number().optional(),
  })),
  totalQuantity: z.number(),
  totalGrossWeightKg: z.number(),
  totalNetWeightKg: z.number().optional(),
  totalMeasurementCbm: z.number().optional(),
})
```

### Phase 2: Classification + Structured Extraction

This phase runs two LLM passes per attachment: first a **classifier** decides what kind of document it is (B/L, Commercial Invoice, Packing List), then a **parser** extracts structured fields using the matching Zod schema. Both passes go through the shared `src/lib/ai-provider.ts` which routes chat through Vercel AI Gateway.

#### Shared AI provider (`src/lib/ai-provider.ts`)

Provider-agnostic wrapper. Returns plain `'provider/model'` strings for chat (AI SDK v6 routes these through AI Gateway automatically when `AI_GATEWAY_API_KEY` or `VERCEL_OIDC_TOKEN` is present). Per-role helpers (`getClassificationModelId`, `getParsingModelId`, `getRerankingModelId`) so each consumer can later override its own model without touching the others.

```typescript
// src/lib/ai-provider.ts — already shipped
export function getChatModelId(): string              // default 'openai/gpt-5.4'
export function getClassificationModelId(): string
export function getParsingModelId(): string
export function getRerankingModelId(): string
export function assertChatConfigured(): void
```

Swap providers/models by changing env vars (`AI_GATEWAY_MODEL`, or per-role `AI_GATEWAY_CLASSIFICATION_MODEL`, `AI_GATEWAY_PARSING_MODEL`, `AI_GATEWAY_RERANKING_MODEL`). No code changes at call sites.

#### Step 2a — Document classifier (`lib/document-classifier.ts`)

Decides whether each uploaded attachment is a Bill of Lading, Commercial Invoice, or Packing List based on its extracted text. Also validates that the uploaded set is a complete triple — missing or duplicated types fail the clearance early with a clear error instead of flowing through the parser with wrong schemas.

```typescript
// lib/document-classifier.ts
import { generateText, Output } from 'ai'
import { z } from 'zod'
import { getClassificationModelId } from '@/lib/ai-provider'

const documentTypeSchema = z.object({
  documentType: z.enum(['bill_of_lading', 'commercial_invoice', 'packing_list', 'unknown']),
  confidence: z.enum(['high', 'medium', 'low']),
  reasoning: z.string(),
})

export async function classifyDocument(rawText: string) {
  const result = await generateText({
    model: getClassificationModelId(),
    output: Output.object({ schema: documentTypeSchema }),
    system: 'You are a customs document classifier. Read the text and decide which shipping document it is: Bill of Lading, Commercial Invoice, or Packing List. If none fit, return "unknown".',
    prompt: `Classify this document:\n\n${rawText.slice(0, 4000)}`,
  })
  return result.output
}

export interface ClassificationSet {
  billOfLading: { attachmentId: string; rawText: string }
  commercialInvoice: { attachmentId: string; rawText: string }
  packingList: { attachmentId: string; rawText: string }
}

// Classifies 3 attachments and asserts the set is complete.
// Throws ClassificationError if any type is missing or duplicated.
export async function classifyAndValidateSet(
  attachments: Array<{ id: string; rawText: string }>,
): Promise<ClassificationSet> { /* ... */ }
```

Handles the real case where the agent uploads 3 files without labeling them (and the case from `docs/set4-waybill.pdf` — where one file is a waybill, not a B/L).

#### Step 2b — Document parser (`lib/document-parser.ts`)

```typescript
// lib/document-parser.ts
import { generateText, Output } from 'ai'
import type { ZodTypeAny, z } from 'zod'
import { getParsingModelId } from '@/lib/ai-provider'

export async function parseDocument<S extends ZodTypeAny>(
  rawText: string,
  documentType: 'bill_of_lading' | 'commercial_invoice' | 'packing_list',
  schema: S,
): Promise<{ data: z.infer<S>; errors: string[] }> {
  const systemPrompt = `You are a customs document parser. Extract structured data from the provided shipping document text. Be precise with numbers, dates, and identifiers. If a field is not present in the document, omit it.`

  const result = await generateText({
    model: getParsingModelId(),
    output: Output.object({ schema }),
    system: systemPrompt,
    prompt: `Extract all fields from this ${documentType} document:\n\n${rawText}`,
  })

  return { data: result.output, errors: [] }
}
```

**Note**: uses `generateText + Output.object` from AI SDK v6 — `generateObject` was removed.

#### Async Worker

The parsing worker processes all 3 documents for a clearance request:

1. Load the 3 attachments and their `content` field (text extracted by markitdown)
2. **Classify** each attachment via `classifyAndValidateSet()` — determines which is the B/L / Invoice / Packing List and asserts the set is complete
3. **Parse** each one via `parseDocument()` with the Zod schema matching its classified type
4. Save `ClearanceDocument` records with extracted data
5. Create `ClearanceItem` records from the invoice line items
6. Update `ClearanceRequest.status` to `parsed`

### Phase 3: Consistency Checker

Pure logic — no LLM needed. Compares fields that appear in multiple documents.

```typescript
// lib/consistency-checker.ts

interface ConsistencyCheckResult {
  field: string
  source1: string        // e.g. "Bill of Lading"
  source2: string        // e.g. "Packing List"
  value1: string | number
  value2: string | number
  status: 'match' | 'mismatch' | 'warning'
  tolerance?: string     // e.g. "0 kg" or "name similarity"
  message?: string
}

export function checkConsistency(
  billOfLading: BillOfLadingData,
  commercialInvoice: CommercialInvoiceData,
  packingList: PackingListData,
): ConsistencyCheckResult[] {
  const results: ConsistencyCheckResult[] = []

  // 1. Gross weight: B/L vs Packing List (must match exactly)
  results.push(compareNumeric(
    'Total Gross Weight (kg)',
    'Bill of Lading', billOfLading.grossWeightKg,
    'Packing List', packingList.totalGrossWeightKg,
    0,
  ))

  // 2. Gross weight: B/L vs Commercial Invoice (small tolerance if invoice has net only)
  if (commercialInvoice.totalGrossWeightKg) {
    results.push(compareNumeric(
      'Total Gross Weight (kg)',
      'Bill of Lading', billOfLading.grossWeightKg,
      'Commercial Invoice', commercialInvoice.totalGrossWeightKg,
      0,
    ))
  }

  // 3. Net weight: Packing List vs Commercial Invoice (must match)
  if (packingList.totalNetWeightKg && commercialInvoice.totalNetWeightKg) {
    results.push(compareNumeric(
      'Total Net Weight (kg)',
      'Packing List', packingList.totalNetWeightKg,
      'Commercial Invoice', commercialInvoice.totalNetWeightKg,
      0,
    ))
  }

  // 4. Total packages: B/L vs Packing List (must match)
  results.push(compareNumeric(
    'Total Packages',
    'Bill of Lading', billOfLading.totalPackages,
    'Packing List', packingList.totalQuantity,
    0,
  ))

  // 5. Sender/Shipper name: B/L vs Commercial Invoice (fuzzy match)
  results.push(compareStringSimilarity(
    'Sender / Shipper',
    'Bill of Lading', billOfLading.shipper.name,
    'Commercial Invoice', commercialInvoice.seller.name,
  ))

  // 6. Receiver/Consignee name: B/L vs Commercial Invoice (fuzzy match)
  results.push(compareStringSimilarity(
    'Receiver / Consignee',
    'Bill of Lading', billOfLading.consignee.name,
    'Commercial Invoice', commercialInvoice.buyer.name,
  ))

  // 7. Per-item comparison: Invoice items vs Packing List items
  // Match by shared identifier (any type+value match), then container number, then position
  results.push(...compareLineItems(commercialInvoice.items, packingList.items))

  return results
}
```

### Phase 4: ISZTAR4 Integration & Hybrid HS Code Classification

#### ISZTAR4 Client

Already shipped as `src/modules/customs_clearance/lib/isztar-client.ts` (OPE-67). A class-based client with tag-based caching, `AbortController` timeout, and tree-walking helpers. Cache keys embed the `date` so each day's tariff snapshot is a distinct entry — no TTL field needed.

```typescript
// src/modules/customs_clearance/lib/isztar-client.ts — already shipped
export class IsztarClient {
  constructor(options?: {
    baseUrl?: string              // default https://ext-isztar4.mf.gov.pl/tariff/rest
    timeoutMs?: number            // default 15000 (gov API is slow)
    cache?: IsztarCache           // tag-based cache; optional
    tenantId?: string             // used only for cache tag scoping
  })

  async getGoodsNomenclatureCodes(page: number, language?: IsztarLanguage, date?: string): Promise<IsztarCodesResponse>
  async getMeasures(nomenclatureCode: string, language?: IsztarLanguage, date?: string): Promise<IsztarMeasuresResponse>

  // Async generator used by the vector-index ingest worker (Phase 4b).
  // Walks pages 1..N until an empty/404 response.
  async *iterateGoodsNomenclaturePages(language?, date?, maxPages?): AsyncGenerator<{ page, tree }>
}

export function padNomenclatureCode(code: string): string   // right-pad to 10 digits
export function flattenNomenclatureTree(root, opts?): FlattenedNomenclatureEntry[]
```

Errors surface as `IsztarError` with `{ endpoint, status?, cause? }` so upstream callers can distinguish transport vs. upstream failures.

#### HS Code Search Strategy — Hybrid (vector + LLM fallback)

ISZTAR4 has no text search endpoint. The original approach used LLM-tree-walking (LLM guesses chapter → fetch subtree → LLM ranks). We replace that with a **hybrid strategy** that prefers semantic search over a local pgvector index and falls back to LLM-tree-walking when the index is empty or returns no good match.

1. **Embed the query**: concatenate `itemDescription` (EN) and `itemDescriptionPl` (PL) and embed via `getEmbeddingModel()` from `src/lib/ai-provider.ts`.
2. **Vector search first**: similarity query against `customs_clearance_hs_code_index` ordered by cosine distance (`embedding <=> $1`), `LIMIT 20`. Returns `VectorCandidate[]` with code, description, path, and distance.
3. **Fallback decision**: if the index is empty for the requested `(language, source_date)` **or** the top similarity distance is above a threshold (`vectorDistanceThreshold`, default `0.45`), fall back to the legacy **LLM-tree-walk** (LLM picks chapter → fetch `/goods-nomenclature/codes` → `flattenNomenclatureTree` → LLM ranks). The tree-walk path is kept for cold-start and for products whose descriptions don't match any indexed text well.
4. **LLM reranker**: pass the top 20 candidates (from whichever branch produced them) to the LLM via `generateText + Output.object` and have it pick the top 5 with `confidence` + `reasoning`. Uses `getRerankingModelId()` from the shared AI provider.
5. **Enrich with measures**: for each of the 5 ranked candidates, call `IsztarClient.getMeasures(code, 'EN')` to get duty rates. Return `HsCodeSuggestion[]`.

```typescript
// lib/hs-code-search.ts

export interface HsCodeSuggestion {
  code: string                    // 10-digit padded
  description: string
  confidence: 'high' | 'medium' | 'low'
  reasoning: string
  dutyRate?: string
  measures?: IsztarTariffMeasure[]
  source: 'vector' | 'tree-walk'  // which branch produced this
}

export async function suggestHsCodes(
  itemDescription: string,
  itemDescriptionPl?: string,
  opts?: {
    em: EntityManager
    client: IsztarClient
    embedder: { embedBatch(texts: string[]): Promise<number[][]> }
    language?: 'EN' | 'PL'
    vectorDistanceThreshold?: number   // default 0.45
    topK?: number                      // default 20 for candidates, 5 for final
  },
): Promise<HsCodeSuggestion[]>
```

The function is **DI-free** — it takes its dependencies via `opts`. The API route (OPE-69) resolves DI tokens from the Awilix container and passes them in. This lets OPE-68 ship before the vector index table exists: if the table is missing, the vector branch returns `[]` and the tree-walk fallback runs — exactly the original spec algorithm.

### Phase 4b: HS Code Vector Index

The HS code catalogue is ~15k leaf codes in a tree. LLM-only classification requires 2+ model calls per item and systematically misses codes when the LLM guesses the wrong chapter. A local semantic index over the tree gives broader recall, cuts runtime LLM cost, and still lets the LLM handle the final ranking.

#### Entity

```typescript
// src/modules/customs_clearance/data/entities.ts

@Entity({ tableName: 'customs_clearance_hs_code_index' })
export class HsCodeIndexEntry {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ type: 'text' })
  code!: string                            // 10-digit, padded

  @Property({ type: 'text' })
  chapter!: string                         // 2 digits

  @Property({ type: 'text' })
  heading!: string                         // 4 digits

  @Property({ type: 'text' })
  description!: string

  @Property({ name: 'path_descriptions', type: 'jsonb' })
  pathDescriptions!: string[]              // ancestor descriptions, root → leaf

  @Property({ type: 'text', default: 'EN' })
  language: string = 'EN'

  @Property({ name: 'embedding', type: 'vector' as any, columnType: 'vector(768)' })
  embedding!: number[]                     // 768 dims — common denominator across providers

  @Property({ name: 'embedding_model', type: 'text' })
  embeddingModel!: string

  @Property({ name: 'source_date', type: 'date' })
  sourceDate!: Date

  @Property({ name: 'indexed_at', type: Date, onCreate: () => new Date() })
  indexedAt: Date = new Date()
}
```

**Not tenant-scoped**: HS tariff data is public and identical across tenants. Single shared table keeps the index small and avoids duplicating embeddings per tenant.

#### Migration

Hand-edit the generated migration to install `pgvector` and create the HNSW index:

```typescript
override async up(): Promise<void> {
  this.addSql(`CREATE EXTENSION IF NOT EXISTS vector;`)
  this.addSql(`
    CREATE TABLE "customs_clearance_hs_code_index" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "code" text NOT NULL,
      "chapter" text NOT NULL,
      "heading" text NOT NULL,
      "description" text NOT NULL,
      "path_descriptions" jsonb NOT NULL,
      "language" text NOT NULL DEFAULT 'EN',
      "embedding" vector(768) NOT NULL,
      "embedding_model" text NOT NULL,
      "source_date" date NOT NULL,
      "indexed_at" timestamptz NOT NULL,
      CONSTRAINT "customs_clearance_hs_code_index_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "customs_clearance_hs_code_index_uniq" UNIQUE ("code", "language", "source_date")
    );
  `)
  this.addSql(`CREATE INDEX "customs_clearance_hs_code_index_hnsw" ON "customs_clearance_hs_code_index" USING hnsw (embedding vector_cosine_ops);`)
  this.addSql(`CREATE INDEX "customs_clearance_hs_code_index_lookup" ON "customs_clearance_hs_code_index" ("language", "source_date", "chapter");`)
}
```

#### Embedding Provider

Uses `getEmbeddingModel()` from the shared `src/lib/ai-provider.ts`. That helper wraps `@ai-sdk/openai` with `createOpenAI({ baseURL })`, so any OpenAI-compatible embedding endpoint works — OpenAI native, Google `v1beta/openai`, Voyage, Mistral, Azure, a local embedder. Target dimensionality is 768 (Combined Nomenclature descriptions are short; 768 dims are sufficient for cosine retrieval). Providers that return larger vectors are truncated or configured to return 768 directly via the provider's `dimensions` parameter.

#### Ingest Worker

```typescript
// src/modules/customs_clearance/workers/reindex-hs-codes.ts

export const metadata = {
  queue: 'customs-clearance-index',
  id: 'reindex-hs-codes',
  concurrency: 1,               // full-tree walk; single-runner by design
}

export default async function handler(job: {
  data: { language?: string; date?: string; force?: boolean }
}) {
  // 1. Resolve em, cacheService from DI; create IsztarClient + embedder
  // 2. Walk pages via client.iterateGoodsNomenclaturePages(language, date)
  // 3. For each page: flattenNomenclatureTree(tree, { leavesOnly: true })
  // 4. Deduplicate by code across pages
  // 5. If !force, skip rows already present with matching (code, language, source_date, embedding_model)
  // 6. Chunk into batches of 96 → embedMany({ model: getEmbeddingModel(), values: chunk.map(toEmbedText) })
  //    where toEmbedText(entry) = `${entry.path.join(' > ')} — ${entry.description}`
  // 7. Upsert into customs_clearance_hs_code_index
  // 8. After success, delete snapshots older than the last 2 source_dates per language
  // 9. Emit customs_clearance.hs_index.reindexed event
}
```

**Idempotent** — retries or double-runs do not corrupt data. **Concurrency 1** because the worker walks the full tree; parallel runs offer no benefit.

#### Trigger

- **Primary**: `POST /api/customs-clearance/hs-code-index/reindex` (ACL: `customs_clearance.manage`) enqueues a job and returns `202 Accepted`.
- **Bootstrap**: `scripts/reindex-hs-codes.ts` — a minimal script that resolves DI and calls the worker handler directly (bypasses the queue), so first-run index population works on a cold machine without a running queue consumer.
- **Daily refresh** (future): cron-triggered, not in scope for the hackathon.

### Phase 5: Backend UI Pages

#### Clearance List Page (`backend/page.tsx`)

DataTable listing all clearance requests with columns:
- Title (B/L number), Status (badge), Created, Items count, Total value

#### New Clearance Page (`backend/clearances/new.tsx`)

Three file upload zones labeled "Bill of Lading", "Commercial Invoice", "Packing List". Upload button creates the `ClearanceRequest` and triggers the parsing workflow.

#### Clearance Detail Page (`backend/clearances/[id].tsx`)

Tabbed or stepped view showing all 4 phases:

**Tab 1 — Documents**: The 3 uploaded PDFs with extracted raw text preview.

**Tab 2 — Parsed Data**: Structured data extracted from each document in a clean table format. Agent can review and correct values.

**Tab 3 — Consistency Report**: Table showing each cross-document comparison with:
- Field name, Source 1 value, Source 2 value, Status (green check / red X / yellow warning)
- Expandable details for each mismatch

**Tab 4 — HS Classification**: For each line item:
- Product description (original + Polish translation)
- "Search ISZTAR4" button → shows suggested codes with descriptions and duty rates
- Agent clicks to select a code → saved to `ClearanceItem.selectedHsCode`
- Summary table of all items with selected codes

### Phase 6: Workflow Definition

Seeded via `setup.ts`:

```json
{
  "workflowId": "customs_clearance_processing",
  "workflowName": "Customs Clearance Document Processing",
  "version": 1,
  "definition": {
    "steps": [
      { "stepId": "start", "stepName": "Start", "stepType": "START" },
      { "stepId": "classify_documents", "stepName": "Classify Documents", "stepType": "AUTOMATED" },
      { "stepId": "parse_documents", "stepName": "Parse Documents", "stepType": "AUTOMATED" },
      { "stepId": "verify_consistency", "stepName": "Verify Consistency", "stepType": "AUTOMATED" },
      { "stepId": "classify_hs", "stepName": "Classify HS Codes", "stepType": "USER_TASK",
        "userTaskConfig": {
          "taskName": "Review and Select HS Codes",
          "description": "Review extracted data, consistency report, and select HS codes for each item",
          "formSchema": {
            "type": "object",
            "properties": {
              "confirmed": { "type": "boolean", "description": "All HS codes selected and verified" }
            },
            "required": ["confirmed"]
          }
        }
      },
      { "stepId": "end", "stepName": "Completed", "stepType": "END" }
    ],
    "transitions": [
      { "transitionId": "start_to_classify_docs", "fromStepId": "start", "toStepId": "classify_documents", "trigger": "auto", "priority": 100 },
      { "transitionId": "classify_docs_to_parse", "fromStepId": "classify_documents", "toStepId": "parse_documents", "trigger": "auto", "priority": 100,
        "activities": [{
          "activityId": "classify_docs",
          "activityType": "EXECUTE_FUNCTION",
          "config": { "functionName": "customsClearance.classifyDocuments", "args": { "clearanceRequestId": "{{context.clearanceRequestId}}" } }
        }]
      },
      { "transitionId": "parse_to_verify", "fromStepId": "parse_documents", "toStepId": "verify_consistency", "trigger": "auto", "priority": 100,
        "activities": [{
          "activityId": "parse_docs",
          "activityType": "EXECUTE_FUNCTION",
          "async": true,
          "config": { "functionName": "customsClearance.parseDocuments", "args": { "clearanceRequestId": "{{context.clearanceRequestId}}" } }
        }]
      },
      { "transitionId": "verify_to_classify", "fromStepId": "verify_consistency", "toStepId": "classify_hs", "trigger": "auto", "priority": 100,
        "activities": [{
          "activityId": "run_consistency_check",
          "activityType": "EXECUTE_FUNCTION",
          "config": { "functionName": "customsClearance.checkConsistency", "args": { "clearanceRequestId": "{{context.clearanceRequestId}}" } }
        }]
      },
      { "transitionId": "classify_to_end", "fromStepId": "classify_hs", "toStepId": "end", "trigger": "manual", "priority": 100 }
    ]
  }
}
```

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Backend UI Pages                            │
│  List → New (Upload) → Detail (Documents / Parsed / Consistency /   │
│                                HS Classification)                    │
└────────────────────────────────┬────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────┐
│                        API Routes (/api/)                            │
│  POST clearances, GET clearances/:id, POST parse,                   │
│  GET isztar/:code, POST items/:id/hs-code,                          │
│  POST hs-code-index/reindex                                          │
└────────────────────────────────┬────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────┐
│                          Workflow Engine                             │
│  START → CLASSIFY_DOCS → PARSE (async) → VERIFY → CLASSIFY_HS (user) │
└──┬──────────────┬────────────────┬────────────────┬────────────────┘
   │              │                │                │
┌──▼──────┐  ┌───▼────────┐  ┌────▼──────────┐  ┌──▼──────────────┐
│Attach-  │  │ AI Gateway │  │ Embedder      │  │  ISZTAR4 REST   │
│ments    │  │  (chat —   │  │  (OpenAI-     │  │  (government    │
│(upload +│  │  classify, │  │   compat      │  │  tariff API,    │
│markit-  │  │  parse,    │  │   baseURL)    │  │  read-only)     │
│down)    │  │  rerank)   │  │               │  │                 │
└─────────┘  └────────────┘  └──────┬────────┘  └────────┬────────┘
                                    │                    │
                           ┌────────▼────────────────────▼────────┐
                           │  pgvector: hs_code_index              │
                           │  ingested from ISZTAR4 by a worker,   │
                           │  queried per item at HS search time   │
                           └───────────────────────────────────────┘
```

### AI Provider Architecture

The module uses two distinct AI layers, both configured entirely through environment variables. No vendor-specific provider package is hard-coded in module code.

| Layer | Mechanism | Used by | Env vars |
|---|---|---|---|
| **Chat** | Vercel AI Gateway (plain `'provider/model'` strings, routed automatically by AI SDK v6) | Document classifier, document parser, HS tree-walk fallback, HS candidate reranker | `AI_GATEWAY_API_KEY` (static) or `VERCEL_OIDC_TOKEN` (Vercel deploys); `AI_GATEWAY_MODEL` default `openai/gpt-5.4`; optional per-role overrides `AI_GATEWAY_CLASSIFICATION_MODEL`, `AI_GATEWAY_PARSING_MODEL`, `AI_GATEWAY_RERANKING_MODEL` |
| **Embeddings** | `@ai-sdk/openai` with custom `baseURL` (any OpenAI-compatible endpoint) | HS code index ingest worker, HS code search query | `EMBEDDING_BASE_URL`, `EMBEDDING_API_KEY`, `EMBEDDING_MODEL` default `text-embedding-3-small` |

**Pipeline stages and providers:**

| Stage | Call type | Provider layer |
|---|---|---|
| ⓵ Document classification | chat (`generateText + Output.object`) | AI Gateway |
| ⓶ Structured extraction (B/L, Invoice, Packing List) | chat (`generateText + Output.object`) | AI Gateway |
| ⓷ Consistency check | pure logic | — |
| ⓸a Embed query description | embed (`embed`) | OpenAI-compat baseURL |
| ⓸a Embed ISZTAR HS codes (ingest, per snapshot) | embed (`embedMany`, batch 96) | OpenAI-compat baseURL |
| ⓸b pgvector similarity search | SQL | — |
| ⓸c LLM tree-walk fallback (chapter guess + candidate gather) | chat (`generateText + Output.object`) | AI Gateway |
| ⓸d LLM candidate reranker (top 20 → top 5) | chat (`generateText + Output.object`) | AI Gateway |

**Why two layers instead of one?** AI Gateway routes chat across providers with failover, cost tracking, and audit logging — but at time of writing it does not serve embeddings (confirmed in Vercel docs: *"For embeddings, use a direct provider SDK"*). Rather than bolt a chat-only gateway onto a vendor-specific embedding SDK, we keep both layers env-driven and independent.

**Swap scenarios:**
- Move chat to Anthropic: `export AI_GATEWAY_MODEL=anthropic/claude-sonnet-4.6` — no code change.
- Move embeddings from OpenAI to Google: `export EMBEDDING_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `export EMBEDDING_MODEL=text-embedding-004` — no code change.
- Move embeddings to Voyage: `export EMBEDDING_BASE_URL=https://api.voyageai.com/v1`, `export EMBEDDING_MODEL=voyage-3-lite` — no code change.
- Use a local embedder: point `EMBEDDING_BASE_URL` at a local vLLM / LiteLLM / Ollama endpoint that exposes the OpenAI-compatible embeddings shape.

## API Contracts

### POST /api/customs-clearance/clearances
Create a new clearance request with 3 attachment IDs.

**Request:**
```json
{
  "billOfLadingAttachmentId": "uuid",
  "commercialInvoiceAttachmentId": "uuid",
  "packingListAttachmentId": "uuid",
  "title": "B/L SZSY26010596"
}
```

**Response:** `201` with `ClearanceRequest` object.

### GET /api/customs-clearance/clearances/:id
Returns the full clearance request with documents, items, and consistency report.

### POST /api/customs-clearance/clearances/:id/parse
Triggers async document parsing. Returns `202 Accepted`.

### GET /api/customs-clearance/clearances/:id/isztar/:itemId
Queries ISZTAR4 for HS code suggestions for a specific item. Returns array of `HsCodeSuggestion`.

### POST /api/customs-clearance/clearances/:id/items/:itemId/hs-code
Save the agent's HS code selection.

**Request:**
```json
{
  "hsCode": "8704230000",
  "hsDescription": "Motor vehicles for transport of goods - GVW > 20 tonnes"
}
```

## Risks & Impact Review

| Risk | Severity | Affected Area | Mitigation | Residual Risk |
|------|----------|---------------|------------|---------------|
| LLM extraction inaccuracy | Medium | Data quality | Agent always reviews parsed data; editable fields | Agent may miss subtle errors |
| Document misclassification (e.g. waybill vs B/L) | Medium | Parsing | Classifier returns `unknown` + low confidence → clearance fails early with clear error; set-completeness assertion catches missing types | Rare cases where classifier is confidently wrong slip through to parser |
| ISZTAR4 API downtime | Low | HS classification | Timeout handling, retry, fallback to manual lookup | Agent falls back to web browser |
| AI Gateway / embedder cost | Low | Operations | Default model is cheap (`openai/gpt-5.4`); tag all calls for per-feature cost attribution; cache repeated queries | Unexpected cost spike on high volume |
| AI Gateway outage | Low | All LLM stages | Gateway routes across providers with failover when `order` is configured; classifier/parser/reranker degrade gracefully | Full outage blocks LLM stages until restored |
| Document format variation | Medium | Parsing | Flexible zod schemas with optional fields; LLM handles format diversity | Unusual document layouts may parse poorly |
| Rate limiting by ISZTAR4 | Low | HS classification | Sequential requests with small delays; cache responses | Could be throttled under heavy use |
| Vector index stale after tariff update | Medium | HS classification | Daily cron reindex; retain last 2 snapshots per language for rollback | Index may lag tariff changes by up to 24h |
| pgvector extension unavailable on target DB | Low | Deployment | Require Postgres 14+ with `pgvector >= 0.5`; document in README and verify at provisioning | Cold deploys on bare PG fail hard — must be caught early |
| Embedding provider outage during ingest | Low | Index bootstrap | Idempotent upsert keyed on `(code, language, source_date)` lets ingest resume from the last batch | Partial index during outage — queries fall back to LLM tree-walk |
| Dimension drift when swapping embedding providers | Medium | Index schema | Target 768 dims; providers returning larger vectors must be configured to shorten natively (OpenAI `dimensions` param) or the index must be rebuilt | Silent similarity degradation if someone swaps providers without rebuilding |

## Final Compliance Report

- [ ] No direct ORM relationships between modules (uses attachment IDs, not relations)
- [ ] All entities tenant-scoped (`organizationId`, `tenantId`)
- [ ] Inputs validated with zod (`data/validators.ts`)
- [ ] API routes export `openApi` specs
- [ ] ACL features declared in `acl.ts` with defaults in `setup.ts`
- [ ] Events declared in `events.ts` with `as const`
- [ ] i18n: no hardcoded strings, locale files for EN/PL
- [ ] Worker uses queue contract (`workers/parse-documents.ts`)
- [ ] Workflow definition seeded in `setup.ts`
- [ ] No `any` types — zod schemas with `z.infer`

## Team Split

Three parallel workstreams. Jacek delivers the module scaffold + entities + zod schemas first (~1h) to unblock the other two.

### Jacek: Workflow + Parsing + API

Module foundation and the core document processing pipeline.

| File | Purpose |
|------|---------|
| `index.ts` | Module metadata |
| `acl.ts` | `customs_clearance.view`, `.create`, `.manage` |
| `setup.ts` | Seed workflow definition, default role features |
| `events.ts` | `customs_clearance.clearance.created`, `.classified`, `.parsed`, `.completed` |
| `ce.ts` | Custom entity declarations |
| `data/entities.ts` | `ClearanceRequest`, `ClearanceDocument`, `ClearanceItem` (Konrad later appends `HsCodeIndexEntry`) |
| `data/validators.ts` | Zod schemas for all entities, classifier output, and LLM extraction |
| `lib/document-classifier.ts` | LLM document type classification + complete-set validation |
| `lib/document-parser.ts` | LLM-based structured extraction (B/L, Invoice, Packing List) |
| `lib/consistency-checker.ts` | Cross-document validation (weights, quantities, names) |
| `workers/parse-documents.ts` | Async worker: classify → parse → consistency check |
| `api/post/clearances.ts` | Create clearance request |
| `api/get/clearances.ts` | List clearance requests |
| `api/get/clearances/[id].ts` | Get single clearance with documents, items, report |
| `api/post/clearances/[id]/parse.ts` | Trigger async classify + parse |
| Workflow definition JSON | START → CLASSIFY_DOCS → PARSE → VERIFY → CLASSIFY_HS (user task) → END |

**Delivers first**: entities + zod schemas + API stubs so Konrad and Piotr can start. Uses the shared `src/lib/ai-provider.ts` helpers (`getClassificationModelId`, `getParsingModelId`) — no module-local provider setup needed.

### Konrad: ISZTAR4, HS Classification & Vector Index

ISZTAR4 API integration, the pgvector semantic index, and the hybrid HS code selection flow.

| File | Purpose |
|------|---------|
| `src/modules/customs_clearance/lib/isztar-client.ts` | ISZTAR4 REST API client (`IsztarClient` class, cache, iterator, tree-flatten helpers) ✅ shipped in OPE-67 |
| `lib/hs-code-search.ts` | Hybrid vector + LLM-tree-walk fallback + reranker + measures enrichment |
| `data/entities.ts` (contribution) | `HsCodeIndexEntry` — appended to Jacek's file. Coordinate on a shared stub to avoid merge conflicts. |
| Migration edit (pgvector + HNSW) | Hand-edit generated migration to add `CREATE EXTENSION IF NOT EXISTS vector` and HNSW index |
| `workers/reindex-hs-codes.ts` | Ingest worker: walks ISZTAR4 tree → embeds descriptions → upserts (idempotent) |
| `api/post/hs-code-index/reindex.ts` | Admin-triggered reindex route (ACL `customs_clearance.manage`) |
| `scripts/reindex-hs-codes.ts` | Local bootstrap script (bypasses the queue) |
| `api/get/clearances/[id]/isztar/[itemId].ts` | Query HS code suggestions for a specific clearance item |
| `api/post/clearances/[id]/items/[itemId]/hs-code.ts` | Save agent's HS code selection |

**Depends on**: `ClearanceItem` entity shape from Jacek; the module scaffold (OPE-58) for `data/entities.ts`, `workers/`, `migrations/` directories; the shared `src/lib/ai-provider.ts` (already shipped) for chat + embeddings.

**Key decisions**:
- **Hybrid HS search**: pgvector similarity first, LLM-tree-walk fallback on empty index or poor match (threshold 0.45 cosine). Degrades gracefully when the index hasn't been ingested yet.
- ISZTAR4 has no search endpoint — the vector index is a local flattening of the full tree (~15k leaf codes per language) with embedded descriptions.
- Agent always makes the final selection (regulatory requirement).
- `lib/hs-code-search.ts` is DI-free — deps passed via `opts` — so it can be unit-tested and so OPE-68 is not blocked by the index ticket.
- Both chat and embeddings go through `src/lib/ai-provider.ts` — no direct `@ai-sdk/google` or OpenRouter imports in the module.

### Piotr: Frontend / UI

All backend pages and user-facing components.

| File | Purpose |
|------|---------|
| `backend/page.tsx` | Clearance list (DataTable with status, title, items, value) |
| `backend/clearances/new.tsx` | Upload page with 3 file zones (B/L, Invoice, Packing List) |
| `backend/clearances/[id].tsx` | Detail page with 4 tabs (see below) |
| `i18n/en.json` | English translations |
| `i18n/pl.json` | Polish translations |

**Detail page tabs**:
1. **Documents** — uploaded PDFs with raw text preview
2. **Parsed Data** — structured extraction results in table form, editable
3. **Consistency Report** — comparison table with match/mismatch/warning badges
4. **HS Classification** — item list with "Search ISZTAR4" button, code picker, duty rates

**Depends on**: API route contracts from Jacek (can mock data until routes are live). HS classification tab wires to Konrad's ISZTAR4 routes.

### Coordination Points

1. **Hour 0**: Jacek shares entity shapes + zod schemas + API contracts (request/response types)
2. **Hour 0-1**: Konrad starts `isztar-client.ts` (no dependencies); Piotr starts page layouts with mock data
3. **Hour 1-3**: All three work in parallel on their workstreams
4. **Hour 3-4**: Integration — wire Konrad's libs into API routes, Piotr's pages hit real APIs, end-to-end test with sample PDFs

## Module File Checklist

| File | Owner | Status | Purpose |
|------|-------|--------|---------|
| `src/lib/ai-provider.ts` | Konrad | Shipped | Provider-agnostic AI layer (AI Gateway chat + OpenAI-compat embed) |
| `src/modules/customs_clearance/index.ts` | Jacek | Shipped | Module metadata |
| `src/modules/customs_clearance/acl.ts` | Jacek | Shipped | Feature-based permissions |
| `src/modules/customs_clearance/setup.ts` | Jacek | Shipped | Seed workflow definition (needs classify_documents step added) |
| `src/modules/customs_clearance/events.ts` | Jacek | Shipped | Typed event declarations (add `.classified` event) |
| `src/modules/customs_clearance/ce.ts` | Jacek | Shipped | Custom entity declarations |
| `src/modules/customs_clearance/data/entities.ts` | Jacek + Konrad | Partial | `ClearanceRequest`/`ClearanceDocument`/`ClearanceItem` done; `HsCodeIndexEntry` appended later |
| `src/modules/customs_clearance/data/validators.ts` | Jacek | Shipped | Zod schemas for entities, classifier output, and LLM extraction |
| `src/modules/customs_clearance/lib/document-classifier.ts` | Jacek | Planned | LLM document type classification (new) |
| `src/modules/customs_clearance/lib/document-parser.ts` | Jacek | Planned | LLM structured extraction |
| `src/modules/customs_clearance/lib/consistency-checker.ts` | Jacek | Planned | Cross-document validation |
| `src/modules/customs_clearance/lib/isztar-client.ts` | Konrad | Shipped | ISZTAR4 REST API client (OPE-67) |
| `src/modules/customs_clearance/lib/hs-code-search.ts` | Konrad | Planned | Hybrid vector + LLM-tree-walk fallback (OPE-68) |
| Migration edit (pgvector + HNSW) | Konrad | Planned | `CREATE EXTENSION vector` + HNSW index |
| `src/modules/customs_clearance/workers/parse-documents.ts` | Jacek | Planned | Async worker: classify → parse → consistency |
| `src/modules/customs_clearance/workers/reindex-hs-codes.ts` | Konrad | Planned | Ingest worker (OPE-90) |
| `src/modules/customs_clearance/api/` (CRUD + parse) | Jacek | Partial | GET `/clearances/:id` done; POST `/clearances/:id/parse` done |
| `src/modules/customs_clearance/api/` (ISZTAR4 + HS) | Konrad | Planned | HS code search and selection routes |
| `src/modules/customs_clearance/api/post/hs-code-index/reindex.ts` | Konrad | Planned | Admin-triggered reindex trigger |
| `scripts/reindex-hs-codes.ts` | Konrad | Planned | Local bootstrap script |
| `src/modules/customs_clearance/backend/` | Piotr | Planned | List, new, detail pages |
| `src/modules/customs_clearance/i18n/en.json`, `pl.json` | Piotr | Planned | Translations |

## Changelog

| Date | Change |
|------|--------|
| 2026-04-11 | Initial draft |
| 2026-04-11 | Added team split: Jacek (workflow/parsing/API), Konrad (ISZTAR4/HS), Piotr (UI) |
| 2026-04-11 | Pivoted AI layer to provider-agnostic: Vercel AI Gateway for all chat stages (classify, parse, tree-walk, rerank) via plain `'provider/model'` strings, `@ai-sdk/openai` with custom `baseURL` for embeddings. No vendor package hard-coded in the module. New shared file `src/lib/ai-provider.ts` replaces the previous OpenRouter-specific wrapper. |
| 2026-04-11 | Added Phase 2 document **classification** step — an LLM classifier decides B/L vs Invoice vs Packing List before the parser and validates the uploaded set is complete. Workflow gains a new `classify_documents` automated step between `start` and `parse_documents`. |
| 2026-04-11 | Replaced Phase 4 LLM-only HS code search with a **hybrid strategy**: pgvector semantic index first, LLM-tree-walk fallback when the index is empty or no good match (threshold 0.45 cosine). Added Phase 4b (`HsCodeIndexEntry`, migration with `CREATE EXTENSION vector` + HNSW, ingest worker, admin reindex route, bootstrap script). |
| 2026-04-11 | Added "AI Provider Architecture" section with per-stage provider table and swap scenarios. Updated Architecture diagram to reflect AI Gateway + embedder split and the new pgvector store. |
| 2026-04-11 | Migrated all Phase 2 and Phase 4 code samples from the removed AI SDK v6 `generateObject` API to `generateText + Output.object`. |
