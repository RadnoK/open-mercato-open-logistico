import { expect, test } from '@playwright/test'
import {
  getAuthToken,
  createClearanceWithDocs,
  triggerParse,
  pollClearanceStatus,
  readClearanceDetail,
  readJsonSafe,
  cleanupAll,
} from './helpers/fixtures'

test.describe('TC-CC-003: Re-parse After Workflow Completion', () => {
  test('waits for workflow to reach parsed/verified, then re-parses successfully', async ({ request }) => {
    let token: string | null = null
    let clearanceId: string | null = null
    let attachmentIds: string[] = []

    try {
      token = await getAuthToken(request)
      const result = await createClearanceWithDocs(request, token)
      clearanceId = result.clearanceId
      attachmentIds = [result.blId, result.invId, result.plId]

      // Wait for the workflow to reach at least PARSED status
      const initial = await pollClearanceStatus(
        request, token, clearanceId,
        ['parsed', 'verified'],
        120_000,
      )

      const initialItemCount = initial.items.length
      expect(initialItemCount).toBeGreaterThan(0)
      expect(initial.documents.length).toBeGreaterThan(0)

      // Re-parse is allowed on PARSED status. If we reached VERIFIED,
      // the parse endpoint will reject with 422 — that's also valid behavior.
      const parseResponse = await triggerParse(request, token, clearanceId)

      if (initial.status === 'parsed') {
        // Re-parse should succeed
        expect(parseResponse.status()).toBe(202)

        const parseBody = await readJsonSafe<{ status?: string }>(parseResponse)
        expect(parseBody?.status).toBe('parsing')

        // Wait for re-parse to complete
        const reparsed = await pollClearanceStatus(
          request, token, clearanceId,
          ['parsed', 'verified'],
          120_000,
        )

        expect(reparsed.documents.length).toBeGreaterThan(0)
        expect(reparsed.items.length).toBeGreaterThan(0)
      } else {
        // Already VERIFIED — re-parse is blocked
        expect(parseResponse.status()).toBe(422)
      }
    } finally {
      await cleanupAll(request, token, {
        clearanceIds: [clearanceId],
        attachmentIds,
      })
    }
  })
})
