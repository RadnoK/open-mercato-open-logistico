import { readFile } from 'node:fs/promises'
import OpenAI from 'openai'

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'
const EXTRACT_MODEL = 'openai/gpt-4.1-mini'

const EXTRACT_PROMPT = `Extract ALL text content from this PDF document. Preserve the structure and formatting. Output tables as markdown tables. Be thorough — do not skip any text, numbers, or identifiers.`

/**
 * Sends a PDF file directly to the LLM for text extraction.
 * No local PDF-to-image conversion needed.
 */
export async function extractTextFromPdf(filePath: string): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is required for PDF text extraction')

  const pdfBuffer = await readFile(filePath)
  const base64 = pdfBuffer.toString('base64')
  const dataUrl = `data:application/pdf;base64,${base64}`

  const client = new OpenAI({ baseURL: OPENROUTER_BASE_URL, apiKey })

  const response = await client.chat.completions.create({
    model: EXTRACT_MODEL,
    max_tokens: 16384,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: EXTRACT_PROMPT },
          {
            type: 'file',
            file: {
              filename: 'document.pdf',
              file_data: dataUrl,
            },
          } as never,
        ],
      },
    ],
  })

  const text = response.choices[0]?.message?.content?.trim()
  if (!text) throw new Error('LLM returned empty content for PDF extraction')
  return text
}
