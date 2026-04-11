/**
 * Postinstall: fix @open-mercato package migrations.
 *
 * The core package ships some auto-generated "squash" migrations as .ts files
 * in dist/ that can't run on Node 24 (TypeScript stripping not supported in
 * node_modules). They also contain cross-module DDL that fails on fresh DBs.
 *
 * This script:
 * 1. Converts any .ts migrations in dist/ to .js (strip type annotations)
 * 2. Deletes the broken 2026-04-11 mega-migrations that reference tables
 *    from other modules
 */
import { readdirSync, readFileSync, writeFileSync, unlinkSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const PACKAGES_DIR = 'node_modules/@open-mercato'
const MEGA_MIGRATION_PREFIX = 'Migration20260411'

function walk(dir, cb) {
  let entries
  try { entries = readdirSync(dir) } catch { return }
  for (const entry of entries) {
    const full = join(dir, entry)
    let stat
    try { stat = statSync(full) } catch { continue }
    if (stat.isDirectory()) walk(full, cb)
    else cb(full)
  }
}

let converted = 0
let deleted = 0

walk(PACKAGES_DIR, (filePath) => {
  if (!filePath.includes('/migrations/')) return

  const base = filePath.split('/').pop()

  // Delete broken mega-migrations from dist/
  if (filePath.includes('/dist/') && base.startsWith(MEGA_MIGRATION_PREFIX)) {
    try { unlinkSync(filePath) } catch {}
    deleted++
    return
  }

  // Convert .ts to .js (skip .d.ts)
  if (extname(filePath) === '.ts' && !filePath.endsWith('.d.ts')) {
    const content = readFileSync(filePath, 'utf-8')
    const js = content
      .replace(/: Promise<void>/g, '')
      .replace(/override /g, '')
    const jsPath = filePath.replace(/\.ts$/, '.js')
    writeFileSync(jsPath, js)
    unlinkSync(filePath)
    converted++
  }
})

if (converted || deleted) {
  console.log(`[postinstall] Fixed @open-mercato migrations: ${converted} converted to JS, ${deleted} broken mega-migrations deleted`)
}
