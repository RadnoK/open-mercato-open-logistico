import { expect, test } from '@playwright/test'
import {
  getAuthToken,
  createClearanceFixture,
  triggerParse,
  readJsonSafe,
  cleanupAll,
} from './helpers/fixtures'

test.describe('TC-CC-002: Parse with No Attachments', () => {
  test('creating a clearance without attachments fails at classification', async ({ request }) => {
    let token: string | null = null
    let clearanceId: string | null = null

    try {
      token = await getAuthToken(request)
      clearanceId = await createClearanceFixture(request, token, {
        title: `No attachments test ${Date.now()}`,
      })

      // Manually calling POST /parse should return 400 with classification_failed
      const parseResponse = await triggerParse(request, token, clearanceId)
      expect(parseResponse.status()).toBe(400)

      const body = await readJsonSafe<{ error?: string; code?: string }>(parseResponse)
      expect(body?.error).toBe('classification_failed')
      expect(body?.code).toBe('empty_set')
    } finally {
      await cleanupAll(request, token, { clearanceIds: [clearanceId] })
    }
  })
})
