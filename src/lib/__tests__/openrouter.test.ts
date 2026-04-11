/**
 * Unit tests for src/lib/openrouter.ts.
 *
 * Hermetic — no network calls. Only verifies the provider construction,
 * env-var resolution, and the `assertOpenRouterConfigured()` guard.
 */

describe('openrouter provider', () => {
  const ORIGINAL_ENV = { ...process.env }

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
    jest.resetModules()
  })

  it('assertOpenRouterConfigured throws when OPENROUTER_API_KEY is missing', async () => {
    delete process.env.OPENROUTER_API_KEY
    const { assertOpenRouterConfigured } = await import('../openrouter')
    expect(() => assertOpenRouterConfigured()).toThrow(/OPENROUTER_API_KEY is not set/)
  })

  it('assertOpenRouterConfigured is a no-op when the key is set', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    const { assertOpenRouterConfigured } = await import('../openrouter')
    expect(() => assertOpenRouterConfigured()).not.toThrow()
  })

  it('getOpenRouterModelId falls back to google/gemini-2.5-flash by default', async () => {
    delete process.env.OPENROUTER_MODEL
    const { getOpenRouterModelId } = await import('../openrouter')
    expect(getOpenRouterModelId()).toBe('google/gemini-2.5-flash')
  })

  it('getOpenRouterModelId honours OPENROUTER_MODEL when set', async () => {
    process.env.OPENROUTER_MODEL = 'google/gemini-2.0-flash-001'
    const { getOpenRouterModelId } = await import('../openrouter')
    expect(getOpenRouterModelId()).toBe('google/gemini-2.0-flash-001')
  })

  it('createOpenRouterProvider returns a callable provider', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    const { createOpenRouterProvider } = await import('../openrouter')
    const provider = createOpenRouterProvider()
    expect(typeof provider).toBe('function')
    // `@ai-sdk/openai` providers are also indexable as objects. Calling them
    // with a model ID returns a LanguageModel — we don't actually invoke it
    // here (would need a real HTTP call); just assert we get a non-null value
    // with the expected shape.
    const model = provider('google/gemini-2.5-flash')
    expect(model).toBeDefined()
    expect(typeof model).toBe('object')
  })

  it('getParsingModel / getClassificationModel / getRerankingModel all return model instances', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    const mod = await import('../openrouter')
    expect(mod.getParsingModel()).toBeDefined()
    expect(mod.getClassificationModel()).toBeDefined()
    expect(mod.getRerankingModel()).toBeDefined()
  })
})
