import { describe, it, expect, vi } from 'vitest'
import {
  IsztarClient,
  IsztarError,
  flattenNomenclatureTree,
  padNomenclatureCode,
  type IsztarCache,
  type IsztarCodesResponse,
  type IsztarMeasuresResponse,
  type IsztarNomenclatureNode,
} from '../isztar-client'

// ---- Fixtures (from .ai/prd/isztar4-api.md) ----

const SECTION_I_FIXTURE: IsztarCodesResponse = {
  description: 'Section I - Live animals; animal products',
  subgroup: [
    {
      description: 'LIVE ANIMALS',
      subgroup: [
        {
          description: 'Live horses, asses, mules and hinnies',
          subgroup: [
            {
              description: '- Horses',
              subgroup: [
                {
                  code: '0101210000',
                  description: '- - Pure-bred breeding animals',
                },
                {
                  code: '010129',
                  description: '- - Other',
                  subgroup: [
                    { code: '0101291000', description: '- - - For slaughter' },
                    { code: '0101299000', description: '- - - Other' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
}

const MEASURES_0101210000_FIXTURE: IsztarMeasuresResponse = {
  nomenclature: {
    code: '0101210000',
    description:
      'Section I - Live animals; animal products: LIVE ANIMALS: Live horses, asses, mules and hinnies: - Horses: - - Pure-bred breeding animals',
    footnotes: [
      {
        code: 'NC018',
        description: 'Entry under this subheading is subject to conditions...',
      },
    ],
    groups: [{ code: 'M210000' }],
    supplementaryUnit: 'p/st',
  },
  tariffMeasures: [
    {
      country: { code: 'ERGA OMNES', description: 'ERGA OMNES', group: true },
      description: 'Third country duty',
      dutyAmount: '0%',
      dutyAmountWithCodes: '0%',
      footnotes: [
        {
          code: 'CD734',
          description: 'The conventional rate of duty could only be requested if...',
        },
      ],
      regulation: {
        abbreviation: 'R1006/11',
        code: 'R1110060',
        link: 'http://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX:32011R1006&rid=1',
      },
      measureConditions: {
        conditions: [
          {
            code: 'B001',
            description: 'Presentation of a certificate/licence/document: C074',
            action: 'Apply the mentioned duty',
          },
        ],
        additionalInformations: [
          {
            code: 'C074',
            description: 'Zootechnical certificate (Regulation (EU) 2016/1012, Article 37)',
          },
        ],
      },
    },
  ],
  nonTariffMeasures: [
    {
      country: { code: 'ERGA OMNES', description: 'ERGA OMNES', group: true },
      description: 'Import control - CITES',
      measureConditions: {
        conditions: [
          {
            code: 'B001',
            description: 'Presentation of a certificate/licence/document: C400',
            action: 'Import/export allowed after control',
          },
        ],
        additionalInformations: [
          {
            code: 'C400',
            description: 'CITES permit (Regulation (EC) No 338/97, Articles 4 and 5)',
          },
        ],
      },
    },
  ],
}

// ---- Helpers ----

interface JsonResponseInit {
  ok?: boolean
  status?: number
  body?: unknown
}

function jsonResponse(init: JsonResponseInit = {}): Response {
  const { ok = true, status = 200, body = {} } = init
  return {
    ok,
    status,
    async json() {
      return body
    },
    async text() {
      return typeof body === 'string' ? body : JSON.stringify(body)
    },
  } as unknown as Response
}

function makeMemoryCache(): IsztarCache & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>()
  return {
    store,
    async get<T = unknown>(key: string): Promise<T | null | undefined> {
      return (store.has(key) ? (store.get(key) as T) : undefined)
    },
    async set(key: string, value: unknown): Promise<void> {
      store.set(key, value)
    },
  }
}

const FIXED_NOW = () => new Date('2026-04-11T00:00:00Z')

// ---- Tests ----

describe('padNomenclatureCode', () => {
  it('leaves a 10-digit code unchanged', () => {
    expect(padNomenclatureCode('0101210000')).toBe('0101210000')
  })

  it('pads a short 6-digit code to 10', () => {
    expect(padNomenclatureCode('010129')).toBe('0101290000')
  })

  it('strips non-digit characters before padding', () => {
    expect(padNomenclatureCode('0101-21')).toBe('0101210000')
  })

  it('throws on empty input', () => {
    expect(() => padNomenclatureCode('')).toThrow(IsztarError)
  })

  it('throws on more than 10 digits', () => {
    expect(() => padNomenclatureCode('12345678901')).toThrow(IsztarError)
  })
})

describe('IsztarClient.getGoodsNomenclatureCodes', () => {
  it('calls the codes endpoint with the expected query string (happy path)', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ body: SECTION_I_FIXTURE }))
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: FIXED_NOW,
    })
    const result = await client.getGoodsNomenclatureCodes(1, 'EN')
    expect(result).toEqual(SECTION_I_FIXTURE)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const url = String((fetchImpl.mock.calls as unknown as Array<[string]>)[0][0])
    expect(url).toContain('goods-nomenclature/codes')
    expect(url).toContain('page=1')
    expect(url).toContain('language=EN')
    expect(url).toContain('date=2026-04-11')
  })

  it('rejects non-integer and non-positive pages with IsztarError', async () => {
    const client = new IsztarClient({
      fetchImpl: (async () => jsonResponse({ body: {} })) as unknown as typeof fetch,
    })
    await expect(client.getGoodsNomenclatureCodes(0)).rejects.toBeInstanceOf(IsztarError)
    await expect(client.getGoodsNomenclatureCodes(1.5)).rejects.toBeInstanceOf(IsztarError)
  })
})

describe('IsztarClient.getMeasures', () => {
  it('calls the measures endpoint with nomenclatureCode=0101210000 (happy path)', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ body: MEASURES_0101210000_FIXTURE }))
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: FIXED_NOW,
    })
    const result = await client.getMeasures('0101210000', 'EN')
    expect(result).toEqual(MEASURES_0101210000_FIXTURE)
    const url = String((fetchImpl.mock.calls as unknown as Array<[string]>)[0][0])
    expect(url).toContain('goods-nomenclature/measures')
    expect(url).toContain('nomenclatureCode=0101210000')
    expect(url).toContain('language=EN')
    expect(url).toContain('date=2026-04-11')
  })

  it('pads short codes before calling the endpoint', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ body: MEASURES_0101210000_FIXTURE }))
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: FIXED_NOW,
    })
    await client.getMeasures('010121', 'EN')
    const url = String((fetchImpl.mock.calls as unknown as Array<[string]>)[0][0])
    expect(url).toContain('nomenclatureCode=0101210000')
  })
})

describe('IsztarClient caching', () => {
  it('returns the cached value on a second identical call', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ body: SECTION_I_FIXTURE }))
    const cache = makeMemoryCache()
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: FIXED_NOW,
      cache,
    })
    const a = await client.getGoodsNomenclatureCodes(1, 'EN')
    const b = await client.getGoodsNomenclatureCodes(1, 'EN')
    expect(a).toEqual(SECTION_I_FIXTURE)
    expect(b).toEqual(SECTION_I_FIXTURE)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(cache.store.size).toBe(1)
  })

  it('fetches again when the date parameter differs', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ body: SECTION_I_FIXTURE }))
    const cache = makeMemoryCache()
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      cache,
    })
    await client.getGoodsNomenclatureCodes(1, 'EN', '2026-04-01')
    await client.getGoodsNomenclatureCodes(1, 'EN', '2026-04-02')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(cache.store.size).toBe(2)
  })
})

describe('IsztarClient timeout / error handling', () => {
  it('throws IsztarError with "timed out" when the request exceeds timeoutMs', async () => {
    // fetchImpl rejects with AbortError once the caller-provided signal fires,
    // simulating a never-responding server whose request the client aborts.
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted')
          err.name = 'AbortError'
          reject(err)
        })
      })
    })
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      timeoutMs: 50,
      now: FIXED_NOW,
    })
    await expect(client.getGoodsNomenclatureCodes(1, 'EN')).rejects.toMatchObject({
      name: 'IsztarError',
      message: expect.stringContaining('timed out'),
    })
  })

  it('wraps HTTP 500 responses in IsztarError with status 500', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ ok: false, status: 500, body: 'boom' }),
    )
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: FIXED_NOW,
    })
    await expect(client.getGoodsNomenclatureCodes(1, 'EN')).rejects.toMatchObject({
      name: 'IsztarError',
      status: 500,
    })
  })
})

describe('IsztarClient.resolveDate (deterministic now)', () => {
  it('uses the injected now() clock in UTC YYYY-MM-DD format', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ body: SECTION_I_FIXTURE }))
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => new Date('2026-04-11T00:00:00Z'),
    })
    await client.getGoodsNomenclatureCodes(1, 'EN')
    const url = String((fetchImpl.mock.calls as unknown as Array<[string]>)[0][0])
    expect(url).toContain('date=2026-04-11')
  })
})

describe('flattenNomenclatureTree', () => {
  const miniTree: IsztarNomenclatureNode = {
    description: 'Chapter 01 - Live animals',
    subgroup: [
      {
        code: '0101',
        description: 'Live horses',
        subgroup: [
          { code: '0101210000', description: '- Pure-bred breeding animals' },
          { code: '0101291000', description: '- - For slaughter' },
        ],
      },
      {
        code: '0102000000',
        description: 'Live bovine animals',
      },
    ],
  }

  it('emits entries for every coded node with correct path/chapter/heading', () => {
    const entries = flattenNomenclatureTree(miniTree)
    expect(entries).toHaveLength(4)

    const heading = entries.find((e) => e.rawCode === '0101')
    expect(heading).toBeDefined()
    expect(heading?.code).toBe('0101000000')
    expect(heading?.chapter).toBe('01')
    expect(heading?.heading).toBe('0101')
    expect(heading?.path).toEqual(['Chapter 01 - Live animals', 'Live horses'])

    const purebred = entries.find((e) => e.rawCode === '0101210000')
    expect(purebred).toBeDefined()
    expect(purebred?.chapter).toBe('01')
    expect(purebred?.heading).toBe('0101')
    expect(purebred?.path).toEqual([
      'Chapter 01 - Live animals',
      'Live horses',
      '- Pure-bred breeding animals',
    ])

    const bovine = entries.find((e) => e.rawCode === '0102000000')
    expect(bovine?.chapter).toBe('01')
    expect(bovine?.heading).toBe('0102')
  })

  it('skips intermediates when leavesOnly is true', () => {
    const entries = flattenNomenclatureTree(miniTree, { leavesOnly: true })
    const rawCodes = entries.map((e) => e.rawCode).sort()
    expect(rawCodes).toEqual(['0101210000', '0101291000', '0102000000'])
  })

  it('filters by headingPrefix', () => {
    const entries = flattenNomenclatureTree(miniTree, { headingPrefix: '0101' })
    for (const e of entries) {
      expect(e.heading).toBe('0101')
    }
    expect(entries.length).toBe(3) // 0101, 0101210000, 0101291000
  })
})

describe('IsztarClient.iterateGoodsNomenclaturePages', () => {
  it('yields pages until it hits an empty subgroup', async () => {
    const pages: IsztarCodesResponse[] = [
      { description: 'Section I', subgroup: [{ description: 'A' }] },
      { description: 'Section II', subgroup: [{ description: 'B' }] },
      { description: 'Section III', subgroup: [{ description: 'C' }] },
      { description: 'Section IV (empty)', subgroup: [] },
    ]
    const fetchImpl = vi.fn(async (url: string) => {
      const match = url.match(/page=(\d+)/)
      const page = match ? Number(match[1]) : 1
      return jsonResponse({ body: pages[page - 1] ?? { description: 'x', subgroup: [] } })
    })
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: FIXED_NOW,
    })
    const collected: number[] = []
    for await (const { page } of client.iterateGoodsNomenclaturePages('EN')) {
      collected.push(page)
    }
    expect(collected).toEqual([1, 2, 3])
  })

  it('stops cleanly when a page returns a 404 IsztarError', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      const match = url.match(/page=(\d+)/)
      const page = match ? Number(match[1]) : 1
      if (page === 2) return jsonResponse({ ok: false, status: 404, body: 'not found' })
      return jsonResponse({
        body: { description: `Section ${page}`, subgroup: [{ description: 'x' }] },
      })
    })
    const client = new IsztarClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: FIXED_NOW,
    })
    const collected: number[] = []
    for await (const { page } of client.iterateGoodsNomenclaturePages('EN')) {
      collected.push(page)
    }
    expect(collected).toEqual([1])
  })
})
