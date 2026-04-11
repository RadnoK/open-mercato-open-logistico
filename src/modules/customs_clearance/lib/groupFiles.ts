export type DocumentType = 'bill_of_lading' | 'commercial_invoice' | 'packing_list'

export type ClassifiedFile = {
  id: string
  name: string
  relativePath: string
  folderName: string | null
  detectedType: DocumentType | null
}

export type GroupResult = {
  id: string
  label: string
  fileIds: string[]
}

const TYPE_PATTERNS: [RegExp, DocumentType][] = [
  [/\b(bill[\s_-]*of[\s_-]*lading|b[\s/]?l|bol|konosament)\b/i, 'bill_of_lading'],
  [/\b(commercial[\s_-]*invoice|invoice|inv|faktura)\b/i, 'commercial_invoice'],
  [/\b(packing[\s_-]*list|pack[\s_-]*list|packlist|packing|lista[\s_-]*pakowania|(?<![a-z])pl(?![a-z]))\b/i, 'packing_list'],
]

export function classifyFileType(filename: string): DocumentType | null {
  const normalized = filename.toLowerCase().replace(/\.[^.]+$/, '')
  for (const [pattern, type] of TYPE_PATTERNS) {
    if (pattern.test(normalized)) return type
  }
  return null
}

function extractGroupingKey(filename: string, detectedType: DocumentType | null): string {
  let normalized = filename.toLowerCase().replace(/\.[^.]+$/, '')

  // Strip detected type keywords to get the remainder
  if (detectedType) {
    const removalPatterns: Record<DocumentType, RegExp> = {
      bill_of_lading: /\b(bill[\s_-]*of[\s_-]*lading|b[\s/]?l|bol|konosament)\b/gi,
      commercial_invoice: /\b(commercial[\s_-]*invoice|invoice|inv|faktura)\b/gi,
      packing_list: /\b(packing[\s_-]*list|pack[\s_-]*list|packlist|packing|lista[\s_-]*pakowania|(?<![a-z])pl(?![a-z]))\b/gi,
    }
    normalized = normalized.replace(removalPatterns[detectedType], '')
  }

  // Collapse separators and trim
  return normalized.replace(/[\s_\-./\\]+/g, ' ').trim()
}

export function classifyFiles(files: { id: string; file: File }[]): ClassifiedFile[] {
  return files.map(({ id, file }) => {
    const relativePath = (file as any).webkitRelativePath || file.name
    const parts = relativePath.split('/')
    // If there's a subfolder (more than just root/filename), extract folder name
    // webkitRelativePath is like "rootFolder/subfolder/file.pdf" or "rootFolder/file.pdf"
    const folderName = parts.length > 2 ? parts[parts.length - 2] : null
    const name = parts[parts.length - 1]

    return {
      id,
      name,
      relativePath,
      folderName,
      detectedType: classifyFileType(name),
    }
  })
}

export function groupFiles(files: ClassifiedFile[]): { packages: GroupResult[]; unassigned: string[] } {
  const unassigned: string[] = []
  const groups = new Map<string, Map<DocumentType, string>>()

  // Separate files with and without detected types
  const classifiedFiles = files.filter((f) => f.detectedType !== null)
  const unclassifiedFiles = files.filter((f) => f.detectedType === null)

  // Unclassified files go straight to unassigned
  unclassifiedFiles.forEach((f) => unassigned.push(f.id))

  // Group classified files
  for (const file of classifiedFiles) {
    // Determine grouping key: folder name takes priority, then filename remainder
    const key = file.folderName
      ? file.folderName.toLowerCase().trim()
      : extractGroupingKey(file.name, file.detectedType)

    if (!groups.has(key)) {
      groups.set(key, new Map())
    }
    const group = groups.get(key)!
    const type = file.detectedType!

    if (group.has(type)) {
      // Duplicate type in this group — move to unassigned
      unassigned.push(file.id)
    } else {
      group.set(type, file.id)
    }
  }

  // Convert groups to packages
  const packages: GroupResult[] = []
  let packageIndex = 1

  for (const [key, typeMap] of groups) {
    if (typeMap.size === 0) continue

    const label = key || `Package ${packageIndex}`
    packages.push({
      id: crypto.randomUUID(),
      label: label.charAt(0).toUpperCase() + label.slice(1),
      fileIds: Array.from(typeMap.values()),
    })
    packageIndex++
  }

  // Special case: if all files are flat (no folders, no common prefix),
  // and we have exactly one of each type across all files, merge into one package
  if (packages.length === 0 && unassigned.length === 0 && classifiedFiles.length > 0) {
    // This shouldn't happen since classified files always get grouped, but safety check
  } else if (packages.length > 1) {
    // Check if any packages have only 1 file — might be better merged
    // Leave as-is for now; user can manually reassign in Step 2
  }

  return { packages, unassigned }
}
