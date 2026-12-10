import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  authTokenResponseSchema,
  sessionUserResponseSchema,
  updateLocaleSchema,
} from '@culturadev/contracts';

test('validates users, session responses and locale preferences', () => {
  const user = {
    id: 'b9a21bba-b3a7-48dd-8b4d-8152f124e1a7',
    role: 'member',
    locale: null,
  };
  assert.deepEqual(sessionUserResponseSchema.parse({ data: user }), {
    data: user,
  });
  assert.equal(
    sessionUserResponseSchema.safeParse({ data: { ...user, role: 'owner' } })
      .success,
    false,
  );
  assert.deepEqual(updateLocaleSchema.parse({ locale: 'pt-BR' }), {
    locale: 'pt-BR',
  });
  assert.equal(
    updateLocaleSchema.safeParse({ locale: 'en', role: 'admin' }).success,
    false,
  );
  const data = {
    accessToken: 'fixture-token',
    tokenType: 'Bearer',
    expiresIn: 300,
  };
  assert.deepEqual(authTokenResponseSchema.parse({ data }), { data });
  assert.equal(
    authTokenResponseSchema.safeParse({ data: { ...data, expiresIn: 0 } })
      .success,
    false,
  );
});
