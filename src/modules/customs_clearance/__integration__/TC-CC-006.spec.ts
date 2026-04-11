import { expect, test } from '@playwright/test'
import {
  getAuthToken,
  createClearanceWithDocs,
  pollClearanceStatus,
  triggerParse,
  triggerComplete,
  readJsonSafe,
  cleanupAll,
} from './helpers/fixtures'

test.describe('TC-CC-006: Parse Status Guard', () => {
  test('rejects parse on verified and completed clearances', async ({ request }) => {
    let token: string | null = null
    let clearanceId: string | null = null
    let attachmentIds: string[] = []

    try {
      token = await getAuthToken(request)
      const result = await createClearanceWithDocs(request, token)
      clearanceId = result.clearanceId
      attachmentIds = [result.blId, result.invId, result.plId]

      // Wait for VERIFIED
      await pollClearanceStatus(request, token, clearanceId, ['verified'], 120_000)

      // POST /parse on VERIFIED → 422
      const verifiedParse = await triggerParse(request, token, clearanceId)
      expect(verifiedParse.status()).toBe(422)

      const verifiedBody = await readJsonSafe<{ error?: string }>(verifiedParse)
      expect(verifiedBody?.error).toContain('Only draft, failed, or parsed clearances can be re-parsed')

      // Complete the clearance
      const completeResponse = await triggerComplete(request, token, clearanceId)
      expect(completeResponse.status()).toBe(200)

      // POST /parse on COMPLETED → 422
      const completedParse = await triggerParse(request, token, clearanceId)
      expect(completedParse.status()).toBe(422)

      const completedBody = await readJsonSafe<{ error?: string }>(completedParse)
      expect(completedBody?.error).toContain('Only draft, failed, or parsed clearances can be re-parsed')
    } finally {
      await cleanupAll(request, token, {
        clearanceIds: [clearanceId],
        attachmentIds,
      })
    }
  })
})
