import { describe, it, expect, beforeEach, vi } from 'vitest'
import { DocumentType } from '../../data/entities'

vi.mock('../../../../lib/ai-provider', () => ({
  getParsingModel: vi.fn(() => 'test/model'),
}))

const mockGenerateObject = vi.fn()
vi.mock('ai', () => ({
  generateObject: (...args: unknown[]) => mockGenerateObject(...args),
}))

import { parseDocument, MAX_PARSE_TEXT_LENGTH } from '../document-parser'

beforeEach(() => {
  mockGenerateObject.mockReset()
})

describe('parseDocument', () => {
  it('returns parsed data on success', async () => {
    const fakeData = { blNumber: 'BL-123' }
    mockGenerateObject.mockResolvedValue({ object: fakeData })

    const result = await parseDocument('some text', DocumentType.BILL_OF_LADING)

    expect(result).toEqual({ data: fakeData, errors: [] })
  })

  it('returns errors on failure', async () => {
    mockGenerateObject.mockRejectedValue(new Error('model failed'))

    const result = await parseDocument('some text', DocumentType.BILL_OF_LADING)

    expect(result).toEqual({ data: null, errors: ['model failed'] })
  })

  it('truncates rawText to MAX_PARSE_TEXT_LENGTH', async () => {
    mockGenerateObject.mockResolvedValue({ object: {} })
    const longText = 'x'.repeat(MAX_PARSE_TEXT_LENGTH + 10_000)

    await parseDocument(longText, DocumentType.COMMERCIAL_INVOICE)

    const prompt = mockGenerateObject.mock.calls[0][0].prompt as string
    // Prompt prefix + truncated text
    expect(prompt.length).toBeLessThanOrEqual(MAX_PARSE_TEXT_LENGTH + 100)
  })

  it('does not truncate text shorter than the limit', async () => {
    mockGenerateObject.mockResolvedValue({ object: {} })
    const shortText = 'y'.repeat(1000)

    await parseDocument(shortText, DocumentType.PACKING_LIST)

    const prompt = mockGenerateObject.mock.calls[0][0].prompt as string
    expect(prompt).toContain(shortText)
  })
})
