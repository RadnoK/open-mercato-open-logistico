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
 * │ Chat           │ @ai-sdk/openai via OpenRouter (OpenAI-compatible)        │
 * │ Embeddings     │ @ai-sdk/openai with a custom baseURL (OpenAI-compatible) │
 * └────────────────┴─────────────────────────────────────────────────────────┘
 *
 * OpenRouter provides a single API key to access models from multiple
 * providers (OpenAI, Anthropic, Google, etc.) via an OpenAI-compatible
 * endpoint. Model IDs use the `provider/model` format.
 *
 * Environment variables
 * ---------------------
 * Chat (OpenRouter):
 *   OPENROUTER_API_KEY             Required. Your OpenRouter API key.
 *   OPENROUTER_MODEL               Optional override, e.g. 'anthropic/claude-sonnet-4.6'.
 *                                   Default: 'openai/gpt-4.1'.
 *   OPENROUTER_CLASSIFICATION_MODEL  Optional. Separate model for document classification.
 *   OPENROUTER_PARSING_MODEL         Optional. Separate model for document parsing.
 *   OPENROUTER_RERANKING_MODEL       Optional. Separate model for HS code re-ranking.
 *
 * Embeddings (OpenAI-compatible endpoint):
 *   EMBEDDING_BASE_URL   Required. E.g.
 *                          - 'https://api.openai.com/v1' (OpenAI native)
 *                          - 'https://generativelanguage.googleapis.com/v1beta/openai' (Google)
 *                          - 'https://api.voyageai.com/v1' (Voyage)
 *                          - 'https://api.mistral.ai/v1' (Mistral)
 *   EMBEDDING_API_KEY    Required. Provider-specific API key.
 *   EMBEDDING_MODEL      Optional override. Default: 'text-embedding-3-small'.
 */

import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'

type EmbeddingModel = ReturnType<ReturnType<typeof createOpenAI>['textEmbeddingModel']>

// ---------------------------------------------------------------------------
// Chat layer — OpenRouter
// ---------------------------------------------------------------------------

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'
const DEFAULT_OPENROUTER_MODEL = 'openai/gpt-4.1'
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini'

/**
 * Returns true when running locally with a direct OpenAI key (no OpenRouter).
 */
function useDirectOpenAI(): boolean {
  return !process.env.OPENROUTER_API_KEY && !!process.env.OPENAI_API_KEY
}

/**
 * Lazily creates the AI provider (OpenRouter or direct OpenAI).
 */
function getProvider() {
  if (useDirectOpenAI()) {
    return createOpenAI({ apiKey: process.env.OPENAI_API_KEY! })
  }
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    throw new Error(
      'No AI provider configured. Set OPENROUTER_API_KEY or OPENAI_API_KEY.',
    )
  }
  return createOpenAI({ baseURL: OPENROUTER_BASE_URL, apiKey })
}

function getDefaultModel(): string {
  return useDirectOpenAI() ? DEFAULT_OPENAI_MODEL : DEFAULT_OPENROUTER_MODEL
}

/**
 * Fails early when no AI provider is configured.
 */
export function assertChatConfigured(): void {
  if (!process.env.OPENROUTER_API_KEY && !process.env.OPENAI_API_KEY) {
    throw new Error(
      'No AI provider configured. Set OPENROUTER_API_KEY or OPENAI_API_KEY.',
    )
  }
}

/**
 * Returns the configured chat model for `generateText`/`streamText`.
 *
 * Usage:
 *
 *   import { generateText } from 'ai'
 *   import { getChatModel } from '@/lib/ai-provider'
 *
 *   const result = await generateText({
 *     model: getChatModel(),
 *     prompt: '...',
 *   })
 */
export function getChatModel(): LanguageModel {
  const modelId = process.env.OPENROUTER_MODEL || getDefaultModel()
  return getProvider()(modelId)
}

/**
 * Model for document-type classification (B/L vs Invoice vs Packing List).
 * Falls back to the main chat model when no override is set.
 */
export function getClassificationModel(): LanguageModel {
  const modelId =
    process.env.OPENROUTER_CLASSIFICATION_MODEL ||
    process.env.OPENROUTER_MODEL ||
    getDefaultModel()
  return getProvider()(modelId)
}

/**
 * Model for structured document extraction (B/L, Invoice, Packing List).
 */
export function getParsingModel(): LanguageModel {
  const modelId =
    process.env.OPENROUTER_PARSING_MODEL ||
    process.env.OPENROUTER_MODEL ||
    getDefaultModel()
  return getProvider()(modelId)
}

/**
 * Model for HS code candidate re-ranking.
 */
export function getRerankingModel(): LanguageModel {
  const modelId =
    process.env.OPENROUTER_RERANKING_MODEL ||
    process.env.OPENROUTER_MODEL ||
    getDefaultModel()
  return getProvider()(modelId)
}

/**
 * Alias for cross-document item matching (OPE-98).
 */
export function getMatchingModel(): LanguageModel {
  const modelId =
    process.env.OPENROUTER_MATCHING_MODEL ||
    process.env.OPENROUTER_MODEL ||
    getDefaultModel()
  return getProvider()(modelId)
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
