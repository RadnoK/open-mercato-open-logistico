/**
 * Unit tests for src/lib/ai-provider.ts.
 *
 * Hermetic — no network calls. Verifies env resolution, guard behavior, and
 * that the embedding model constructor produces an object with the expected
 * shape.
 */

import { describe, it, expect, afterEach, vi } from 'vitest'

describe('ai-provider: chat layer', () => {
  const ORIGINAL_ENV = { ...process.env }

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
    vi.resetModules()
  })

  it('assertChatConfigured throws when OPENROUTER_API_KEY is not set', async () => {
    delete process.env.OPENROUTER_API_KEY
    const { assertChatConfigured } = await import('../ai-provider')
    expect(() => assertChatConfigured()).toThrow(/OPENROUTER_API_KEY/)
  })

  it('assertChatConfigured is a no-op when OPENROUTER_API_KEY is set', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-test'
    const { assertChatConfigured } = await import('../ai-provider')
    expect(() => assertChatConfigured()).not.toThrow()
  })

  it('getChatModel defaults to openai/gpt-4.1', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-test'
    delete process.env.OPENROUTER_MODEL
    const { getChatModel } = await import('../ai-provider')
    const model = getChatModel()
    expect(model.modelId).toBe('openai/gpt-4.1')
  })

  it('getChatModel honours OPENROUTER_MODEL override', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-test'
    process.env.OPENROUTER_MODEL = 'anthropic/claude-sonnet-4.6'
    const { getChatModel } = await import('../ai-provider')
    const model = getChatModel()
    expect(model.modelId).toBe('anthropic/claude-sonnet-4.6')
  })

  it('getClassificationModel / getParsingModel / getRerankingModel default to the main model', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-test'
    delete process.env.OPENROUTER_MODEL
    delete process.env.OPENROUTER_CLASSIFICATION_MODEL
    delete process.env.OPENROUTER_PARSING_MODEL
    delete process.env.OPENROUTER_RERANKING_MODEL
    const mod = await import('../ai-provider')
    expect(mod.getClassificationModel().modelId).toBe('openai/gpt-4.1')
    expect(mod.getParsingModel().modelId).toBe('openai/gpt-4.1')
    expect(mod.getRerankingModel().modelId).toBe('openai/gpt-4.1')
  })

  it('getClassificationModel honours its own override independently', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-test'
    process.env.OPENROUTER_MODEL = 'openai/gpt-4.1'
    process.env.OPENROUTER_CLASSIFICATION_MODEL = 'openai/gpt-4.1-mini'
    const { getClassificationModel, getParsingModel } = await import('../ai-provider')
    expect(getClassificationModel().modelId).toBe('openai/gpt-4.1-mini')
    expect(getParsingModel().modelId).toBe('openai/gpt-4.1') // untouched
  })
})

describe('ai-provider: embedding layer', () => {
  const ORIGINAL_ENV = { ...process.env }

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
    vi.resetModules()
  })

  it('getEmbeddingConfig throws when EMBEDDING_BASE_URL is missing', async () => {
    delete process.env.EMBEDDING_BASE_URL
    process.env.EMBEDDING_API_KEY = 'k'
    const { getEmbeddingConfig } = await import('../ai-provider')
    expect(() => getEmbeddingConfig()).toThrow(/Embedding provider is not configured/)
  })

  it('getEmbeddingConfig throws when EMBEDDING_API_KEY is missing', async () => {
    process.env.EMBEDDING_BASE_URL = 'https://api.openai.com/v1'
    delete process.env.EMBEDDING_API_KEY
    const { getEmbeddingConfig } = await import('../ai-provider')
    expect(() => getEmbeddingConfig()).toThrow(/Embedding provider is not configured/)
  })

  it('getEmbeddingConfig returns resolved config with default model', async () => {
    process.env.EMBEDDING_BASE_URL = 'https://api.openai.com/v1'
    process.env.EMBEDDING_API_KEY = 'sk-test'
    delete process.env.EMBEDDING_MODEL
    const { getEmbeddingConfig } = await import('../ai-provider')
    expect(getEmbeddingConfig()).toEqual({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'text-embedding-3-small',
    })
  })

  it('getEmbeddingConfig honours EMBEDDING_MODEL override', async () => {
    process.env.EMBEDDING_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai'
    process.env.EMBEDDING_API_KEY = 'google-key'
    process.env.EMBEDDING_MODEL = 'text-embedding-004'
    const { getEmbeddingConfig } = await import('../ai-provider')
    expect(getEmbeddingConfig().model).toBe('text-embedding-004')
  })

  it('getEmbeddingModel returns a constructed model object', async () => {
    process.env.EMBEDDING_BASE_URL = 'https://api.openai.com/v1'
    process.env.EMBEDDING_API_KEY = 'sk-test'
    const { getEmbeddingModel } = await import('../ai-provider')
    const model = getEmbeddingModel()
    expect(model).toBeDefined()
    expect(typeof model).toBe('object')
    expect(model.modelId).toBe('text-embedding-3-small')
  })
})
