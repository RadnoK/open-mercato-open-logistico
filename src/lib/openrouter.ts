import { createOpenAI } from '@ai-sdk/openai'

const DEFAULT_MODEL = 'google/gemini-2.5-flash-preview'

export function createOpenRouterProvider() {
  return createOpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY,
  })
}

export function getParsingModel() {
  const provider = createOpenRouterProvider()
  const modelId = process.env.OPENROUTER_MODEL || DEFAULT_MODEL
  return provider(modelId)
}
