/**
 * Thin embedding helper over the `openai` SDK. Replaces the Vercel AI SDK's
 * `embedMany` — same ergonomics, no `ai` / `@ai-sdk/*` dependency. Works with
 * any OpenAI-API-compatible embeddings endpoint (OpenAI, Google OpenAI-compat,
 * Voyage, Mistral, etc.) via `EMBEDDING_BASE_URL`.
 */

import type { EmbeddingModelRef } from '../ai-provider'

export interface EmbedTextsResult {
  embeddings: number[][]
  model: string
}

/**
 * Batch-embed a list of texts. The caller is responsible for chunking to fit
 * provider payload limits — this helper sends everything in a single request.
 * Returns vectors in the same order as the input.
 */
export async function embedTexts(
  model: EmbeddingModelRef,
  texts: string[],
): Promise<EmbedTextsResult> {
  if (texts.length === 0) {
    return { embeddings: [], model: model.model }
  }

  const response = await model.client.embeddings.create({
    model: model.model,
    input: texts,
  })

  if (response.data.length !== texts.length) {
    throw new Error(
      `embedTexts: provider returned ${response.data.length} vectors for ${texts.length} inputs`,
    )
  }

  return {
    embeddings: response.data.map((d) => d.embedding),
    model: model.model,
  }
}
