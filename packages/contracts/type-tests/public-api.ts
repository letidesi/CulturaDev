import { z } from 'zod';
import {
  createDataResponseSchema,
  createQueryKeys,
  defaultPagination,
} from '@culturadev/contracts';

const keys = createQueryKeys('imports');
const resource: 'imports' = keys.all[0];
const list: readonly ['imports', 'list'] = keys.lists();
const response = createDataResponseSchema(z.string()).parse({ data: 'ok' });
const data: string = response.data;

void [resource, list, data];

// @ts-expect-error: only a supported locale can identify a cached list.
keys.list(defaultPagination, 'fr');
// @ts-expect-error: filters must be JSON-serializable scalars or arrays.
keys.list(defaultPagination, 'en', { onSuccess: () => {} });
// @ts-expect-error: query keys require normalized pagination.
keys.list({ page: '1', pageSize: '20' }, 'en');
