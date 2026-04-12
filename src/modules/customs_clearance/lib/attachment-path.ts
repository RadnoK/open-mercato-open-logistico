import path from 'path'

const PARTITION_ENV_PREFIX = 'ATTACHMENTS_PARTITION_'
const ENV_SUFFIX_ROOT = '_ROOT'

function toEnvFragment(code: string): string {
  return code
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/(?:^_|_$)/g, '')
    .toUpperCase()
}

function resolvePartitionRoot(code: string): string {
  const envKey = `${PARTITION_ENV_PREFIX}${toEnvFragment(code)}${ENV_SUFFIX_ROOT}`
  const envPath = process.env[envKey]
  if (envPath && envPath.trim().length > 0) {
    return path.resolve(envPath)
  }
  return path.join(process.cwd(), 'storage', 'attachments', code)
}

export function resolveAttachmentAbsolutePath(
  partitionCode: string,
  storagePath: string,
  storageDriver?: string | null,
): string {
  let safeRelative = storagePath.replace(/^\/*/, '')
  do {
    var prev = safeRelative
    safeRelative = safeRelative.replace(/\.\.(\/|\\)/g, '')
  } while (safeRelative !== prev)
  if (storageDriver === 'legacyPublic') {
    return path.join(process.cwd(), safeRelative)
  }
  const root = resolvePartitionRoot(partitionCode)
  return path.join(root, safeRelative)
}
