import { expect, test } from '@playwright/test'
import {
  getAuthToken,
  createClearanceWithDocs,
  pollClearanceStatus,
  triggerComplete,
  readClearanceDetail,
  cleanupAll,
} from './helpers/fixtures'

test.describe('TC-CC-001: Full Workflow Happy Path', () => {
  test('creates clearance with docs and runs full workflow through completion', async ({ request }) => {
    let token: string | null = null
    let clearanceId: string | null = null
    let attachmentIds: string[] = []

    try {
      token = await getAuthToken(request)
      const result = await createClearanceWithDocs(request, token)
      clearanceId = result.clearanceId
      attachmentIds = [result.blId, result.invId, result.plId]

      // Wait for workflow to reach VERIFIED (classify → parse → consistency)
      const verified = await pollClearanceStatus(
        request, token, clearanceId,
        ['verified'],
        120_000, // classify + parse + consistency LLM calls
      )

      expect(verified.status).toBe('verified')

      // Assert: 3 ClearanceDocument records with extractedData
      expect(verified.documents).toHaveLength(3)
      for (const doc of verified.documents) {
        expect(doc.extracted_data).toBeTruthy()
      }

      // Assert: ClearanceItem records exist (from invoice line items)
      expect(verified.items.length).toBeGreaterThan(0)
      for (const item of verified.items) {
        expect(item.description).toBeTruthy()
      }

      // Assert: consistencyReport is populated
      expect(verified.consistency_report).toBeTruthy()
      expect(Array.isArray(verified.consistency_report)).toBe(true)

      // Complete the clearance
      const completeResponse = await triggerComplete(request, token, clearanceId)
      expect(completeResponse.status()).toBe(200)

      // Assert: status is COMPLETED, completedAt is set
      const completed = await readClearanceDetail(request, token, clearanceId)
      expect(completed.status).toBe('completed')
      expect(completed.completed_at).toBeTruthy()
    } finally {
      await cleanupAll(request, token, {
        clearanceIds: [clearanceId],
        attachmentIds,
      })
    }
  })
})
