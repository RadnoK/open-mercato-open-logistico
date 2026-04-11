/**
 * AI integration tests for the consistency checker.
 *
 * These tests call the real LLM via OpenRouter — they are NOT mocked.
 * Run with: yarn test:ai
 * Requires: OPENROUTER_API_KEY environment variable.
 *
 * Each test first parses the fixture documents via parseDocument, then feeds
 * the parsed data into checkConsistency for end-to-end pipeline validation.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import {
  billOfLadingSchema,
  commercialInvoiceSchema,
  packingListSchema,
  type BillOfLadingData,
  type CommercialInvoiceData,
  type PackingListData,
} from '../../data/validators'
import { DocumentType } from '../../data/entities'
import { parseDocument } from '../document-parser'
import { checkConsistency } from '../consistency-checker'
import {
  BILL_OF_LADING_SAMPLES,
  COMMERCIAL_INVOICE_SAMPLES,
  PACKING_LIST_SAMPLES,
  WAYBILL_SAMPLES,
} from './fixtures/sample-documents'

beforeAll(() => {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error(
      'OPENROUTER_API_KEY is not set. AI tests require a real API key.\n' +
        'Run: OPENROUTER_API_KEY=<your-key> yarn test:ai',
    )
  }
})

/**
 * Helper: parse all three document types from a fixture set.
 */
async function parseDocumentSet(
  blText: string,
  invText: string,
  plText: string,
): Promise<{
  bl: BillOfLadingData
  inv: CommercialInvoiceData
  pl: PackingListData
}> {
  const [blResult, invResult, plResult] = await Promise.all([
    parseDocument(blText, DocumentType.BILL_OF_LADING),
    parseDocument(invText, DocumentType.COMMERCIAL_INVOICE),
    parseDocument(plText, DocumentType.PACKING_LIST),
  ])

  expect(blResult.errors).toEqual([])
  expect(invResult.errors).toEqual([])
  expect(plResult.errors).toEqual([])

  return {
    bl: billOfLadingSchema.parse(blResult.data) as BillOfLadingData,
    inv: commercialInvoiceSchema.parse(invResult.data) as CommercialInvoiceData,
    pl: packingListSchema.parse(plResult.data) as PackingListData,
  }
}

describe('checkConsistency — real AI (end-to-end)', () => {
  it('Set 1 — FAW chassis: consistent documents produce mostly matches', async () => {
    const { bl, inv, pl } = await parseDocumentSet(
      BILL_OF_LADING_SAMPLES[0].text,
      COMMERCIAL_INVOICE_SAMPLES[0].text,
      PACKING_LIST_SAMPLES[0].text,
    )

    const results = await checkConsistency(bl, inv, pl)
    expect(results.length).toBeGreaterThan(0)

    // Header-level checks: weights and package counts should match across docs
    const grossWeightChecks = results.filter(
      (r) => r.field === 'Total Gross Weight (kg)',
    )
    for (const check of grossWeightChecks) {
      expect(check.status).toBe('match')
    }

    const packageCheck = results.find((r) => r.field === 'Total Packages')
    expect(packageCheck?.status).toBe('match')

    // Shipper/seller and consignee/buyer should fuzzy-match
    const shipperCheck = results.find((r) => r.field === 'Shipper / Seller Name')
    expect(shipperCheck?.status).toBe('match')

    const consigneeCheck = results.find((r) => r.field === 'Consignee / Buyer Name')
    expect(consigneeCheck?.status).toBe('match')

    // Per-item checks: all 6 VIN-identified items should be matched
    const itemChecks = results.filter((r) => r.field.startsWith('Item '))
    expect(itemChecks.length).toBeGreaterThanOrEqual(6)

    // No unmatched-item warnings expected for this consistent set
    const unmatchedWarnings = results.filter(
      (r) => r.status === 'warning' && r.message?.includes('No matching'),
    )
    expect(unmatchedWarnings).toHaveLength(0)
  }, 120_000)

  it('Set 2 — SITRAK trucks: consistent documents produce matches', async () => {
    const { bl, inv, pl } = await parseDocumentSet(
      BILL_OF_LADING_SAMPLES[1].text,
      COMMERCIAL_INVOICE_SAMPLES[1].text,
      PACKING_LIST_SAMPLES[1].text,
    )

    const results = await checkConsistency(bl, inv, pl)
    expect(results.length).toBeGreaterThan(0)

    // Gross weight B/L vs PL should match (both 17,800 kg)
    const grossWeightBLvsPL = results.find(
      (r) => r.field === 'Total Gross Weight (kg)' && r.source1 === 'Bill of Lading' && r.source2 === 'Packing List',
    )
    expect(grossWeightBLvsPL?.status).toBe('match')

    // Package count B/L vs Invoice should match (both 2)
    const packageCheck = results.find((r) => r.field === 'Total Packages')
    expect(packageCheck?.status).toBe('match')
  }, 120_000)

  it('Set 5 — Tyres: handles multi-container packing list grouping', async () => {
    const { bl, inv, pl } = await parseDocumentSet(
      BILL_OF_LADING_SAMPLES[2].text,
      COMMERCIAL_INVOICE_SAMPLES[4].text,
      PACKING_LIST_SAMPLES[3].text,
    )

    const results = await checkConsistency(bl, inv, pl)
    expect(results.length).toBeGreaterThan(0)

    // Gross weight should match across all docs (56,167 kg)
    const grossWeightBLvsPL = results.find(
      (r) => r.field === 'Total Gross Weight (kg)' && r.source1 === 'Bill of Lading' && r.source2 === 'Packing List',
    )
    expect(grossWeightBLvsPL?.status).toBe('match')

    // Invoice has 1 line, PL has 3 lines (one per container) — LLM should
    // group them into a single match (1 invoice line ↔ 3 packing lines)
    const itemQuantityChecks = results.filter(
      (r) => r.field.includes('Quantity') && r.source1 === 'Commercial Invoice' && r.source2 === 'Packing List',
    )
    // The summed quantity across 3 PL lines (8+8+8=24) should match invoice (24)
    for (const check of itemQuantityChecks) {
      expect(check.status).toBe('match')
    }
  }, 120_000)

  it('Set 6 — Mold spare part: consolidation shipment with weight mismatch', async () => {
    // Waybill covers the entire container (9829.3 kg) while invoice/PL
    // cover only one sub-shipment (mold spare part, 13.8 kg).
    // The consistency checker should flag the weight discrepancy.
    const { bl, inv, pl } = await parseDocumentSet(
      WAYBILL_SAMPLES[1].text,
      COMMERCIAL_INVOICE_SAMPLES[5].text,
      PACKING_LIST_SAMPLES[4].text,
    )

    const results = await checkConsistency(bl, inv, pl)
    expect(results.length).toBeGreaterThan(0)

    // Gross weight B/L vs PL should mismatch (9829 kg vs 13.8 kg)
    const grossWeightBLvsPL = results.find(
      (r) => r.field === 'Total Gross Weight (kg)' && r.source1 === 'Bill of Lading' && r.source2 === 'Packing List',
    )
    expect(grossWeightBLvsPL?.status).toBe('mismatch')
  }, 120_000)

  it('Set 7 — Coffee cups: consistent documents produce matches', async () => {
    const { bl, inv, pl } = await parseDocumentSet(
      BILL_OF_LADING_SAMPLES[3].text,
      COMMERCIAL_INVOICE_SAMPLES[6].text,
      PACKING_LIST_SAMPLES[6].text,
    )

    const results = await checkConsistency(bl, inv, pl)
    expect(results.length).toBeGreaterThan(0)

    // Gross weight should match across docs (1791 kg)
    const grossWeightBLvsPL = results.find(
      (r) => r.field === 'Total Gross Weight (kg)' && r.source1 === 'Bill of Lading' && r.source2 === 'Packing List',
    )
    expect(grossWeightBLvsPL?.status).toBe('match')

    // Package count should match (123)
    const packageCheck = results.find((r) => r.field === 'Total Packages')
    expect(packageCheck?.status).toBe('match')
  }, 120_000)

  it('Set 8 — Auto brake parts: forwarder-on-BL vs manufacturer-on-invoice', async () => {
    const { bl, inv, pl } = await parseDocumentSet(
      BILL_OF_LADING_SAMPLES[4].text,
      COMMERCIAL_INVOICE_SAMPLES[7].text,
      PACKING_LIST_SAMPLES[7].text,
    )

    const results = await checkConsistency(bl, inv, pl)
    expect(results.length).toBeGreaterThan(0)

    // Gross weight should match across docs (3605 kg)
    const grossWeightBLvsPL = results.find(
      (r) => r.field === 'Total Gross Weight (kg)' && r.source1 === 'Bill of Lading' && r.source2 === 'Packing List',
    )
    expect(grossWeightBLvsPL?.status).toBe('match')
  }, 120_000)

  it('Set 9 — Rubber parts: forwarder-on-BL vs manufacturer-on-invoice', async () => {
    const { bl, inv, pl } = await parseDocumentSet(
      BILL_OF_LADING_SAMPLES[5].text,
      COMMERCIAL_INVOICE_SAMPLES[8].text,
      PACKING_LIST_SAMPLES[8].text,
    )

    const results = await checkConsistency(bl, inv, pl)
    expect(results.length).toBeGreaterThan(0)

    // Gross weight should match across docs (271 kg)
    const grossWeightBLvsPL = results.find(
      (r) => r.field === 'Total Gross Weight (kg)' && r.source1 === 'Bill of Lading' && r.source2 === 'Packing List',
    )
    expect(grossWeightBLvsPL?.status).toBe('match')
  }, 120_000)

  it('result schema: every result has required fields', async () => {
    const { bl, inv, pl } = await parseDocumentSet(
      BILL_OF_LADING_SAMPLES[0].text,
      COMMERCIAL_INVOICE_SAMPLES[0].text,
      PACKING_LIST_SAMPLES[0].text,
    )

    const results = await checkConsistency(bl, inv, pl)

    for (const r of results) {
      expect(r.field).toBeTruthy()
      expect(r.source1).toBeTruthy()
      expect(r.source2).toBeTruthy()
      expect(r.value1).toBeDefined()
      expect(r.value2).toBeDefined()
      expect(['match', 'mismatch', 'warning']).toContain(r.status)
    }
  }, 120_000)
})
