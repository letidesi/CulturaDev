import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import {
  createDataResponseSchema,
  createPaginatedResponseSchema,
  defaultPagination,
  entityIdSchema,
  localeSchema,
  paginationQuerySchema,
} from '@culturadev/contracts';

test('validates the supported locales and UUIDs', () => {
  for (const locale of ['pt-BR', 'en', 'es']) {
    assert.equal(localeSchema.parse(locale), locale);
  }
  assert.equal(localeSchema.safeParse('pt').success, false);
  const id = 'b9a21bba-b3a7-48dd-8b4d-8152f124e1a7';
  assert.equal(entityIdSchema.parse(id), id);
  assert.equal(entityIdSchema.safeParse('123').success, false);
});

test('defaults omitted pagination and normalizes decimal text or numeric input', () => {
  assert.deepEqual(paginationQuerySchema.parse({}), defaultPagination);
  assert.deepEqual(
    paginationQuerySchema.parse({ page: '002', pageSize: '100' }),
    {
      page: 2,
      pageSize: 100,
    },
  );
  assert.deepEqual(paginationQuerySchema.parse({ page: 1, pageSize: 1 }), {
    page: 1,
    pageSize: 1,
  });
});

test('rejects malformed, out-of-range and repeated pagination parameters', () => {
  for (const page of [
    '',
    ' ',
    '1e2',
    '0x1',
    '-1',
    '1.5',
    '1\n',
    '9007199254740993',
    0,
    1.5,
    null,
    true,
    ['1', '2'],
  ]) {
    assert.equal(paginationQuerySchema.safeParse({ page }).success, false);
  }
  assert.equal(
    paginationQuerySchema.safeParse({ pageSize: '101' }).success,
    false,
  );
});

test('validates and preserves the type of the success payload', () => {
  const responseSchema = createDataResponseSchema(
    z.object({ count: z.int().nonnegative() }),
  );
  assert.deepEqual(responseSchema.parse({ data: { count: 2 } }), {
    data: { count: 2 },
  });
  assert.equal(
    responseSchema.safeParse({ data: { count: '2' } }).success,
    false,
  );
});

test('validates page metadata, item shapes and the available items', () => {
  const responseSchema = createPaginatedResponseSchema(z.string());
  const lastPage = {
    data: ['third'],
    pagination: { page: 2, pageSize: 2, total: 3 },
  };
  assert.deepEqual(responseSchema.parse(lastPage), lastPage);
  assert.deepEqual(
    responseSchema.parse({
      data: [],
      pagination: { page: 5, pageSize: 2, total: 3 },
    }).data,
    [],
  );
  for (const response of [
    { ...lastPage, data: ['third', 'extra'] },
    { ...lastPage, data: [3] },
    { ...lastPage, pagination: { page: 1, pageSize: 0, total: 3 } },
    { ...lastPage, pagination: { page: 1, pageSize: 2, total: -1 } },
  ]) {
    assert.equal(responseSchema.safeParse(response).success, false);
  }
  assert.equal(
    responseSchema.safeParse({
      data: ['first', 'second', 'extra'],
      pagination: { page: 1, pageSize: 2, total: 10 },
    }).success,
    false,
  );
});
