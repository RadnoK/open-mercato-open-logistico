/**
 * OpenRouter provider for AI SDK v6.
 *
 * OpenRouter exposes an OpenAI-compatible `/v1/chat/completions` endpoint, so
 * we wire it up via `@ai-sdk/openai` with a custom `baseURL`. This file lives
 * in `src/lib/` (not a module) because multiple modules may want to share the
 * same OpenRouter provider — document classification + extraction + HS code
 * reranking in the customs_clearance module today, and possibly other chat
 * features later.
 *
 * IMPORTANT: OpenRouter serves ONLY chat completions. It does NOT serve
 * embeddings (empirically verified against /api/v1/models — 350 models, zero
 * with embed modality, and /v1/embeddings returns 401 → upstream error).
 * Embedding pipelines must route through a dedicated provider.
 */

import { createOpenAI, type OpenAIProvider } from '@ai-sdk/openai'

/**
 * Default chat model ID used by every helper below. Must be a real model ID
 * in OpenRouter's catalog — check with `curl https://openrouter.ai/api/v1/models`
 * before changing.
 *
 * `google/gemini-2.5-flash` is the cheapest production-grade Flash on the
 * platform at the time of writing (verified in the catalog). Earlier versions
 * of this file used `gemini-2.5-flash-preview`, which does not exist — every
 * call would fail at runtime.
 */
const DEFAULT_MODEL = 'google/gemini-2.5-flash'

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'

/**
 * Throws a clear error if `OPENROUTER_API_KEY` is not set. Call this at the
 * boundary (API route, worker entry point) to fail early with a readable
 * message instead of bubbling an obscure auth error from the AI SDK.
 */
export function assertOpenRouterConfigured(): void {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error(
      'OPENROUTER_API_KEY is not set. Get a key at https://openrouter.ai/keys and add it to your environment.',
    )
  }
}

/**
 * Returns a configured OpenRouter provider. Shared headers identify the app
 * to OpenRouter for rate limiting and analytics — both are optional but
 * recommended by OpenRouter's docs.
 *
 * The returned provider is a function you can call with a model ID, matching
 * the `@ai-sdk/openai` surface:
 *
 *   const provider = createOpenRouterProvider()
 *   const model = provider('google/gemini-2.5-flash')
 */
export function createOpenRouterProvider(): OpenAIProvider {
  return createOpenAI({
    baseURL: OPENROUTER_BASE_URL,
    apiKey: process.env.OPENROUTER_API_KEY,
    headers: {
      'HTTP-Referer': 'https://github.com/RadnoK/open-mercato-open-logistico',
      'X-Title': 'open-mercato customs_clearance',
    },
  })
}

/**
 * Resolves the effective model ID from the environment, falling back to
 * `DEFAULT_MODEL`. Exposed so consumers and tests can inspect the same
 * resolution logic without re-reading `process.env`.
 */
export function getOpenRouterModelId(): string {
  return process.env.OPENROUTER_MODEL || DEFAULT_MODEL
}

/**
 * Returns the model instance used for structured document extraction (Bill
 * of Lading, Commercial Invoice, Packing List). The caller then passes it to
 * `generateText({ model, output: Output.object({ schema }) })`.
 */
export function getParsingModel() {
  return createOpenRouterProvider()(getOpenRouterModelId())
}

/**
 * Returns the model instance used for document-type classification — deciding
 * whether an uploaded attachment is a bill of lading, a commercial invoice,
 * or a packing list. Same underlying Flash model as the parser today; kept as
 * a separate export so the provider can be swapped later without touching
 * the classifier's call site.
 */
export function getClassificationModel() {
  return createOpenRouterProvider()(getOpenRouterModelId())
}

/**
 * Returns the model instance used for HS code candidate re-ranking (OPE-68).
 * Same underlying Flash model as the parser today; separate export for the
 * same forward-compat reason as `getClassificationModel`.
 */
export function getRerankingModel() {
  return createOpenRouterProvider()(getOpenRouterModelId())
}
