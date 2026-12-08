import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseApiEnv } from '@culturadev/config';

test('uses local defaults for omitted variables', () => {
  assert.deepEqual(parseApiEnv({}), {
    NODE_ENV: 'development',
    HOST: '127.0.0.1',
    PORT: 3001,
  });
});

test('normalizes a hosting configuration and excludes unrelated variables', () => {
  assert.deepEqual(
    parseApiEnv({
      NODE_ENV: 'production',
      HOST: ' 0.0.0.0 ',
      PORT: '65535',
      UNRELATED_SECRET: 'fixture',
    }),
    { NODE_ENV: 'production', HOST: '0.0.0.0', PORT: 65535 },
  );
  assert.equal(parseApiEnv({ NODE_ENV: 'test', PORT: '1' }).PORT, 1);
});

test('reports the paths of invalid variables', () => {
  assert.throws(
    () => parseApiEnv({ NODE_ENV: 'staging', HOST: ' ', PORT: '' }),
    (error) => {
      assert.deepEqual(
        error.issues.map(({ path }) => path[0]),
        ['NODE_ENV', 'HOST', 'PORT'],
      );
      return true;
    },
  );
});

test('rejects ports outside decimal integer syntax or TCP bounds', () => {
  for (const port of ['0', '65536', '-1', '3.5', '3e3', '0xff', ' 3000']) {
    assert.throws(
      () => parseApiEnv({ PORT: port }),
      (error) => error.issues[0].path[0] === 'PORT',
      port,
    );
  }
});
