import { z } from 'zod';

export const localeSchema = z.enum(['pt-BR', 'en', 'es']);
export type Locale = z.infer<typeof localeSchema>;

export const entityIdSchema = z.uuid();
export type EntityId = z.infer<typeof entityIdSchema>;

export const defaultPagination = { page: 1, pageSize: 20 } as const;

export const paginationSchema = z.object({
  page: z.int().min(1),
  pageSize: z.int().min(1).max(100),
});
export type Pagination = z.infer<typeof paginationSchema>;

const unsignedIntegerInput = z.union([
  z.string().regex(/^\d+$/).transform(Number),
  z.number(),
]);

export const paginationQuerySchema = z.object({
  page: unsignedIntegerInput
    .pipe(paginationSchema.shape.page)
    .default(defaultPagination.page),
  pageSize: unsignedIntegerInput
    .pipe(paginationSchema.shape.pageSize)
    .default(defaultPagination.pageSize),
});

export const paginationMetadataSchema = paginationSchema.extend({
  total: z.int().nonnegative(),
});
export type PaginationMetadata = z.infer<typeof paginationMetadataSchema>;

export function createDataResponseSchema<Item extends z.ZodType>(item: Item) {
  return z.object({ data: item });
}

export function createPaginatedResponseSchema<Item extends z.ZodType>(
  item: Item,
) {
  return z
    .object({
      data: z.array(item),
      pagination: paginationMetadataSchema,
    })
    .refine(
      ({ data, pagination }) => {
        const { page, pageSize, total } = pagination;
        const remaining = Math.max(0, total - (page - 1) * pageSize);
        return data.length <= Math.min(pageSize, remaining);
      },
      {
        path: ['data'],
        message: 'Data exceeds the available items on this page',
      },
    );
}
