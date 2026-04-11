import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const aiToolsFile = join(repoRoot, '.mercato/generated/ai-tools.generated.ts')

if (existsSync(aiToolsFile)) {
  const original = readFileSync(aiToolsFile, 'utf8')
  const patched = original.replace(
    /export const aiToolConfigEntries: AiToolConfigEntry\[\] = (\[[\s\S]*?\])\.filter/,
    'export const aiToolConfigEntries: AiToolConfigEntry[] = ($1 as AiToolConfigEntry[]).filter',
  )
  if (patched !== original) {
    writeFileSync(aiToolsFile, patched)
    console.log('[patch-generated] fixed ai-tools.generated.ts empty-array typing')
  }
}
