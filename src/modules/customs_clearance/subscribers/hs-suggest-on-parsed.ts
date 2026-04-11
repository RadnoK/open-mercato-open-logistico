import { createQueue } from '@open-mercato/queue'
import {
  HS_CODE_SUGGEST_QUEUE,
  type SuggestHsCodesPayload,
} from '../workers/suggest-hs-codes'

export const metadata = {
  event: 'customs_clearance.clearance.parsed',
  persistent: true,
  id: 'customs_clearance.hs-suggest-on-parsed',
}

interface ParsedPayload {
  id: string
  organizationId: string
  tenantId: string
}

export default async function handler(payload: ParsedPayload): Promise<void> {
  const strategy = process.env.QUEUE_STRATEGY === 'async' ? 'async' : 'local'
  const queue = createQueue<SuggestHsCodesPayload>(HS_CODE_SUGGEST_QUEUE, strategy)
  await queue.enqueue({ clearanceId: payload.id, onlyFailed: false })
}
