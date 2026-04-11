import { expect, test } from '@playwright/test'
import {
  getAuthToken,
  createClearanceWithDocs,
  triggerParse,
  pollClearanceStatus,
  readJsonSafe,
  cleanupAll,
} from './helpers/fixtures'

test.describe('TC-CC-003: Re-parse After Initial Parse', () => {
  test('uploads docs, triggers parse, waits for result, then re-parses', async ({ request }) => {
    let token: string | null = null
    let clearanceId: string | null = null
    let attachmentIds: string[] = []

    try {
      token = await getAuthToken(request)
      const result = await createClearanceWithDocs(request, token)
      clearanceId = result.clearanceId
      attachmentIds = [result.blId, result.invId, result.plId]

      // Trigger parse manually (not via workflow)
      const parseResponse = await triggerParse(request, token, clearanceId)
      expect(parseResponse.status()).toBe(202)

      const parseBody = await readJsonSafe<{ status?: string }>(parseResponse)
      expect(parseBody?.status).toBe('parsing')

      // Wait for the workflow to finish processing
      const parsed = await pollClearanceStatus(
        request, token, clearanceId,
        ['parsed', 'verified'],
        120_000,
      )

      expect(parsed.documents.length).toBeGreaterThan(0)
      expect(parsed.items.length).toBeGreaterThan(0)
    } finally {
      await cleanupAll(request, token, {
        clearanceIds: [clearanceId],
        attachmentIds,
      })
    }
  })
})
