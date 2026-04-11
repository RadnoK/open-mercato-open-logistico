/**
 * Unit tests for src/lib/ai-provider.ts.
 *
 * Hermetic — no network calls. Verifies env resolution, guard behavior, and
 * that the embedding model constructor produces an object with the expected
 * shape.
 */

describe('ai-provider: chat layer', () => {
  const ORIGINAL_ENV = { ...process.env }

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
    jest.resetModules()
  })

  it('assertChatConfigured throws when neither AI_GATEWAY_API_KEY nor VERCEL_OIDC_TOKEN is set', async () => {
    delete process.env.AI_GATEWAY_API_KEY
    delete process.env.VERCEL_OIDC_TOKEN
    const { assertChatConfigured } = await import('../ai-provider')
    expect(() => assertChatConfigured()).toThrow(/AI Gateway is not configured/)
  })

  it('assertChatConfigured is a no-op when AI_GATEWAY_API_KEY is set', async () => {
    process.env.AI_GATEWAY_API_KEY = 'test-gateway-key'
    delete process.env.VERCEL_OIDC_TOKEN
    const { assertChatConfigured } = await import('../ai-provider')
    expect(() => assertChatConfigured()).not.toThrow()
  })

  it('assertChatConfigured is a no-op when VERCEL_OIDC_TOKEN is set (OIDC path)', async () => {
    delete process.env.AI_GATEWAY_API_KEY
    process.env.VERCEL_OIDC_TOKEN = 'oidc-token'
    const { assertChatConfigured } = await import('../ai-provider')
    expect(() => assertChatConfigured()).not.toThrow()
  })

  it('getChatModelId defaults to openai/gpt-5.4', async () => {
    delete process.env.AI_GATEWAY_MODEL
    const { getChatModelId } = await import('../ai-provider')
    expect(getChatModelId()).toBe('openai/gpt-5.4')
  })

  it('getChatModelId honours AI_GATEWAY_MODEL override', async () => {
    process.env.AI_GATEWAY_MODEL = 'anthropic/claude-sonnet-4.6'
    const { getChatModelId } = await import('../ai-provider')
    expect(getChatModelId()).toBe('anthropic/claude-sonnet-4.6')
  })

  it('getClassificationModelId / getParsingModelId / getRerankingModelId default to the main model', async () => {
    delete process.env.AI_GATEWAY_MODEL
    delete process.env.AI_GATEWAY_CLASSIFICATION_MODEL
    delete process.env.AI_GATEWAY_PARSING_MODEL
    delete process.env.AI_GATEWAY_RERANKING_MODEL
    const mod = await import('../ai-provider')
    expect(mod.getClassificationModelId()).toBe('openai/gpt-5.4')
    expect(mod.getParsingModelId()).toBe('openai/gpt-5.4')
    expect(mod.getRerankingModelId()).toBe('openai/gpt-5.4')
  })

  it('getClassificationModelId honours its own override independently', async () => {
    process.env.AI_GATEWAY_MODEL = 'openai/gpt-5.4'
    process.env.AI_GATEWAY_CLASSIFICATION_MODEL = 'openai/gpt-5.4-mini'
    const { getClassificationModelId, getParsingModelId } = await import('../ai-provider')
    expect(getClassificationModelId()).toBe('openai/gpt-5.4-mini')
    expect(getParsingModelId()).toBe('openai/gpt-5.4') // untouched
  })
})

describe('ai-provider: embedding layer', () => {
  const ORIGINAL_ENV = { ...process.env }

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
    jest.resetModules()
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
    // The AI SDK embedding model exposes a `modelId` and `specificationVersion`
    // surface — assert we got something that looks like one without calling it
    // (would need a real HTTP round-trip).
    expect((model as { modelId?: string }).modelId).toBe('text-embedding-3-small')
  })
})
