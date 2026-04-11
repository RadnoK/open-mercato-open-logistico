/**
 * OCR all sample PDFs in .ai/prd/samples/ using the shared OcrService.
 *
 * For each PDF, sends the file to a vision model and writes the extracted
 * text to a .txt file alongside the PDF.
 *
 * Usage:
 *   yarn tsx scripts/ocr-samples.ts
 *   yarn tsx scripts/ocr-samples.ts --force   # re-generate existing .txt files
 *
 * Required env:
 *   OPENROUTER_API_KEY   Your OpenRouter API key
 *
 * Optional env:
 *   OPENROUTER_OCR_MODEL            Primary model (default: openai/gpt-4o)
 *   OPENROUTER_OCR_FALLBACK_MODEL   Fallback model (default: google/gemini-2.5-flash)
 */

import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { glob } from 'glob'
import { OcrService } from '../src/lib/ocr'

async function main() {
  const force = process.argv.includes('--force')

  const primary = process.env.OPENROUTER_OCR_MODEL ?? 'openai/gpt-4o'
  const fallback = process.env.OPENROUTER_OCR_FALLBACK_MODEL ?? 'google/gemini-2.5-flash'
  const models = primary === fallback ? [primary] : [primary, fallback]

  const ocr = new OcrService(models)

  const samplesDir = path.resolve(import.meta.dirname, '..', '.ai', 'prd', 'samples')
  const pdfs = await glob('**/*.pdf', { cwd: samplesDir })
  pdfs.sort()

  console.log(`Found ${pdfs.length} PDFs in ${samplesDir}`)
  console.log(`Models: ${models.join(' → ')}`)
  console.log(`Force: ${force}\n`)

  let processed = 0
  let skipped = 0

  for (const pdf of pdfs) {
    const pdfPath = path.join(samplesDir, pdf)
    const txtPath = pdfPath.replace(/\.pdf$/, '.txt')

    if (!force && fs.existsSync(txtPath)) {
      console.log(`  skip ${pdf} (already has .txt)`)
      skipped++
      continue
    }

    console.log(`  processing ${pdf}...`)

    const text = await ocr.extractText(pdfPath)
    if (text) {
      fs.writeFileSync(txtPath, text + '\n')
      console.log(`    ✓ wrote ${path.basename(txtPath)} (${text.length} chars)`)
      processed++
    } else {
      console.error(`    ✗ all models failed`)
    }
  }

  console.log(`\nDone. Processed: ${processed}, Skipped: ${skipped}`)
}

main()
