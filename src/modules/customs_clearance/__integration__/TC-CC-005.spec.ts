import { expect, test } from '@playwright/test'
import {
  getAuthToken,
  createClearanceFixture,
  createClearanceWithDocs,
  pollClearanceStatus,
  triggerComplete,
  readJsonSafe,
  cleanupAll,
} from './helpers/fixtures'

test.describe('TC-CC-005: Complete Endpoint Edge Cases', () => {
  test('rejects completion when workflow has no active user task', async ({ request }) => {
    let token: string | null = null
    let clearanceId: string | null = null

    try {
      token = await getAuthToken(request)
      // Create without attachments — workflow fires but fails at extract/classify,
      // so there's a workflow instance but no active user task
      clearanceId = await createClearanceFixture(request, token, {
        title: `No user task test ${Date.now()}`,
      })

      // Workflow exists but hasn't reached user task step → 422
      const response = await triggerComplete(request, token, clearanceId)
      expect(response.status()).toBe(422)

      const body = await readJsonSafe<{ error?: string }>(response)
      expect(body?.error).toContain('No active user task')
    } finally {
      await cleanupAll(request, token, { clearanceIds: [clearanceId] })
    }
  })

  test('completes verified clearance then rejects second completion', async ({ request }) => {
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

      // First completion → 200
      const firstComplete = await triggerComplete(request, token, clearanceId)
      expect(firstComplete.status()).toBe(200)

      const firstBody = await readJsonSafe<{ status?: string }>(firstComplete)
      expect(firstBody?.status).toBe('completed')

      // Second completion → 422 (no active user task)
      const secondComplete = await triggerComplete(request, token, clearanceId)
      expect(secondComplete.status()).toBe(422)

      const secondBody = await readJsonSafe<{ error?: string }>(secondComplete)
      expect(secondBody?.error).toContain('No active user task')
    } finally {
      await cleanupAll(request, token, {
        clearanceIds: [clearanceId],
        attachmentIds,
      })
    }
  })
})
