/**
 * Thin structured-output helper over the `openai` SDK. Call sites pass a Zod
 * schema; we convert it to JSON Schema, run chat.completions.create with
 * `response_format: { type: 'json_schema', strict: true }`, parse the returned
 * JSON, and validate it back with the same Zod schema so the caller gets a
 * typed, validated object.
 *
 * This replaces the Vercel AI SDK's `generateObject` — same ergonomics, no
 * `ai` / `@ai-sdk/*` dependency. Works with any OpenAI-API-compatible provider
 * that supports `response_format: json_schema`: OpenAI directly, OpenRouter,
 * Fireworks, Together, etc.
 */

import { z, type ZodType } from 'zod'
import type { ChatModelRef } from '../ai-provider'

export interface GenerateStructuredOptions<T> {
  model: ChatModelRef
  schema: ZodType<T>
  /**
   * Schema name surfaced to the model and used in `response_format.json_schema.name`.
   * Must match `^[a-zA-Z0-9_-]+$` per the OpenAI API contract. Defaults to
   * `"structured_output"` when omitted.
   */
  schemaName?: string
  system: string
  prompt: string
  /**
   * Forwarded to `chat.completions.create`. Defaults to `0` so structured
   * extraction is deterministic across retries.
   */
  temperature?: number
  /**
   * Cap on response tokens. Defaults to 4096 — comfortably fits the largest
   * structured outputs used in customs_clearance and avoids OpenRouter 402
   * errors from providers that charge against a worst-case `max_tokens` quote.
   */
  maxOutputTokens?: number
}

export interface GenerateStructuredResult<T> {
  object: T
  /** Raw JSON string returned by the provider, for logging/debugging. */
  raw: string
}

/**
 * Strip top-level JSON Schema metadata the OpenAI `json_schema` response_format
 * shape does not tolerate, and inject `additionalProperties: false` on every
 * object layer. The OpenAI structured-output contract requires `strict: true`
 * plus closed objects.
 */
function normalizeSchema(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('z.toJSONSchema did not return an object')
  }
  const schema = { ...(raw as Record<string, unknown>) }
  delete schema.$schema
  delete schema.default
  delete schema.definitions
  closeObjects(schema)
  return schema
}

function closeObjects(node: unknown): void {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) closeObjects(item)
    return
  }
  const obj = node as Record<string, unknown>
  if (obj.type === 'object') {
    obj.additionalProperties = false
    if (obj.properties && typeof obj.properties === 'object') {
      const props = obj.properties as Record<string, unknown>
      // OpenAI strict mode requires ALL properties in `required`
      obj.required = Object.keys(props)
      for (const key of Object.keys(props)) {
        closeObjects(props[key])
      }
    }
  }
  if (obj.items) closeObjects(obj.items)
  if (Array.isArray(obj.anyOf)) for (const item of obj.anyOf) closeObjects(item)
  if (Array.isArray(obj.oneOf)) for (const item of obj.oneOf) closeObjects(item)
  if (Array.isArray(obj.allOf)) for (const item of obj.allOf) closeObjects(item)
}

export async function generateStructured<T>(
  opts: GenerateStructuredOptions<T>,
): Promise<GenerateStructuredResult<T>> {
  const name = opts.schemaName ?? 'structured_output'
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
    throw new Error(
      `generateStructured: schemaName must match /^[a-zA-Z0-9_-]+$/, got "${name}"`,
    )
  }

  const jsonSchema = normalizeSchema(
    z.toJSONSchema(opts.schema, { unrepresentable: 'any' }),
  )

  let response
  try {
    response = await opts.model.client.chat.completions.create({
      model: opts.model.model,
      temperature: opts.temperature ?? 0,
      max_tokens: opts.maxOutputTokens ?? 4096,
      messages: [
        { role: 'system', content: opts.system },
        { role: 'user', content: opts.prompt },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name,
          strict: true,
          schema: jsonSchema,
        },
      },
    })
  } catch (err: unknown) {
    const errObj = err as { error?: unknown; message?: string }
    const details = errObj.error ?? errObj.message ?? String(err)
    // eslint-disable-next-line no-console
    console.error('[generateStructured] Provider error:', JSON.stringify(details, null, 2))
    throw err
  }

  const raw = response.choices[0]?.message?.content
  if (!raw) {
    throw new Error('generateStructured: provider returned empty content')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (err) {
    throw new Error(
      `generateStructured: provider returned non-JSON content: ${raw.slice(0, 200)}`,
      { cause: err },
    )
  }

  const validated = opts.schema.parse(parsed)
  return { object: validated, raw }
}
