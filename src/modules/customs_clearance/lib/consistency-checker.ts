import type { BillOfLadingData, CommercialInvoiceData, PackingListData, ConsistencyCheckResult } from '../data/validators'

/**
 * Dice coefficient for fuzzy string comparison (0–1, higher = more similar).
 * Good enough for name matching without external deps.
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

function compareNumeric(
  field: string,
  source1: string,
  value1: number | undefined | null,
  source2: string,
  value2: number | undefined | null,
  tolerance = 0,
): ConsistencyCheckResult | null {
  if (value1 == null || value2 == null) return null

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

type Identifier = { type: string; value: string }

function findSharedIdentifier(
  source: Identifier[] | undefined | null,
  targets: (Identifier[] | undefined | null)[],
): Identifier | null {
  if (!source?.length) return null
  for (const id of source) {
    for (const target of targets) {
      if (target?.some((t) => t.type === id.type && t.value === id.value)) {
        return id
      }
    }
  }
  return null
}

export function checkConsistency(
  billOfLading: BillOfLadingData,
  commercialInvoice: CommercialInvoiceData,
  packingList: PackingListData,
): ConsistencyCheckResult[] {
  const results: ConsistencyCheckResult[] = []

  const push = (r: ConsistencyCheckResult | null) => { if (r) results.push(r) }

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

  // Sender/shipper name: B/L vs Invoice (fuzzy)
  push(compareFuzzyString(
    'Shipper / Seller Name',
    'Bill of Lading', billOfLading.shipper.name,
    'Commercial Invoice', commercialInvoice.seller.name,
  ))

  // Receiver/consignee name: B/L vs Invoice (fuzzy)
  push(compareFuzzyString(
    'Consignee / Buyer Name',
    'Bill of Lading', billOfLading.consignee.name,
    'Commercial Invoice', commercialInvoice.buyer.name,
  ))

  // Per-item comparison: Invoice vs Packing List
  const invoiceItems = commercialInvoice.items
  const packingItems = packingList.items

  for (let i = 0; i < invoiceItems.length; i++) {
    const invItem = invoiceItems[i]

    // Try to match by shared identifier, then container number, then position
    const sharedId = findSharedIdentifier(invItem.identifiers, packingItems.map((p) => p.identifiers))
    const plItem = sharedId
      ? packingItems.find((p) => p.identifiers?.some((id) => id.type === sharedId.type && id.value === sharedId.value))
      : packingItems.find((p) =>
          invItem.containerNumber && p.containerNumber && invItem.containerNumber === p.containerNumber,
        ) ?? packingItems[i]

    if (!plItem) continue

    const label = sharedId ? `Item ${sharedId.type}:${sharedId.value}` : `Item #${i + 1}`

    push(compareNumeric(
      `${label} — Gross Weight (kg)`,
      'Commercial Invoice', invItem.grossWeightKg,
      'Packing List', plItem.grossWeightKg,
      0.1,
    ))

    push(compareNumeric(
      `${label} — Quantity`,
      'Commercial Invoice', invItem.quantity,
      'Packing List', plItem.quantity,
      0,
    ))
  }

  return results
}
