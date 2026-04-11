/**
 * Unified AI provider layer for the customs_clearance pipeline.
 *
 * Goal: no hard coupling to any specific AI vendor in the codebase. Chat and
 * embeddings are configured via environment variables and can be swapped
 * without touching call sites.
 *
 * ┌────────────────┬─────────────────────────────────────────────────────────┐
 * │ Layer          │ Mechanism                                                │
 * ├────────────────┼─────────────────────────────────────────────────────────┤
 * │ Chat           │ Vercel AI Gateway (plain 'provider/model' strings)       │
 * │ Embeddings     │ @ai-sdk/openai with a custom baseURL (OpenAI-compatible) │
 * └────────────────┴─────────────────────────────────────────────────────────┘
 *
 * AI Gateway routes chat requests across providers with failover, cost
 * tracking, and audit logging. AI Gateway does NOT support embeddings at the
 * time of writing (see Vercel docs: "For embeddings, use a direct provider
 * SDK"), so the embedding layer is wired separately through an
 * OpenAI-compatible endpoint — any provider exposing that surface works
 * (OpenAI, Google `v1beta/openai`, Voyage, Mistral, a local embedder, ...).
 *
 * Environment variables
 * ---------------------
 * Chat (AI Gateway):
 *   AI_GATEWAY_API_KEY   Static gateway key. Used for local dev and CI where
 *                        there is no Vercel OIDC token. Preferred for prod
 *                        is `VERCEL_OIDC_TOKEN` provisioned by `vercel env
 *                        pull` — auto-refreshed, no manual rotation. The AI
 *                        SDK resolves `AI_GATEWAY_API_KEY` first, then falls
 *                        back to `VERCEL_OIDC_TOKEN`, so setting both works.
 *   AI_GATEWAY_MODEL     Optional override, e.g. 'anthropic/claude-sonnet-4.6'.
 *                        Default: 'openai/gpt-5.4'.
 *
 * Embeddings (OpenAI-compatible endpoint):
 *   EMBEDDING_BASE_URL   Required. E.g.
 *                          - 'https://api.openai.com/v1' (OpenAI native)
 *                          - 'https://generativelanguage.googleapis.com/v1beta/openai' (Google)
 *                          - 'https://api.voyageai.com/v1' (Voyage)
 *                          - 'https://api.mistral.ai/v1' (Mistral)
 *   EMBEDDING_API_KEY    Required. Provider-specific API key.
 *   EMBEDDING_MODEL      Optional override. Default: 'text-embedding-3-small'.
 *
 * The codebase never imports `@ai-sdk/google`, `@ai-sdk/anthropic`, or any
 * other provider-specific package. All provider choices live in env vars.
 */

import { createOpenAI } from '@ai-sdk/openai'

type EmbeddingModel = ReturnType<ReturnType<typeof createOpenAI>['textEmbeddingModel']>

// ---------------------------------------------------------------------------
// Chat layer — Vercel AI Gateway
// ---------------------------------------------------------------------------

const DEFAULT_CHAT_MODEL = 'openai/gpt-5.4'

/**
 * Fails early when the gateway is not configured. Call at boundary code
 * (API routes, workers) to get a readable error instead of an obscure
 * auth failure from the AI SDK.
 *
 * Deployments on Vercel where `VERCEL_OIDC_TOKEN` is provisioned do NOT need
 * `AI_GATEWAY_API_KEY` — the AI SDK picks up the OIDC token automatically.
 * We only guard the static-key path here.
 */
export function assertChatConfigured(): void {
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    throw new Error(
      'AI Gateway is not configured. Set AI_GATEWAY_API_KEY in the environment, ' +
        'or run this on Vercel where VERCEL_OIDC_TOKEN is provisioned automatically. ' +
        'See https://vercel.com/docs/ai-gateway for setup.',
    )
  }
}

/**
 * Returns the configured chat model identifier for `generateText`/`streamText`.
 *
 * AI SDK v6 routes plain `'provider/model'` strings through AI Gateway
 * automatically when credentials are present — no wrapper package needed.
 *
 * Usage:
 *
 *   import { generateText } from 'ai'
 *   import { getChatModelId } from '@/lib/ai-provider'
 *
 *   const result = await generateText({
 *     model: getChatModelId(),
 *     prompt: '...',
 *   })
 */
export function getChatModelId(): string {
  return process.env.AI_GATEWAY_MODEL || DEFAULT_CHAT_MODEL
}

/**
 * Alias for document-type classification (B/L vs Invoice vs Packing List).
 * Same underlying model as the parser today — separate export so the call
 * site can later swap to a cheaper classifier model without touching the
 * parser's call site.
 */
export function getClassificationModelId(): string {
  return process.env.AI_GATEWAY_CLASSIFICATION_MODEL || getChatModelId()
}

/**
 * Alias for structured document extraction (B/L, Invoice, Packing List).
 */
export function getParsingModelId(): string {
  return process.env.AI_GATEWAY_PARSING_MODEL || getChatModelId()
}

/**
 * Alias for HS code candidate re-ranking (OPE-68).
 */
export function getRerankingModelId(): string {
  return process.env.AI_GATEWAY_RERANKING_MODEL || getChatModelId()
}

/**
 * Alias for cross-document item matching (OPE-98).
 */
export function getMatchingModelId(): string {
  return process.env.AI_GATEWAY_MATCHING_MODEL || getChatModelId()
}

// ---------------------------------------------------------------------------
// Embedding layer — OpenAI-compatible endpoint
// ---------------------------------------------------------------------------

const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small'

/**
 * Resolves the embedding provider configuration from the environment.
 * Throws with a clear message when required variables are missing.
 */
export function getEmbeddingConfig(): { baseUrl: string; apiKey: string; model: string } {
  const baseUrl = process.env.EMBEDDING_BASE_URL
  const apiKey = process.env.EMBEDDING_API_KEY
  if (!baseUrl || !apiKey) {
    throw new Error(
      'Embedding provider is not configured. Set EMBEDDING_BASE_URL and EMBEDDING_API_KEY in ' +
        'the environment. Any OpenAI-compatible embedding endpoint works — see ' +
        'src/lib/ai-provider.ts for examples.',
    )
  }
  return {
    baseUrl,
    apiKey,
    model: process.env.EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
  }
}

/**
 * Returns an embedding model instance suitable for `embed`/`embedMany` from
 * the `ai` SDK. The returned model is backed by `@ai-sdk/openai` pointed at
 * a custom base URL — any provider exposing the OpenAI-compatible embeddings
 * endpoint works.
 *
 * Usage:
 *
 *   import { embedMany } from 'ai'
 *   import { getEmbeddingModel } from '@/lib/ai-provider'
 *
 *   const model = getEmbeddingModel()
 *   const { embeddings } = await embedMany({ model, values: texts })
 */
export function getEmbeddingModel(): EmbeddingModel {
  const { baseUrl, apiKey, model } = getEmbeddingConfig()
  const provider = createOpenAI({ baseURL: baseUrl, apiKey })
  return provider.textEmbeddingModel(model)
}
