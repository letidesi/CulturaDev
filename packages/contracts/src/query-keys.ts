import { z } from 'zod';
import type { EntityId, Locale, Pagination } from './common.js';

const filterScalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const queryFiltersSchema = z
  .record(z.string(), z.union([filterScalar, z.array(filterScalar).readonly()]))
  .readonly();

export type QueryFilters = z.infer<typeof queryFiltersSchema>;

export function createQueryKeys<const Resource extends string>(
  resource: Resource,
) {
  const all = [resource] as const;
  const lists = () => [...all, 'list'] as const;
  const details = () => [...all, 'detail'] as const;
  const detailById = (id: EntityId) => [...details(), id] as const;

  return {
    all,
    lists,
    list: (
      { page, pageSize }: Readonly<Pagination>,
      locale: Locale,
      filters: QueryFilters = {},
    ) =>
      [
        ...lists(),
        { page, pageSize, locale, filters: queryFiltersSchema.parse(filters) },
      ] as const,
    details,
    detailById,
    detail: (id: EntityId, locale: Locale) =>
      [...detailById(id), locale] as const,
  };
}
