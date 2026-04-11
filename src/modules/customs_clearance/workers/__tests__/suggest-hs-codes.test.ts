import { describe, it, expect, beforeEach, vi } from 'vitest'

// ---------------------------------------------------------------------------
// Mocks — must be set up before importing the worker module
// ---------------------------------------------------------------------------

const mockSuggestHsCodes = vi.fn()
vi.mock('../../lib/hs-code-search', () => ({
  suggestHsCodes: (...args: unknown[]) => mockSuggestHsCodes(...args),
}))

const emittedEvents: { id: string; payload: Record<string, unknown> }[] = []
vi.mock('../../events', () => ({
  emitCustomsClearanceEvent: (id: string, payload: Record<string, unknown>) => {
    emittedEvents.push({ id, payload })
    return Promise.resolve()
  },
}))

// Stub entities so the worker's `import { ClearanceItem, ClearanceRequest }`
// resolves without pulling MikroORM at unit-test time.
vi.mock('../../data/entities', () => ({
  ClearanceItem: class {},
  ClearanceRequest: class {},
}))

// Import after mocks
import handler, {
  HS_CODE_SUGGEST_QUEUE,
  type SuggestHsCodesPayload,
} from '../suggest-hs-codes'

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

type FakeItem = {
  id: string
  clearanceRequestId: string
  description: string
  descriptionPl: string | null
  hsCodeSuggestions: unknown | null
  hsSearchStatus: 'pending' | 'running' | 'done' | 'failed'
  hsSearchError: string | null
  updatedAt: Date
}

function createFakeItem(id: string, description: string): FakeItem {
  return {
    id,
    clearanceRequestId: 'clearance-1',
    description,
    descriptionPl: null,
    hsCodeSuggestions: null,
    hsSearchStatus: 'pending',
    hsSearchError: null,
    updatedAt: new Date(0),
  }
}

function makeContext(items: FakeItem[]) {
  const flushes: FakeItem[][] = []
  const fakeEm = {
    fork: () => fakeEm,
    findOneOrFail: async () => ({
      id: 'clearance-1',
      organizationId: 'org-1',
      tenantId: 'tenant-1',
    }),
    find: async () => items,
    flush: async () => {
      // Snapshot item statuses at each flush so we can assert order.
      flushes.push(items.map((i) => ({ ...i })))
    },
  }

  const fakeClient = { __tag: 'fakeIsztar' }
  const fakeEmbedder = { embedBatch: async (t: string[]) => t.map(() => [0]) }

  const ctx = {
    jobId: 'job-1',
    attempt: 1,
    resolve: <T = unknown>(name: string): T => {
      if (name === 'em') return fakeEm as unknown as T
      if (name === 'isztarClient') return fakeClient as unknown as T
      if (name === 'hsCodeEmbedder') return fakeEmbedder as unknown as T
      throw new Error(`unexpected resolve(${name})`)
    },
  }

  return { ctx, flushes, fakeEm }
}

function makeJob(payload: SuggestHsCodesPayload) {
  return {
    id: 'job-1',
    payload,
    attempts: 1,
    queuedAt: new Date(),
  } as unknown as Parameters<typeof handler>[0]
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('suggest-hs-codes worker', () => {
  beforeEach(() => {
    mockSuggestHsCodes.mockReset()
    emittedEvents.length = 0
  })

  it('exposes the expected queue metadata', () => {
    expect(HS_CODE_SUGGEST_QUEUE).toBe('customs-clearance-hs-suggest')
  })

  it('marks items done and emits the full event sequence on the happy path', async () => {
    const items = [
      createFakeItem('item-1', 'Cotton t-shirt'),
      createFakeItem('item-2', 'Leather boots'),
      createFakeItem('item-3', 'Coffee beans'),
    ]

    mockSuggestHsCodes.mockImplementation(async (desc: string) => [
      { code: '1234567890', description: `for ${desc}`, confidence: 'high', reasoning: 'x' },
    ])

    const { ctx } = makeContext(items)
    await handler(makeJob({ clearanceId: 'clearance-1' }), ctx as never)

    // All items transitioned to done
    expect(items.map((i) => i.hsSearchStatus)).toEqual(['done', 'done', 'done'])
    expect(items.every((i) => i.hsCodeSuggestions !== null)).toBe(true)
    expect(items.every((i) => i.hsSearchError === null)).toBe(true)

    // Events: started → 3 × item_done → completed
    const ids = emittedEvents.map((e) => e.id)
    expect(ids[0]).toBe('customs_clearance.clearance.hs_suggest_started')
    expect(ids[ids.length - 1]).toBe('customs_clearance.clearance.hs_suggest_completed')
    expect(
      ids.filter((id) => id === 'customs_clearance.clearance.hs_suggest_item_done').length,
    ).toBe(3)

    const started = emittedEvents[0].payload
    expect(started.total).toBe(3)
    expect(started.organizationId).toBe('org-1')
    expect(started.tenantId).toBe('tenant-1')

    const completed = emittedEvents[emittedEvents.length - 1].payload
    expect(completed.doneCount).toBe(3)
    expect(completed.failedCount).toBe(0)
  })

  it('marks items failed when suggestHsCodes throws and reports error', async () => {
    const items = [
      createFakeItem('item-1', 'Good one'),
      createFakeItem('item-2', 'Bad one'),
    ]

    mockSuggestHsCodes.mockImplementation(async (desc: string) => {
      if (desc === 'Bad one') throw new Error('boom')
      return [{ code: '9999', description: 'ok', confidence: 'high', reasoning: '' }]
    })

    const { ctx } = makeContext(items)
    await handler(makeJob({ clearanceId: 'clearance-1' }), ctx as never)

    expect(items[0].hsSearchStatus).toBe('done')
    expect(items[1].hsSearchStatus).toBe('failed')
    expect(items[1].hsSearchError).toBe('boom')

    const completed = emittedEvents[emittedEvents.length - 1].payload
    expect(completed.doneCount).toBe(1)
    expect(completed.failedCount).toBe(1)

    const itemDoneEvents = emittedEvents.filter(
      (e) => e.id === 'customs_clearance.clearance.hs_suggest_item_done',
    )
    const failedEvent = itemDoneEvents.find((e) => e.payload.status === 'failed')
    expect(failedEvent).toBeDefined()
    expect(failedEvent?.payload.error).toBe('boom')
  })

  it('returns without emitting when no items match the filter', async () => {
    const { ctx } = makeContext([])
    await handler(makeJob({ clearanceId: 'clearance-1', onlyFailed: true }), ctx as never)
    expect(emittedEvents).toEqual([])
    expect(mockSuggestHsCodes).not.toHaveBeenCalled()
  })

  it('processes more than CHUNK_SIZE items across multiple chunks', async () => {
    // 12 items → 3 chunks of 5/5/2
    const items = Array.from({ length: 12 }, (_, idx) =>
      createFakeItem(`item-${idx + 1}`, `desc-${idx + 1}`),
    )
    mockSuggestHsCodes.mockImplementation(async () => [
      { code: '0000', description: 'x', confidence: 'low', reasoning: '' },
    ])

    const { ctx } = makeContext(items)
    await handler(makeJob({ clearanceId: 'clearance-1' }), ctx as never)

    expect(mockSuggestHsCodes).toHaveBeenCalledTimes(12)
    expect(items.every((i) => i.hsSearchStatus === 'done')).toBe(true)

    const completed = emittedEvents[emittedEvents.length - 1].payload
    expect(completed.doneCount).toBe(12)
  })
})
