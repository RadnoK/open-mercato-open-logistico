/**
 * Reusable OCR service that extracts text from documents using a vision LLM
 * via OpenRouter. Supports any file format the model can handle (PDF, images,
 * DOCX, etc.). Includes model fallback — if the primary model refuses
 * (doesn't receive the file), the next model in the list is tried.
 *
 * Usage:
 *
 *   import { OcrService } from '@/lib/ocr'
 *   import { getOcrModels } from '@/lib/ai-provider'
 *
 *   const ocr = new OcrService(getOcrModels())
 *   const text = await ocr.extractText('/path/to/file.pdf')
 *   const text = await ocr.extractText('/path/to/scan.jpg', 'image/jpeg')
 */

import { createOpenAI } from '@ai-sdk/openai'
import { generateText } from 'ai'
import fs from 'fs'
import path from 'path'

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'

const OCR_PROMPT =
  'Extract all text content from this document. Preserve the structure and formatting where possible. Output the text in markdown format. If there are tables, preserve them as markdown tables. If there is no text visible, respond with an empty string. Do not wrap the output in code fences. Do not add any preamble or commentary — output only the extracted text.'

/** Infer MIME type from file extension when not provided. */
function inferMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.webp': 'image/webp',
    '.tiff': 'image/tiff',
    '.tif': 'image/tiff',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xls': 'application/vnd.ms-excel',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.csv': 'text/csv',
  }
  return map[ext] ?? 'application/octet-stream'
}

/** Returns true if the response looks like the model didn't receive the file. */
function isRefusal(text: string): boolean {
  const lower = text.toLowerCase()
  return (
    text.trim().length < 50 ||
    lower.includes('cannot assist') ||
    lower.includes("can't assist") ||
    lower.includes('please provide') ||
    lower.includes('please upload') ||
    lower.includes('i would need') ||
    lower.includes("i don't see") ||
    lower.includes('no document')
  )
}

export class OcrService {
  private readonly provider: ReturnType<typeof createOpenAI>

  constructor(private readonly models: string[], apiKey?: string) {
    if (models.length === 0) throw new Error('OcrService requires at least one model')
    const key = apiKey ?? process.env.OPENROUTER_API_KEY
    if (!key) throw new Error('OcrService requires OPENROUTER_API_KEY')
    this.provider = createOpenAI({ baseURL: OPENROUTER_BASE_URL, apiKey: key })
  }

  /**
   * Extract text from a file. Returns null if all models fail.
   * MIME type is inferred from the file extension if not provided.
   */
  async extractText(filePath: string, mimeType?: string): Promise<string | null> {
    const data = fs.readFileSync(filePath)
    const mediaType = mimeType ?? inferMimeType(filePath)

    for (const modelId of this.models) {
      try {
        const result = await generateText({
          model: this.provider(modelId),
          messages: [
            {
              role: 'user',
              content: [
                { type: 'file', data, mediaType },
                { type: 'text', text: OCR_PROMPT },
              ],
            },
          ],
        })

        const text = result.text.trim()
        if (!isRefusal(text)) return text
        console.warn(`[ocr] Model ${modelId} refused, trying next...`)
      } catch (err: any) {
        console.error(`[ocr] Model ${modelId} failed: ${err.message}`)
      }
    }

    return null
  }
}
