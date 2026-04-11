import { expect, test } from '@playwright/test'
import {
  getAuthToken,
  createClearanceWithDocs,
  pollClearanceStatus,
  selectHsCode,
  readClearanceDetail,
  readJsonSafe,
  cleanupAll,
} from './helpers/fixtures'

test.describe('TC-CC-004: HS Code Selection', () => {
  test('selects HS code on a parsed item', async ({ request }) => {
    let token: string | null = null
    let clearanceId: string | null = null
    let attachmentIds: string[] = []

    try {
      token = await getAuthToken(request)
      const result = await createClearanceWithDocs(request, token)
      clearanceId = result.clearanceId
      attachmentIds = [result.blId, result.invId, result.plId]

      // Wait for VERIFIED
      const verified = await pollClearanceStatus(
        request, token, clearanceId,
        ['verified'],
        120_000,
      )

      expect(verified.items.length).toBeGreaterThan(0)
      const firstItem = verified.items[0]

      // Select HS code on first item
      const hsResponse = await selectHsCode(
        request, token, clearanceId, firstItem.id,
        { hsCode: '8704.22.9100', hsDescription: 'Motor vehicles for transport of goods' },
      )
      expect(hsResponse.status()).toBe(200)

      const hsBody = await readJsonSafe<{ selectedHsCode?: string; selectedHsDescription?: string }>(hsResponse)
      expect(hsBody?.selectedHsCode).toBe('8704.22.9100')
      expect(hsBody?.selectedHsDescription).toBe('Motor vehicles for transport of goods')

      // Verify via detail endpoint
      const detail = await readClearanceDetail(request, token, clearanceId)
      const updatedItem = detail.items.find((i) => i.id === firstItem.id)
      expect(updatedItem?.selected_hs_code).toBe('8704.22.9100')
      expect(updatedItem?.selected_hs_description).toBe('Motor vehicles for transport of goods')

      // Invalid body → 400
      const badResponse = await selectHsCode(
        request, token, clearanceId, firstItem.id,
        { hsCode: '', hsDescription: '' },
      )
      expect(badResponse.status()).toBe(400)

      // Non-existent item → 404
      const notFoundResponse = await selectHsCode(
        request, token, clearanceId, '00000000-0000-0000-0000-000000000000',
        { hsCode: '1234.56', hsDescription: 'Test' },
      )
      expect(notFoundResponse.status()).toBe(404)
    } finally {
      await cleanupAll(request, token, {
        clearanceIds: [clearanceId],
        attachmentIds,
      })
    }
  })
})
