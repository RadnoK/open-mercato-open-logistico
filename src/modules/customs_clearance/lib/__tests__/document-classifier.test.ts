import { describe, it, expect, beforeEach, vi } from 'vitest'
import { documentClassificationSchema, type DocumentClassification } from '../../data/validators'
import { ClassificationError } from '../document-classifier'

// Mock ai-provider to avoid env var checks
vi.mock('../../../../lib/ai-provider', () => ({
  assertChatConfigured: vi.fn(),
  getClassificationModel: vi.fn(() => ({ client: {}, model: 'test/model' })),
}))

// Mock generateStructured — replaces the old `ai` SDK's generateObject.
const mockGenerateStructured = vi.fn()
vi.mock('../../../../lib/ai/structured-output', () => ({
  generateStructured: (...args: unknown[]) => mockGenerateStructured(...args),
}))

// Import after mocks are set up
import { classifyDocument, classifyAndValidateSet } from '../document-classifier'

const BL_CLASSIFICATION: DocumentClassification = { documentType: 'bill_of_lading', confidence: 'high', reasoning: 'Contains B/L number, shipper, consignee' }
const INV_CLASSIFICATION: DocumentClassification = { documentType: 'commercial_invoice', confidence: 'high', reasoning: 'Contains invoice number, items, totals' }
const PL_CLASSIFICATION: DocumentClassification = { documentType: 'packing_list', confidence: 'high', reasoning: 'Contains packing details, weights, dimensions' }
const UNKNOWN_CLASSIFICATION: DocumentClassification = { documentType: 'unknown', confidence: 'medium', reasoning: 'Does not match any known document type' }

beforeEach(() => {
  mockGenerateStructured.mockReset()
})

describe('classifyDocument', () => {
  it('returns a valid DocumentClassification for bill_of_lading', async () => {
    mockGenerateStructured.mockResolvedValue({ object: BL_CLASSIFICATION })
    const result = await classifyDocument('BL number: MAEU123...')
    expect(result).toEqual(BL_CLASSIFICATION)
    expect(documentClassificationSchema.parse(result)).toBeTruthy()
  })

  it('returns a valid DocumentClassification for commercial_invoice', async () => {
    mockGenerateStructured.mockResolvedValue({ object: INV_CLASSIFICATION })
    const result = await classifyDocument('Invoice No: INV-2026...')
    expect(result).toEqual(INV_CLASSIFICATION)
    expect(documentClassificationSchema.parse(result)).toBeTruthy()
  })

  it('returns a valid DocumentClassification for packing_list', async () => {
    mockGenerateStructured.mockResolvedValue({ object: PL_CLASSIFICATION })
    const result = await classifyDocument('Packing List...')
    expect(result).toEqual(PL_CLASSIFICATION)
    expect(documentClassificationSchema.parse(result)).toBeTruthy()
  })

  it('returns a valid DocumentClassification for unknown', async () => {
    mockGenerateStructured.mockResolvedValue({ object: UNKNOWN_CLASSIFICATION })
    const result = await classifyDocument('Random unrelated text')
    expect(result).toEqual(UNKNOWN_CLASSIFICATION)
    expect(documentClassificationSchema.parse(result)).toBeTruthy()
  })

  it('truncates rawText to 4000 characters', async () => {
    mockGenerateStructured.mockResolvedValue({ object: BL_CLASSIFICATION })
    const longText = 'x'.repeat(10000)
    await classifyDocument(longText)
    const prompt = mockGenerateStructured.mock.calls[0][0].prompt as string
    // "Classify this document:\n\n" prefix + 4000 chars
    expect(prompt.length).toBeLessThanOrEqual(4000 + 30)
  })
})

describe('classifyAndValidateSet', () => {
  it('returns ClassifiedSet when all 3 types are present', async () => {
    let callIndex = 0
    mockGenerateStructured.mockImplementation(() => {
      const classifications = [BL_CLASSIFICATION, INV_CLASSIFICATION, PL_CLASSIFICATION]
      return Promise.resolve({ object: classifications[callIndex++] })
    })

    const result = await classifyAndValidateSet([
      { attachmentId: 'att-1', rawText: 'BL text' },
      { attachmentId: 'att-2', rawText: 'Invoice text' },
      { attachmentId: 'att-3', rawText: 'Packing list text' },
    ])

    expect(result.billOfLading.attachmentId).toBe('att-1')
    expect(result.billOfLading.classification.documentType).toBe('bill_of_lading')
    expect(result.commercialInvoice.attachmentId).toBe('att-2')
    expect(result.commercialInvoice.classification.documentType).toBe('commercial_invoice')
    expect(result.packingList.attachmentId).toBe('att-3')
    expect(result.packingList.classification.documentType).toBe('packing_list')
  })

  it('throws ClassificationError with code empty_set when no attachments', async () => {
    await expect(classifyAndValidateSet([])).rejects.toThrow(ClassificationError)
    try {
      await classifyAndValidateSet([])
    } catch (err) {
      expect(err).toBeInstanceOf(ClassificationError)
      expect((err as ClassificationError).code).toBe('empty_set')
    }
  })

  it('throws ClassificationError with code missing_type when a type is missing', async () => {
    let callIndex = 0
    mockGenerateStructured.mockImplementation(() => {
      const classifications = [BL_CLASSIFICATION, INV_CLASSIFICATION]
      return Promise.resolve({ object: classifications[callIndex++] })
    })

    try {
      await classifyAndValidateSet([
        { attachmentId: 'att-1', rawText: 'BL text' },
        { attachmentId: 'att-2', rawText: 'Invoice text' },
      ])
      throw new Error('Expected ClassificationError')
    } catch (err) {
      expect(err).toBeInstanceOf(ClassificationError)
      expect((err as ClassificationError).code).toBe('missing_type')
      expect((err as ClassificationError).details.actual).toEqual({
        bill_of_lading: 1,
        commercial_invoice: 1,
      })
    }
  })

  it('throws ClassificationError with code duplicate_type when a type appears twice', async () => {
    let callIndex = 0
    mockGenerateStructured.mockImplementation(() => {
      const classifications = [INV_CLASSIFICATION, INV_CLASSIFICATION, PL_CLASSIFICATION]
      return Promise.resolve({ object: classifications[callIndex++] })
    })

    try {
      await classifyAndValidateSet([
        { attachmentId: 'att-1', rawText: 'Invoice 1' },
        { attachmentId: 'att-2', rawText: 'Invoice 2' },
        { attachmentId: 'att-3', rawText: 'PL text' },
      ])
      throw new Error('Expected ClassificationError')
    } catch (err) {
      expect(err).toBeInstanceOf(ClassificationError)
      expect((err as ClassificationError).code).toBe('duplicate_type')
    }
  })

  it('throws ClassificationError with code low_confidence when confidence is low', async () => {
    const LOW_CONF_BL: DocumentClassification = { documentType: 'bill_of_lading', confidence: 'low', reasoning: 'Uncertain match' }
    let callIndex = 0
    mockGenerateStructured.mockImplementation(() => {
      const classifications = [LOW_CONF_BL, INV_CLASSIFICATION, PL_CLASSIFICATION]
      return Promise.resolve({ object: classifications[callIndex++] })
    })

    try {
      await classifyAndValidateSet([
        { attachmentId: 'att-1', rawText: 'Maybe BL text' },
        { attachmentId: 'att-2', rawText: 'Invoice text' },
        { attachmentId: 'att-3', rawText: 'PL text' },
      ])
      throw new Error('Expected ClassificationError')
    } catch (err) {
      expect(err).toBeInstanceOf(ClassificationError)
      expect((err as ClassificationError).code).toBe('low_confidence')
      expect((err as ClassificationError).message).toContain('att-1')
    }
  })

  it('throws ClassificationError with code unknown_type when a document is unknown', async () => {
    let callIndex = 0
    mockGenerateStructured.mockImplementation(() => {
      const classifications = [BL_CLASSIFICATION, UNKNOWN_CLASSIFICATION, PL_CLASSIFICATION]
      return Promise.resolve({ object: classifications[callIndex++] })
    })

    try {
      await classifyAndValidateSet([
        { attachmentId: 'att-1', rawText: 'BL text' },
        { attachmentId: 'att-2', rawText: 'Waybill text' },
        { attachmentId: 'att-3', rawText: 'PL text' },
      ])
      throw new Error('Expected ClassificationError')
    } catch (err) {
      expect(err).toBeInstanceOf(ClassificationError)
      expect((err as ClassificationError).code).toBe('unknown_type')
      expect((err as ClassificationError).message).toContain('att-2')
    }
  })
})
