import { getMatchingModel } from '../../../lib/ai-provider'
import { generateStructured } from '../../../lib/ai/structured-output'
import type {
  BillOfLadingData,
  CommercialInvoiceData,
  PackingListData,
  ConsistencyCheckResult,
  ItemMatchingResult,
  ItemMatchGroup,
} from '../data/validators'
import { itemMatchingResultSchema } from '../data/validators'

// ── Numeric & String Comparison (unchanged) ────────────────────────────

function compareNumeric(
  field: string,
  source1: string,
  value1: number | undefined | null,
  source2: string,
  value2: number | undefined | null,
  tolerance = 0,
): ConsistencyCheckResult | null {
  if (value1 == null && value2 == null) return null

  if (value1 == null || value2 == null) {
    return {
      field,
      source1,
      source2,
      value1: value1 ?? '(missing)',
      value2: value2 ?? '(missing)',
      status: 'warning',
      message: `Value missing from ${value1 == null ? source1 : source2}`,
    }
  }

  const diff = Math.abs(value1 - value2)
  const status = diff <= tolerance ? 'match' : 'mismatch'

  return {
    field,
    source1,
    source2,
    value1,
    value2,
    status,
    tolerance: `${tolerance}`,
    message: status === 'match'
      ? `Values match${tolerance > 0 ? ` (within tolerance of ${tolerance})` : ''}`
      : `Mismatch: ${value1} vs ${value2} (difference: ${diff.toFixed(2)})`,
  }
}

/**
 * Dice coefficient for fuzzy string comparison (0–1, higher = more similar).
 */
function diceCoefficient(a: string, b: string): number {
  const normalize = (s: string) => s.toLowerCase().trim()
  const na = normalize(a)
  const nb = normalize(b)
  if (na === nb) return 1
  if (na.length < 2 || nb.length < 2) return 0

  const bigrams = (s: string) => {
    const set = new Map<string, number>()
    for (let i = 0; i < s.length - 1; i++) {
      const bigram = s.slice(i, i + 2)
      set.set(bigram, (set.get(bigram) ?? 0) + 1)
    }
    return set
  }

  const bigramsA = bigrams(na)
  const bigramsB = bigrams(nb)
  let intersections = 0
  for (const [bigram, countA] of bigramsA) {
    const countB = bigramsB.get(bigram) ?? 0
    intersections += Math.min(countA, countB)
  }

  let totalA = 0
  let totalB = 0
  for (const c of bigramsA.values()) totalA += c
  for (const c of bigramsB.values()) totalB += c

  return (2 * intersections) / (totalA + totalB)
}

function compareFuzzyString(
  field: string,
  source1: string,
  value1: string | undefined | null,
  source2: string,
  value2: string | undefined | null,
  threshold = 0.7,
): ConsistencyCheckResult | null {
  if (!value1 || !value2) return null

  const similarity = diceCoefficient(value1, value2)
  const status = similarity >= threshold ? 'match' : similarity >= 0.5 ? 'warning' : 'mismatch'

  return {
    field,
    source1,
    source2,
    value1,
    value2,
    status,
    tolerance: `similarity >= ${threshold}`,
    message: `String similarity: ${(similarity * 100).toFixed(0)}%`,
  }
}

// ── Identifier formatting helpers ─────────────────────────────────────

type Identifier = { type: string; value: string }

function formatIdentifiers(identifiers?: Identifier[] | null): string {
  if (!identifiers?.length) return ''
  return identifiers.map((id) => `${id.type}: ${id.value}`).join(' | ')
}

// ── LLM Item Matching ──────────────────────────────────────────────────

type InvoiceItem = CommercialInvoiceData['items'][number]
type PackingItem = PackingListData['items'][number]
type BLItem = NonNullable<BillOfLadingData['items']>[number]

const MATCHING_SYSTEM_PROMPT = `You are matching line items across customs shipping documents: a Commercial Invoice, a Packing List, and optionally a Bill of Lading. The same goods appear on all documents but may be described differently, in a different order, or at a different granularity (e.g., one invoice line for 24 items may correspond to three packing list lines of 8 items each, split by container).

Match items using all available signals: identifiers (VIN, engine number, serial number, etc.), container number, description, quantity, and weight. Exact identifiers are the strongest signals. Group items that refer to the same physical goods. Return zero-based indices for each document's item array.

If the Bill of Lading has no items, its index arrays should be empty in every match group.`

function formatInvoiceItem(item: InvoiceItem, i: number): string {
  const parts = [`[${i}] "${item.description}"`]
  const ids = formatIdentifiers(item.identifiers)
  if (ids) parts.push(ids)
  if (item.containerNumber) parts.push(`Container: ${item.containerNumber}`)
  parts.push(`Qty: ${item.quantity}`)
  if (item.grossWeightKg != null) parts.push(`GW: ${item.grossWeightKg} kg`)
  return parts.join(' | ')
}

function formatPackingItem(item: PackingItem, i: number): string {
  const parts = [`[${i}] "${item.description}"`]
  const ids = formatIdentifiers(item.identifiers)
  if (ids) parts.push(ids)
  if (item.containerNumber) parts.push(`Container: ${item.containerNumber}`)
  parts.push(`Qty: ${item.quantity}`)
  parts.push(`GW: ${item.grossWeightKg} kg`)
  return parts.join(' | ')
}

function formatBLItem(item: BLItem, i: number): string {
  const parts = [`[${i}] "${item.description}"`]
  const ids = formatIdentifiers(item.identifiers)
  if (ids) parts.push(ids)
  if (item.quantity != null) parts.push(`Qty: ${item.quantity}`)
  return parts.join(' | ')
}

async function matchItemsWithLLM(
  invoiceItems: InvoiceItem[],
  packingItems: PackingItem[],
  blItems?: BLItem[],
): Promise<ItemMatchingResult> {
  const sections: string[] = [
    'COMMERCIAL INVOICE ITEMS:',
    ...invoiceItems.map(formatInvoiceItem),
    '',
    'PACKING LIST ITEMS:',
    ...packingItems.map(formatPackingItem),
  ]

  if (blItems?.length) {
    sections.push('', 'BILL OF LADING ITEMS:', ...blItems.map(formatBLItem))
  }

  const result = await generateStructured({
    model: getMatchingModel(),
    schema: itemMatchingResultSchema,
    schemaName: 'item_matching',
    system: MATCHING_SYSTEM_PROMPT,
    prompt: sections.join('\n'),
  })

  return validateMatchingResult(result.object, invoiceItems.length, packingItems.length, blItems?.length ?? 0)
}

function validateMatchingResult(
  result: ItemMatchingResult,
  invoiceCount: number,
  packingCount: number,
  blCount: number,
): ItemMatchingResult {
  const usedInvoice = new Set<number>()
  const usedPacking = new Set<number>()
  const usedBL = new Set<number>()

  const validGroups: ItemMatchGroup[] = []

  for (const group of result.matchGroups) {
    const invIndices = group.invoiceItemIndices.filter((i) => i < invoiceCount && !usedInvoice.has(i))
    const plIndices = group.packingListItemIndices.filter((i) => i < packingCount && !usedPacking.has(i))
    const blIndices = group.billOfLadingItemIndices.filter((i) => i < blCount && !usedBL.has(i))

    // Skip groups that lost all items from at least 2 document types after validation
    const nonEmpty = [invIndices, plIndices, blIndices].filter((a) => a.length > 0).length
    if (nonEmpty < 2) continue

    for (const i of invIndices) usedInvoice.add(i)
    for (const i of plIndices) usedPacking.add(i)
    for (const i of blIndices) usedBL.add(i)

    validGroups.push({
      ...group,
      invoiceItemIndices: invIndices,
      packingListItemIndices: plIndices,
      billOfLadingItemIndices: blIndices,
    })
  }

  return {
    matchGroups: validGroups,
    unmatchedInvoiceIndices: Array.from({ length: invoiceCount }, (_, i) => i).filter((i) => !usedInvoice.has(i)),
    unmatchedPackingListIndices: Array.from({ length: packingCount }, (_, i) => i).filter((i) => !usedPacking.has(i)),
    unmatchedBillOfLadingIndices: Array.from({ length: blCount }, (_, i) => i).filter((i) => !usedBL.has(i)),
  }
}

/**
 * Fallback: wraps deterministic identifier/container/position logic into
 * ItemMatchingResult format so downstream code works identically.
 */
function findSharedIdentifier(
  a: Identifier[] | undefined | null,
  b: Identifier[] | undefined | null,
): Identifier | null {
  if (!a?.length || !b?.length) return null
  for (const id of a) {
    if (b.some((t) => t.type === id.type && t.value === id.value)) return id
  }
  return null
}

function scoreMatch(inv: InvoiceItem, pl: PackingItem): number {
  // Exact identifier match is the strongest signal
  if (findSharedIdentifier(inv.identifiers, pl.identifiers) != null) return 1.0

  let score = 0

  // Container number match (0.3)
  if (inv.containerNumber && pl.containerNumber && inv.containerNumber === pl.containerNumber) {
    score += 0.3
  }

  // Description similarity via Dice coefficient (0.4)
  if (inv.description && pl.description) {
    score += 0.4 * diceCoefficient(inv.description, pl.description)
  }

  // Gross weight closeness (0.2)
  if (inv.grossWeightKg != null && pl.grossWeightKg != null) {
    const max = Math.max(inv.grossWeightKg, pl.grossWeightKg)
    if (max > 0) {
      score += 0.2 * (1 - Math.abs(inv.grossWeightKg - pl.grossWeightKg) / max)
    }
  }

  // Quantity closeness (0.1)
  if (inv.quantity != null && pl.quantity != null) {
    const max = Math.max(inv.quantity, pl.quantity)
    if (max > 0) {
      score += 0.1 * (1 - Math.abs(inv.quantity - pl.quantity) / max)
    }
  }

  return score
}

const MATCH_THRESHOLD = 0.3

function matchItemsFallback(
  invoiceItems: InvoiceItem[],
  packingItems: PackingItem[],
): ItemMatchingResult {
  const usedPacking = new Set<number>()
  const groups: ItemMatchGroup[] = []
  const unmatchedInvoice: number[] = []

  for (let i = 0; i < invoiceItems.length; i++) {
    const inv = invoiceItems[i]

    let bestIdx = -1
    let bestScore = MATCH_THRESHOLD

    for (let j = 0; j < packingItems.length; j++) {
      if (usedPacking.has(j)) continue
      const score = scoreMatch(inv, packingItems[j])
      if (score > bestScore) {
        bestScore = score
        bestIdx = j
      }
    }

    if (bestIdx !== -1) {
      usedPacking.add(bestIdx)
      const confidence = bestScore >= 0.8 ? 'high' : bestScore >= 0.5 ? 'medium' : 'low'
      groups.push({
        invoiceItemIndices: [i],
        packingListItemIndices: [bestIdx],
        billOfLadingItemIndices: [],
        confidence,
        reasoning: `Weighted score fallback (score: ${bestScore.toFixed(2)})`,
      })
    } else {
      unmatchedInvoice.push(i)
    }
  }

  const unmatchedPacking = Array.from({ length: packingItems.length }, (_, i) => i)
    .filter((i) => !usedPacking.has(i))

  return {
    matchGroups: groups,
    unmatchedInvoiceIndices: unmatchedInvoice,
    unmatchedPackingListIndices: unmatchedPacking,
    unmatchedBillOfLadingIndices: [],
  }
}

// ── Generate consistency results from match groups ─────────────────────

function sumField<T>(items: T[], indices: number[], getter: (item: T) => number | undefined | null): number | undefined {
  let sum = 0
  let hasAny = false
  for (const i of indices) {
    const val = getter(items[i])
    if (val != null) {
      sum += val
      hasAny = true
    }
  }
  return hasAny ? sum : undefined
}

function generateItemResults(
  matching: ItemMatchingResult,
  invoiceItems: InvoiceItem[],
  packingItems: PackingItem[],
  blItems?: BLItem[],
): ConsistencyCheckResult[] {
  const results: ConsistencyCheckResult[] = []
  const push = (r: ConsistencyCheckResult | null) => { if (r) results.push(r) }

  for (const group of matching.matchGroups) {
    const invIndices = group.invoiceItemIndices
    const plIndices = group.packingListItemIndices
    const blIndices = group.billOfLadingItemIndices

    // Build a human-readable label for this group
    const label = buildGroupLabel(group, invoiceItems, packingItems)

    // Invoice ↔ Packing List comparisons
    if (invIndices.length > 0 && plIndices.length > 0) {
      // Description comparison
      const invDesc = invIndices.map((i) => invoiceItems[i].description).join('; ')
      const plDesc = plIndices.map((i) => packingItems[i].description).join('; ')
      push(compareFuzzyString(`${label} — Description`, 'Commercial Invoice', invDesc, 'Packing List', plDesc, 0.5))

      const invQty = sumField(invoiceItems, invIndices, (it) => it.quantity)
      const plQty = sumField(packingItems, plIndices, (it) => it.quantity)
      push(compareNumeric(`${label} — Quantity`, 'Commercial Invoice', invQty, 'Packing List', plQty, 0))

      const invGW = sumField(invoiceItems, invIndices, (it) => it.grossWeightKg)
      const plGW = sumField(packingItems, plIndices, (it) => it.grossWeightKg)
      push(compareNumeric(`${label} — Gross Weight (kg)`, 'Commercial Invoice', invGW, 'Packing List', plGW, 0.5))
    }

    // Invoice ↔ Bill of Lading comparisons
    if (invIndices.length > 0 && blIndices.length > 0 && blItems?.length) {
      const invQty = sumField(invoiceItems, invIndices, (it) => it.quantity)
      const blQty = sumField(blItems, blIndices, (it) => it.quantity)
      push(compareNumeric(`${label} — Quantity`, 'Commercial Invoice', invQty, 'Bill of Lading', blQty, 0))
    }
  }

  // Report unmatched items as warnings
  for (const i of matching.unmatchedInvoiceIndices) {
    results.push({
      field: `Invoice Item #${i + 1}`,
      source1: 'Commercial Invoice',
      source2: 'Packing List',
      value1: invoiceItems[i].description,
      value2: '(no match)',
      status: 'warning',
      message: 'No matching packing list item found',
    })
  }

  for (const i of matching.unmatchedPackingListIndices) {
    results.push({
      field: `Packing List Item #${i + 1}`,
      source1: 'Packing List',
      source2: 'Commercial Invoice',
      value1: packingItems[i].description,
      value2: '(no match)',
      status: 'warning',
      message: 'No matching invoice item found',
    })
  }

  return results
}

function buildGroupLabel(
  group: ItemMatchGroup,
  invoiceItems: InvoiceItem[],
  _packingItems: PackingItem[],
): string {
  // Prefer first identifier if available on the invoice side
  if (group.invoiceItemIndices.length === 1) {
    const inv = invoiceItems[group.invoiceItemIndices[0]]
    if (inv.identifiers?.length) {
      const id = inv.identifiers[0]
      return `Item ${id.type}:${id.value}`
    }
  }

  // Describe the group by invoice indices
  const invLabels = group.invoiceItemIndices.map((i) => `#${i + 1}`)
  const plLabels = group.packingListItemIndices.map((i) => `#${i + 1}`)

  if (invLabels.length === 1 && plLabels.length === 1) {
    return `Item ${invLabels[0]}`
  }

  return `Items Inv ${invLabels.join('+')} ↔ PL ${plLabels.join('+')}`
}

// ── Main entry point ───────────────────────────────────────────────────

export async function checkConsistency(
  billOfLading: BillOfLadingData,
  commercialInvoice: CommercialInvoiceData,
  packingList: PackingListData,
): Promise<ConsistencyCheckResult[]> {
  const results: ConsistencyCheckResult[] = []

  const push = (r: ConsistencyCheckResult | null) => { if (r) results.push(r) }

  // ── Header-level comparisons (unchanged) ──

  // Gross weight: B/L vs Packing List (exact)
  push(compareNumeric(
    'Total Gross Weight (kg)',
    'Bill of Lading', billOfLading.grossWeightKg,
    'Packing List', packingList.totalGrossWeightKg,
    0,
  ))

  // Gross weight: B/L vs Invoice (if present, small tolerance)
  push(compareNumeric(
    'Total Gross Weight (kg)',
    'Bill of Lading', billOfLading.grossWeightKg,
    'Commercial Invoice', commercialInvoice.totalGrossWeightKg,
    0.5,
  ))

  // Net weight: Packing List vs Invoice (exact)
  push(compareNumeric(
    'Total Net Weight (kg)',
    'Packing List', packingList.totalNetWeightKg,
    'Commercial Invoice', commercialInvoice.totalNetWeightKg,
    0,
  ))

  // Total packages: B/L vs Packing List (exact)
  push(compareNumeric(
    'Total Packages',
    'Bill of Lading', billOfLading.totalPackages,
    'Packing List', packingList.totalQuantity,
    0,
  ))

  // Sender/shipper: B/L vs Invoice (fuzzy name + address)
  push(compareFuzzyString(
    'Shipper / Seller Name',
    'Bill of Lading', billOfLading.shipper.name,
    'Commercial Invoice', commercialInvoice.seller.name,
  ))
  push(compareFuzzyString(
    'Shipper / Seller Address',
    'Bill of Lading', billOfLading.shipper.address,
    'Commercial Invoice', commercialInvoice.seller.address,
    0.6,
  ))

  // Receiver/consignee: B/L vs Invoice (fuzzy name + address)
  push(compareFuzzyString(
    'Consignee / Buyer Name',
    'Bill of Lading', billOfLading.consignee.name,
    'Commercial Invoice', commercialInvoice.buyer.name,
  ))
  push(compareFuzzyString(
    'Consignee / Buyer Address',
    'Bill of Lading', billOfLading.consignee.address,
    'Commercial Invoice', commercialInvoice.buyer.address,
    0.6,
  ))

  // ── Per-item comparison via LLM matching ──

  const invoiceItems = commercialInvoice.items
  const packingItems = packingList.items
  const blItems = billOfLading.items

  let matching: ItemMatchingResult
  try {
    matching = await matchItemsWithLLM(invoiceItems, packingItems, blItems)
  } catch {
    matching = matchItemsFallback(invoiceItems, packingItems)
  }

  results.push(...generateItemResults(matching, invoiceItems, packingItems, blItems))

  return results
}
