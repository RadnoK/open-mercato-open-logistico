import { z, type ZodTypeAny } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import {
  createCrudOpenApiFactory,
  createPagedListResponseSchema as createSharedPagedListResponseSchema,
  type CrudOpenApiOptions,
} from '@open-mercato/shared/lib/openapi/crud'

export const customsClearanceTag = 'Customs Clearance'

export const okSchema = z.object({ ok: z.literal(true) })
export const createdSchema = z.object({ id: z.string().uuid() })

export function createCustomsClearancePagedListResponseSchema(itemSchema: ZodTypeAny) {
  return createSharedPagedListResponseSchema(itemSchema, { paginationMetaOptional: true })
}

const buildOpenApi = createCrudOpenApiFactory({
  defaultTag: customsClearanceTag,
  defaultCreateResponseSchema: createdSchema,
  defaultOkResponseSchema: okSchema,
  makeListDescription: ({ pluralLower }) =>
    `Returns a paginated collection of ${pluralLower} in the current tenant scope.`,
})

export function createCustomsClearanceCrudOpenApi(options: CrudOpenApiOptions): OpenApiRouteDoc {
  return buildOpenApi(options)
}
