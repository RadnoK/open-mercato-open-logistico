/**
 * ISZTAR4 REST API client — thin wrapper around Poland's public tariff API.
 * See `.ai/prd/isztar4-api.md` for the full API contract.
 */

export type IsztarLanguage = 'EN' | 'PL' | 'FR' | 'DE'

export interface IsztarNomenclatureNode {
  code?: string
  description: string
  subgroup?: IsztarNomenclatureNode[]
}

export type IsztarCodesResponse = IsztarNomenclatureNode

export interface IsztarFootnote {
  code: string
  description: string
}

export interface IsztarRegulationRef {
  abbreviation?: string
  code?: string
  link?: string
}

export interface IsztarCountryRef {
  code: string
  description: string
  group: boolean
}

export interface IsztarMeasureCondition {
  code: string
  description: string
  action?: string
}

export interface IsztarMeasureAdditionalInfo {
  code: string
  description: string
}

export interface IsztarMeasureConditions {
  conditions?: IsztarMeasureCondition[]
  additionalInformations?: IsztarMeasureAdditionalInfo[]
}

export interface IsztarTariffMeasure {
  country: IsztarCountryRef
  excludedCountries?: IsztarCountryRef[]
  description: string
  dutyAmount?: string
  dutyAmountWithCodes?: string
  footnotes?: IsztarFootnote[]
  regulation?: IsztarRegulationRef
  measureConditions?: IsztarMeasureConditions
}

export interface IsztarNonTariffMeasure {
  country: IsztarCountryRef
  excludedCountries?: IsztarCountryRef[]
  description: string
  footnotes?: IsztarFootnote[]
  regulation?: IsztarRegulationRef
  measureConditions?: IsztarMeasureConditions
}

export interface IsztarNomenclatureHeader {
  code: string
  description: string
  footnotes?: IsztarFootnote[]
  groups?: Array<{ code: string }>
  supplementaryUnit?: string
}

export interface IsztarMeasuresResponse {
  nomenclature: IsztarNomenclatureHeader
  tariffMeasures?: IsztarTariffMeasure[]
  nonTariffMeasures?: IsztarNonTariffMeasure[]
}

export interface IsztarCache {
  get<T = unknown>(key: string): Promise<T | null | undefined>
  set(key: string, value: unknown, options?: { tags?: string[] }): Promise<void>
}

export interface IsztarClientOptions {
  baseUrl?: string
  timeoutMs?: number
  cache?: IsztarCache
  tenantId?: string
  fetchImpl?: typeof fetch
  now?: () => Date
}

export class IsztarError extends Error {
  readonly endpoint: string
  readonly status?: number
  readonly cause?: unknown

  constructor(message: string, endpoint: string, status?: number, cause?: unknown) {
    super(message)
    this.name = 'IsztarError'
    this.endpoint = endpoint
    this.status = status
    this.cause = cause
  }
}

/**
 * Normalise a nomenclature code to the 10-digit form expected by the
 * `/goods-nomenclature/measures` endpoint. Strips any non-digit characters
 * and right-pads with zeros. Throws `IsztarError` when the input is empty
 * or has more than 10 digits.
 */
export function padNomenclatureCode(code: string): string {
  const digits = (code ?? '').replace(/\D+/g, '')
  if (digits.length === 0) {
    throw new IsztarError(
      `padNomenclatureCode: empty or non-digit input "${code}"`,
      'padNomenclatureCode',
    )
  }
  if (digits.length > 10) {
    throw new IsztarError(
      `padNomenclatureCode: input "${code}" has ${digits.length} digits, maximum is 10`,
      'padNomenclatureCode',
    )
  }
  return digits.padEnd(10, '0')
}

export interface FlattenedNomenclatureEntry {
  code: string
  rawCode: string
  description: string
  path: string[]
  chapter: string
  heading: string
}

export interface FlattenOptions {
  leavesOnly?: boolean
  headingPrefix?: string
}

/**
 * Walk a nomenclature tree and emit one entry per node that has a `code`.
 * - `path` is the list of ancestor descriptions (root → current node inclusive).
 * - `chapter` is the first 2 digits of the padded code.
 * - `heading` is the first 4 digits.
 * - `leavesOnly: true` skips intermediate (non-leaf) coded nodes.
 * - `headingPrefix` filters emitted entries by prefix match on the 4-digit heading.
 */
export function flattenNomenclatureTree(
  root: IsztarNomenclatureNode,
  opts?: FlattenOptions,
): FlattenedNomenclatureEntry[] {
  const out: FlattenedNomenclatureEntry[] = []
  const leavesOnly = opts?.leavesOnly === true
  const headingPrefix = opts?.headingPrefix

  const walk = (node: IsztarNomenclatureNode, path: string[]): void => {
    const nextPath = node.description ? [...path, node.description] : path
    if (node.code) {
      const padded = padNomenclatureCode(node.code)
      const isLeaf = !node.subgroup || node.subgroup.length === 0
      if (!leavesOnly || isLeaf) {
        const chapter = padded.slice(0, 2)
        const heading = padded.slice(0, 4)
        if (!headingPrefix || heading.startsWith(headingPrefix)) {
          out.push({
            code: padded,
            rawCode: node.code,
            description: node.description,
            path: nextPath,
            chapter,
            heading,
          })
        }
      }
    }
    for (const child of node.subgroup ?? []) walk(child, nextPath)
  }

  walk(root, [])
  return out
}

const DEFAULT_BASE_URL = 'https://ext-isztar4.mf.gov.pl/tariff/rest'
const DEFAULT_TIMEOUT_MS = 15000
const DEFAULT_LANGUAGE: IsztarLanguage = 'EN'
const DEFAULT_MAX_PAGES = 50

export class IsztarClient {
  private readonly options: IsztarClientOptions
  private readonly baseUrl: string
  private readonly timeoutMs: number

  constructor(options: IsztarClientOptions = {}) {
    this.options = options
    this.baseUrl =
      options.baseUrl ?? process.env.ISZTAR4_BASE_URL ?? DEFAULT_BASE_URL
    this.timeoutMs =
      options.timeoutMs ?? (Number(process.env.ISZTAR4_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS)
  }

  /**
   * Fetches a page of the goods nomenclature tree for the given language/date.
   */
  async getGoodsNomenclatureCodes(
    page: number,
    language: IsztarLanguage = DEFAULT_LANGUAGE,
    date?: string,
  ): Promise<IsztarCodesResponse> {
    if (!Number.isInteger(page) || page < 1) {
      throw new IsztarError(
        `page must be a positive integer, got ${page}`,
        'goods-nomenclature/codes',
      )
    }
    const resolvedDate = this.resolveDate(date)
    const key = `isztar4:codes:${language}:${resolvedDate}:${page}`
    return this.cached(key, () =>
      this.request<IsztarCodesResponse>('goods-nomenclature/codes', {
        page: String(page),
        language,
        date: resolvedDate,
      }),
    )
  }

  /**
   * Fetches tariff and non-tariff measures for a nomenclature code.
   * Short codes are right-padded to 10 digits automatically.
   */
  async getMeasures(
    nomenclatureCode: string,
    language: IsztarLanguage = DEFAULT_LANGUAGE,
    date?: string,
  ): Promise<IsztarMeasuresResponse> {
    const padded = padNomenclatureCode(nomenclatureCode)
    const resolvedDate = this.resolveDate(date)
    const key = `isztar4:measures:${language}:${resolvedDate}:${padded}`
    return this.cached(key, () =>
      this.request<IsztarMeasuresResponse>('goods-nomenclature/measures', {
        nomenclatureCode: padded,
        language,
        date: resolvedDate,
      }),
    )
  }

  /**
   * Async generator that walks the goods nomenclature page-by-page.
   * Stops on the first empty page (no `subgroup`) or a 404 response.
   * Used by the vector-index ingest worker (see OPE backlog).
   */
  async *iterateGoodsNomenclaturePages(
    language: IsztarLanguage = DEFAULT_LANGUAGE,
    date?: string,
    maxPages: number = DEFAULT_MAX_PAGES,
  ): AsyncGenerator<{ page: number; tree: IsztarCodesResponse }> {
    for (let page = 1; page <= maxPages; page++) {
      let tree: IsztarCodesResponse
      try {
        tree = await this.getGoodsNomenclatureCodes(page, language, date)
      } catch (err) {
        if (err instanceof IsztarError && err.status === 404) return
        throw err
      }
      if (!tree || !tree.subgroup || tree.subgroup.length === 0) return
      yield { page, tree }
    }
  }

  // ---- internals ----

  private async cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
    const cache = this.options.cache
    if (!cache) return loader()
    const hit = await cache.get<T>(key)
    if (hit != null) return hit
    const fresh = await loader()
    const tags = this.options.tenantId
      ? ['isztar4', `tenant:${this.options.tenantId}`]
      : ['isztar4']
    await cache.set(key, fresh, { tags })
    return fresh
  }

  private resolveDate(date?: string): string {
    if (date) return date
    const d = this.options.now?.() ?? new Date()
    const yyyy = d.getUTCFullYear()
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(d.getUTCDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  private async request<T>(endpoint: string, params: Record<string, string>): Promise<T> {
    const search = new URLSearchParams(params)
    const url = `${this.baseUrl.replace(/\/+$/, '')}/${endpoint}?${search.toString()}`
    const fetchImpl: typeof fetch = this.options.fetchImpl ?? fetch
    const controller = new AbortController()
    const timer: ReturnType<typeof setTimeout> = setTimeout(
      () => controller.abort(),
      this.timeoutMs,
    )
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        // ISZTAR4 rejects a bare `application/json` Accept with HTTP 406 —
        // confirmed April 2026. Sending `application/json, */*` (or just
        // `*/*`) makes the JBoss Web backend happy. Smoke-tested against
        // /goods-nomenclature/codes on 2026-04-11.
        headers: { Accept: 'application/json, */*' },
        signal: controller.signal,
      })
      if (!response.ok) {
        throw new IsztarError(
          `ISZTAR4 ${endpoint} returned ${response.status}`,
          endpoint,
          response.status,
        )
      }
      let json: unknown
      try {
        json = await response.json()
      } catch (jsonErr) {
        throw new IsztarError(
          `ISZTAR4 ${endpoint} returned invalid JSON`,
          endpoint,
          undefined,
          jsonErr,
        )
      }
      return json as T
    } catch (err) {
      if (err instanceof IsztarError) throw err
      if (err instanceof Error && err.name === 'AbortError') {
        throw new IsztarError(
          `ISZTAR4 ${endpoint} timed out after ${this.timeoutMs}ms`,
          endpoint,
          undefined,
          err,
        )
      }
      throw new IsztarError(
        `ISZTAR4 ${endpoint} request failed: ${err instanceof Error ? err.message : String(err)}`,
        endpoint,
        undefined,
        err,
      )
    } finally {
      clearTimeout(timer)
    }
  }
}
