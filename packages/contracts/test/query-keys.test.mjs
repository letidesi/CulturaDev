import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient } from '@tanstack/query-core';
import { createQueryKeys, defaultPagination } from '@culturadev/contracts';

const keys = createQueryKeys('imports');
const id = 'b9a21bba-b3a7-48dd-8b4d-8152f124e1a7';

test('builds stable hierarchical keys and snapshots mutable filters', () => {
  const filters = { state: ['ready'] };
  const key = keys.list(defaultPagination, 'pt-BR', filters);
  filters.state.push('pending');
  assert.deepEqual(keys.all, ['imports']);
  assert.deepEqual(keys.details(), ['imports', 'detail']);
  assert.deepEqual(keys.detailById(id), ['imports', 'detail', id]);
  assert.deepEqual(keys.detail(id, 'es'), ['imports', 'detail', id, 'es']);
  assert.deepEqual(key, [
    'imports',
    'list',
    { page: 1, pageSize: 20, locale: 'pt-BR', filters: { state: ['ready'] } },
  ]);
  assert.deepEqual(keys.list(defaultPagination, 'en')[2].filters, {});
});

test('uses equivalent filters as one cache entry and separates pages and locales', () => {
  const client = new QueryClient();
  const key = keys.list(defaultPagination, 'en', { ready: true, count: 2 });
  client.setQueryData(key, ['fixture']);

  assert.deepEqual(
    client.getQueryData(
      keys.list(defaultPagination, 'en', { count: 2, ready: true }),
    ),
    ['fixture'],
  );
  assert.equal(
    client.getQueryData(
      keys.list(defaultPagination, 'es', { ready: true, count: 2 }),
    ),
    undefined,
  );
  assert.equal(
    client.getQueryData(
      keys.list({ page: 2, pageSize: 20 }, 'en', { ready: true, count: 2 }),
    ),
    undefined,
  );
});

test('rejects non-finite filters that would serialize as null', () => {
  assert.throws(() => keys.list(defaultPagination, 'en', { minimum: NaN }));
  assert.throws(() =>
    keys.list(defaultPagination, 'en', { thresholds: [Infinity] }),
  );
  assert.equal(
    keys.list(defaultPagination, 'en', { minimum: null })[2].filters.minimum,
    null,
  );
});

test('invalidates related lists and translated details through TanStack Query', async () => {
  const client = new QueryClient();
  const lists = [
    keys.list(defaultPagination, 'en'),
    keys.list({ page: 2, pageSize: 20 }, 'pt-BR'),
  ];
  const details = [keys.detail(id, 'en'), keys.detail(id, 'pt-BR')];
  const unrelated = createQueryKeys('indicators').list(defaultPagination, 'en');
  for (const key of [...lists, ...details, unrelated]) {
    client.setQueryData(key, 'fixture');
  }

  await client.invalidateQueries({
    queryKey: keys.lists(),
    refetchType: 'none',
  });
  for (const key of lists)
    assert.equal(client.getQueryState(key)?.isInvalidated, true);
  for (const key of details)
    assert.equal(client.getQueryState(key)?.isInvalidated, false);

  await client.invalidateQueries({
    queryKey: keys.detailById(id),
    refetchType: 'none',
  });
  for (const key of details)
    assert.equal(client.getQueryState(key)?.isInvalidated, true);
  assert.equal(client.getQueryState(unrelated)?.isInvalidated, false);
});
