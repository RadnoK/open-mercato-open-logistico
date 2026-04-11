/**
 * AI integration tests for the document parser.
 *
 * These tests call the real LLM via OpenRouter — they are NOT mocked.
 * Run with: yarn test:ai
 * Requires: OPENROUTER_API_KEY environment variable.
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
import {
  BILL_OF_LADING_SAMPLES,
  COMMERCIAL_INVOICE_SAMPLES,
  PACKING_LIST_SAMPLES,
} from './fixtures/sample-documents'

beforeAll(() => {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error(
      'OPENROUTER_API_KEY is not set. AI tests require a real API key.\n' +
        'Run: OPENROUTER_API_KEY=<your-key> yarn test:ai',
    )
  }
})

// ── Bill of Lading Parsing ───────────────────────────────────────────────

describe.concurrent('parseDocument — Bill of Lading', () => {
  it('parses Set 1 — FAW chassis (6 units)', async () => {
    const { data, errors } = await parseDocument(
      BILL_OF_LADING_SAMPLES[0].text,
      DocumentType.BILL_OF_LADING,
    )
    expect(errors).toEqual([])
    const bl = billOfLadingSchema.parse(data) as BillOfLadingData

    expect(bl.blNumber).toContain('SZSY26010596')
    expect(bl.portOfLoading.toLowerCase()).toContain('qingdao')
    expect(bl.portOfDischarge.toLowerCase()).toContain('gdansk')
    expect(bl.grossWeightKg).toBe(33600)
    expect(bl.totalPackages).toBe(6)
    expect(bl.containers).toHaveLength(3)

    // Should extract all 6 VINs across items
    const allVins = (bl.items ?? []).flatMap(
      (item) => (item.identifiers ?? []).filter((id) => id.type === 'vin').map((id) => id.value),
    )
    expect(allVins).toContain('LFNAHUMG6TAB98329')
    expect(allVins).toContain('LFNAHUMGXTAB98334')
  })

  it('parses Set 2 — SITRAK trucks (2 units)', async () => {
    const { data, errors } = await parseDocument(
      BILL_OF_LADING_SAMPLES[1].text,
      DocumentType.BILL_OF_LADING,
    )
    expect(errors).toEqual([])
    const bl = billOfLadingSchema.parse(data) as BillOfLadingData

    expect(bl.blNumber).toContain('263535317')
    expect(bl.grossWeightKg).toBe(17800)
    expect(bl.totalPackages).toBe(2)
  })

  it('parses Set 5 — Tyres (24 sets)', async () => {
    const { data, errors } = await parseDocument(
      BILL_OF_LADING_SAMPLES[2].text,
      DocumentType.BILL_OF_LADING,
    )
    expect(errors).toEqual([])
    const bl = billOfLadingSchema.parse(data) as BillOfLadingData

    expect(bl.blNumber).toContain('265168912')
    expect(bl.grossWeightKg).toBe(56167)
    expect(bl.totalPackages).toBe(24)
    expect(bl.containers).toHaveLength(3)
  })

  it('parses Set 7 — Coffee cups (123 cartons)', async () => {
    const { data, errors } = await parseDocument(
      BILL_OF_LADING_SAMPLES[3].text,
      DocumentType.BILL_OF_LADING,
    )
    expect(errors).toEqual([])
    const bl = billOfLadingSchema.parse(data) as BillOfLadingData

    expect(bl.blNumber).toContain('26NG20033441')
    expect(bl.portOfLoading.toLowerCase()).toContain('ningbo')
    expect(bl.portOfDischarge.toLowerCase()).toContain('gdansk')
    expect(bl.grossWeightKg).toBe(1791)
    expect(bl.totalPackages).toBe(123)
  })

  it('parses Set 8 — Auto brake parts (7 pallets)', async () => {
    const { data, errors } = await parseDocument(
      BILL_OF_LADING_SAMPLES[4].text,
      DocumentType.BILL_OF_LADING,
    )
    expect(errors).toEqual([])
    const bl = billOfLadingSchema.parse(data) as BillOfLadingData

    expect(bl.blNumber).toContain('BLR/GDY/09123')
    expect(bl.portOfLoading.toLowerCase()).toContain('nhava sheva')
    expect(bl.portOfDischarge.toLowerCase()).toContain('gdynia')
    expect(bl.grossWeightKg).toBe(3605)
    expect(bl.totalPackages).toBe(7)
  })

  it('parses Set 9 — Rubber parts (1 pallet)', async () => {
    const { data, errors } = await parseDocument(
      BILL_OF_LADING_SAMPLES[5].text,
      DocumentType.BILL_OF_LADING,
    )
    expect(errors).toEqual([])
    const bl = billOfLadingSchema.parse(data) as BillOfLadingData

    expect(bl.blNumber).toContain('TKL/GDY/08321')
    expect(bl.portOfLoading.toLowerCase()).toContain('mundra')
    expect(bl.portOfDischarge.toLowerCase()).toContain('gdynia')
    expect(bl.grossWeightKg).toBe(271)
    expect(bl.totalPackages).toBe(1)
  })
})

// ── Commercial Invoice Parsing ───────────────────────────────────────────

describe.concurrent('parseDocument — Commercial Invoice', () => {
  it('parses Set 1 — FAW chassis (6 units, USD)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[0].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('25FAWT1701E02')
    expect(inv.currency).toMatch(/USD/i)
    expect(inv.totalQuantity).toBe(6)
    expect(inv.totalAmount).toBe(184200)
    expect(inv.items).toHaveLength(6)

    // Each item should have VIN and engine_number identifiers
    for (const item of inv.items) {
      expect(item.quantity).toBe(1)
      expect(item.unitPrice).toBe(30700)
      const types = (item.identifiers ?? []).map((id) => id.type)
      expect(types).toContain('vin')
      expect(types).toContain('engine_number')
    }
  })

  it('parses Set 2 — SITRAK trucks (2 units, USD)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[1].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('YE253201XS-6')
    expect(inv.totalQuantity).toBe(2)
    expect(inv.totalAmount).toBe(95600)
    expect(inv.items).toHaveLength(2)
  })

  it('parses Set 3 — Excavator (1 unit, CNY)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[2].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('UKOWRU23002-Z-18')
    expect(inv.currency).toMatch(/CNY/i)
    expect(inv.totalQuantity).toBe(1)
    expect(inv.totalAmount).toBe(715000)
    expect(inv.items).toHaveLength(1)

    const vins = (inv.items[0].identifiers ?? []).filter((id) => id.type === 'vin')
    expect(vins[0]?.value).toBe('FTC003RNHSH556178')
  })

  it('parses Set 5 — Tyres (24 pcs, USD)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[4].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('5GA00164')
    expect(inv.totalQuantity).toBe(24)
    expect(inv.totalAmount).toBe(406992)

    // Should extract serial numbers as identifiers
    const serials = inv.items.flatMap(
      (item) => (item.identifiers ?? []).filter((id) => id.type === 'serial_number'),
    )
    expect(serials.length).toBeGreaterThanOrEqual(1)
  })

  it('parses Set 6 — Mold spare part (1 set, EUR)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[5].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('DF260201A')
    expect(inv.currency).toMatch(/EUR/i)
    expect(inv.totalQuantity).toBe(1)
    expect(inv.totalAmount).toBe(3347)
  })

  it('parses Set 7 — Thermal mugs & thermos (6000 pcs, USD)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[6].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('HX26-22VT')
    expect(inv.currency).toMatch(/USD/i)
    expect(inv.totalAmount).toBe(10950)
    expect(inv.items).toHaveLength(2)
  })

  it('parses Set 8 — Auto brake parts (8064 nos, EUR)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[7].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('EX1246000353')
    expect(inv.currency).toMatch(/EUR/i)
    expect(inv.totalAmount).toBeCloseTo(36178.33, 0)
  })

  it('parses Set 9 — Rubber parts (120000 pcs, EUR)', async () => {
    const { data, errors } = await parseDocument(
      COMMERCIAL_INVOICE_SAMPLES[8].text,
      DocumentType.COMMERCIAL_INVOICE,
    )
    expect(errors).toEqual([])
    const inv = commercialInvoiceSchema.parse(data) as CommercialInvoiceData

    expect(inv.invoiceNumber).toContain('26200811')
    expect(inv.currency).toMatch(/EUR/i)
    expect(inv.totalAmount).toBe(7800)
  })
})

// ── Packing List Parsing ─────────────────────────────────────────────────

describe.concurrent('parseDocument — Packing List', () => {
  it('parses Set 1 — FAW chassis (6 units)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[0].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalQuantity).toBe(6)
    expect(pl.totalGrossWeightKg).toBe(33600)
    expect(pl.items).toHaveLength(6)

    // Each item should weigh 5600 kg
    for (const item of pl.items) {
      expect(item.grossWeightKg).toBe(5600)
      expect(item.quantity).toBe(1)
    }
  })

  it('parses Set 2 — SITRAK trucks (2 units)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[1].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalQuantity).toBe(2)
    expect(pl.totalGrossWeightKg).toBe(17800)
    expect(pl.items).toHaveLength(2)
  })

  it('parses Set 5 — Tyres (24 sets, 3 containers)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[3].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalQuantity).toBe(24)
    expect(pl.totalGrossWeightKg).toBe(56167)
    expect(pl.totalMeasurementCbm).toBeCloseTo(191.16, 1)
    // 3 container lines
    expect(pl.items).toHaveLength(3)
  })

  it('parses Set 6 — Mold spare part (1 set)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[4].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalGrossWeightKg).toBeCloseTo(13.8, 0)
    expect(pl.totalMeasurementCbm).toBeCloseTo(0.021, 2)
  })

  it('parses Set 6 — Pumps & sprayers (845 cartons, 5 items)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[5].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalGrossWeightKg).toBeCloseTo(9815.5, 0)
    expect(pl.totalMeasurementCbm).toBeCloseTo(62.41, 0)
  })

  it('parses Set 7 — Thermal mugs & thermos (123 cartons, 2 items)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[6].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalGrossWeightKg).toBe(1791)
    expect(pl.totalMeasurementCbm).toBeCloseTo(9.69, 1)
    expect(pl.items).toHaveLength(2)
  })

  it('parses Set 8 — Auto brake parts (7 pallets)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[7].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalGrossWeightKg).toBe(3605)
  })

  it('parses Set 9 — Rubber parts (1 pallet, 24 boxes)', async () => {
    const { data, errors } = await parseDocument(
      PACKING_LIST_SAMPLES[8].text,
      DocumentType.PACKING_LIST,
    )
    expect(errors).toEqual([])
    const pl = packingListSchema.parse(data) as PackingListData

    expect(pl.totalGrossWeightKg).toBe(271)
  })
})
