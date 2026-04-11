/**
 * Embedding provider for the customs_clearance HS code vector index.
 *
 * Thin wrapper around `embedTexts` (openai SDK) using the OpenAI-compatible
 * embedder configured in `src/lib/ai-provider.ts`. OpenRouter is NOT used for
 * embeddings — customs_clearance points `EMBEDDING_BASE_URL` directly at the
 * embedding provider of choice (OpenAI, Google OpenAI-compat, Voyage, etc.).
 *
 * Target dimensionality is 768. Providers returning larger vectors are
 * truncated on write so the vector column shape stays stable regardless of
 * which provider the host env picks.
 */

import { getEmbeddingConfig, getEmbeddingModel } from '../../../lib/ai-provider'
import { embedTexts } from '../../../lib/ai/embeddings'

export const EMBEDDING_DIMENSIONS = 768
export const EMBEDDING_BATCH_SIZE = 96

export interface EmbedBatchOptions {
  /** Optional override for unit tests. */
  embedFn?: (texts: string[]) => Promise<number[][]>
}

export interface EmbedBatchResult {
  embeddings: number[][]
  model: string
}

function truncate(vector: number[]): number[] {
  if (vector.length === EMBEDDING_DIMENSIONS) return vector
  if (vector.length < EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Embedding provider returned ${vector.length} dimensions, expected at least ${EMBEDDING_DIMENSIONS}. ` +
        'Set EMBEDDING_MODEL to a model that produces 768+ dimensional vectors.',
    )
  }
  return vector.slice(0, EMBEDDING_DIMENSIONS)
}

/**
 * Embed a batch of texts and return one vector per input. Splits inputs
 * larger than `EMBEDDING_BATCH_SIZE` into sequential sub-batches so the
 * caller can pass arbitrarily large arrays without worrying about provider
 * payload limits.
 */
export async function embedBatch(
  texts: string[],
  options: EmbedBatchOptions = {},
): Promise<EmbedBatchResult> {
  if (texts.length === 0) {
    return { embeddings: [], model: options.embedFn ? 'fake' : getEmbeddingConfig().model }
  }

  const out: number[][] = []
  const runEmbed =
    options.embedFn ??
    (async (chunk: string[]) => {
      const result = await embedTexts(getEmbeddingModel(), chunk)
      return result.embeddings
    })

  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const chunk = texts.slice(i, i + EMBEDDING_BATCH_SIZE)
    const embeddings = await runEmbed(chunk)
    if (embeddings.length !== chunk.length) {
      throw new Error(
        `Embedding provider returned ${embeddings.length} vectors for ${chunk.length} inputs`,
      )
    }
    for (const vec of embeddings) out.push(truncate(vec))
  }

  const model = options.embedFn ? 'fake' : getEmbeddingConfig().model
  return { embeddings: out, model }
}
