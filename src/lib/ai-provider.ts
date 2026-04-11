/**
 * Unified AI provider layer for the customs_clearance pipeline.
 *
 * Goal: no hard coupling to any specific AI vendor. Chat and embeddings are
 * configured via environment variables and can be swapped without touching
 * call sites. Built on the official `openai` npm SDK, which is wire-compatible
 * with OpenRouter and any other OpenAI-API-compatible endpoint.
 *
 * ┌────────────────┬─────────────────────────────────────────────────────────┐
 * │ Layer          │ Mechanism                                                │
 * ├────────────────┼─────────────────────────────────────────────────────────┤
 * │ Chat           │ `openai` SDK → OpenRouter (OpenAI-compatible)            │
 * │ Embeddings     │ `openai` SDK → provider of choice (OpenAI/Google/Voyage) │
 * └────────────────┴─────────────────────────────────────────────────────────┘
 *
 * Environment variables
 * ---------------------
 * Chat (OpenRouter):
 *   OPENROUTER_API_KEY               Required. Your OpenRouter API key.
 *   OPENROUTER_MODEL                 Optional override, e.g. 'anthropic/claude-sonnet-4.6'.
 *                                    Default: 'openai/gpt-4.1'.
 *   OPENROUTER_CLASSIFICATION_MODEL  Optional. Per-task override for classification.
 *   OPENROUTER_PARSING_MODEL         Optional. Per-task override for parsing.
 *   OPENROUTER_RERANKING_MODEL       Optional. Per-task override for HS code reranking.
 *   OPENROUTER_MATCHING_MODEL        Optional. Per-task override for item matching.
 *
 * Embeddings (OpenAI-compatible endpoint):
 *   EMBEDDING_BASE_URL   Required. E.g.
 *                          - 'https://api.openai.com/v1'
 *                          - 'https://generativelanguage.googleapis.com/v1beta/openai'
 *                          - 'https://api.voyageai.com/v1'
 *   EMBEDDING_API_KEY    Required. Provider-specific API key.
 *   EMBEDDING_MODEL      Optional override. Default: 'text-embedding-3-small'.
 */

import OpenAI from 'openai'

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

/**
 * Opaque handle that pairs a configured `OpenAI` client with a model id. Pass
 * to `generateStructured` / `embedTexts` helpers. Kept as a plain object (not
 * a class) so tests can construct fakes without needing the real SDK.
 */
export interface ChatModelRef {
  client: OpenAI
  model: string
}

export interface EmbeddingModelRef {
  client: OpenAI
  model: string
}

// ---------------------------------------------------------------------------
// Chat layer — OpenRouter
// ---------------------------------------------------------------------------

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'
const DEFAULT_MODEL = 'openai/gpt-4.1'

function requireOpenRouterKey(): string {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    throw new Error('No AI provider configured. Set OPENROUTER_API_KEY.')
  }
  return apiKey
}

function openRouterClient(): OpenAI {
  return new OpenAI({ baseURL: OPENROUTER_BASE_URL, apiKey: requireOpenRouterKey() })
}

/**
 * Fails early when the chat provider is not configured. Call at boundary code
 * (API routes, workers) to get a readable error instead of an obscure auth
 * failure deep in the pipeline.
 */
export function assertChatConfigured(): void {
  requireOpenRouterKey()
}

function chatRef(modelEnv: string | undefined): ChatModelRef {
  const model = modelEnv || process.env.OPENROUTER_MODEL || DEFAULT_MODEL
  return { client: openRouterClient(), model }
}

/** Default chat model. Used by `generateText`-like helpers. */
export function getChatModel(): ChatModelRef {
  return chatRef(undefined)
}

/** Document-type classification (B/L vs Invoice vs Packing List). */
export function getClassificationModel(): ChatModelRef {
  return chatRef(process.env.OPENROUTER_CLASSIFICATION_MODEL)
}

/** Structured document extraction (B/L, Invoice, Packing List). */
export function getParsingModel(): ChatModelRef {
  return chatRef(process.env.OPENROUTER_PARSING_MODEL)
}

/** HS code candidate re-ranking. */
export function getRerankingModel(): ChatModelRef {
  return chatRef(process.env.OPENROUTER_RERANKING_MODEL)
}

/** Cross-document item matching (OPE-98). */
export function getMatchingModel(): ChatModelRef {
  return chatRef(process.env.OPENROUTER_MATCHING_MODEL)
}

/**
 * Returns the list of models for OCR (primary + fallback).
 * Used with `OcrService` from `@/lib/ocr`.
 */
export function getOcrModels(): string[] {
  const primary =
    process.env.OPENROUTER_OCR_MODEL ||
    'openai/gpt-4o'
  const fallback =
    process.env.OPENROUTER_OCR_FALLBACK_MODEL ||
    'google/gemini-2.5-flash'
  return primary === fallback ? [primary] : [primary, fallback]
}

// ---------------------------------------------------------------------------
// Embedding layer — OpenAI-compatible endpoint
// ---------------------------------------------------------------------------

const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small'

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

export function getEmbeddingModel(): EmbeddingModelRef {
  const { baseUrl, apiKey, model } = getEmbeddingConfig()
  return { client: new OpenAI({ baseURL: baseUrl, apiKey }), model }
}
