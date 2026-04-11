/**
 * AI integration tests for the document classifier.
 *
 * These tests call the real LLM via OpenRouter — they are NOT mocked.
 * Run with: yarn test:ai
 * Requires: OPENROUTER_API_KEY environment variable.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { documentClassificationSchema } from '../../data/validators'
import { classifyDocument, classifyAndValidateSet } from '../document-classifier'
import {
  BILL_OF_LADING_SAMPLES,
  COMMERCIAL_INVOICE_SAMPLES,
  PACKING_LIST_SAMPLES,
  WAYBILL_SAMPLES,
  AIS_DECLARATION_SAMPLE,
  SAMPLE_RANDOM_TEXT,
} from './fixtures/sample-documents'

beforeAll(() => {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error(
      'OPENROUTER_API_KEY is not set. AI tests require a real API key.\n' +
        'Run: OPENROUTER_API_KEY=<your-key> yarn test:ai',
    )
  }
})

describe.concurrent('classifyDocument — real AI', () => {
  it.each(BILL_OF_LADING_SAMPLES.map((s) => [s.label, s.text]))(
    'classifies B/L: %s',
    async (_label, text) => {
      const result = await classifyDocument(text)
      documentClassificationSchema.parse(result)
      expect(result.documentType).toBe('bill_of_lading')
      expect(result.confidence).not.toBe('low')
    },
  )

  it.each(COMMERCIAL_INVOICE_SAMPLES.map((s) => [s.label, s.text]))(
    'classifies invoice: %s',
    async (_label, text) => {
      const result = await classifyDocument(text)
      documentClassificationSchema.parse(result)
      expect(result.documentType).toBe('commercial_invoice')
      expect(result.confidence).not.toBe('low')
    },
  )

  it.each(PACKING_LIST_SAMPLES.map((s) => [s.label, s.text]))(
    'classifies packing list: %s',
    async (_label, text) => {
      const result = await classifyDocument(text)
      documentClassificationSchema.parse(result)
      expect(result.documentType).toBe('packing_list')
      expect(result.confidence).not.toBe('low')
    },
  )

  it.each(WAYBILL_SAMPLES.map((s) => [s.label, s.text]))(
    'classifies waybill: %s',
    async (_label, text) => {
      const result = await classifyDocument(text)
      documentClassificationSchema.parse(result)
      expect(['bill_of_lading', 'unknown']).toContain(result.documentType)
    },
  )

  it('classifies random text as unknown', async () => {
    const result = await classifyDocument(SAMPLE_RANDOM_TEXT)
    documentClassificationSchema.parse(result)
    expect(result.documentType).toBe('unknown')
  })

  it('classifies AIS declaration as unknown', async () => {
    const result = await classifyDocument(AIS_DECLARATION_SAMPLE.text)
    documentClassificationSchema.parse(result)
    expect(result.documentType).toBe('unknown')
  })
})

describe('classifyAndValidateSet — real AI', () => {
  it('correctly classifies and validates a complete document set (Set 1)', async () => {
    const result = await classifyAndValidateSet([
      { attachmentId: 'bl-1', rawText: BILL_OF_LADING_SAMPLES[0].text },
      { attachmentId: 'inv-1', rawText: COMMERCIAL_INVOICE_SAMPLES[0].text },
      { attachmentId: 'pl-1', rawText: PACKING_LIST_SAMPLES[0].text },
    ])

    expect(result.billOfLading.classification.documentType).toBe('bill_of_lading')
    expect(result.commercialInvoice.classification.documentType).toBe('commercial_invoice')
    expect(result.packingList.classification.documentType).toBe('packing_list')

    expect(result.billOfLading.attachmentId).toBe('bl-1')
    expect(result.commercialInvoice.attachmentId).toBe('inv-1')
    expect(result.packingList.attachmentId).toBe('pl-1')
  })
})
