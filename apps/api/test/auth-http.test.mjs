import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { URL, URLSearchParams } from 'node:url';
import {
  authTokenResponseSchema,
  problemDetailsSchema,
  sessionUserResponseSchema,
} from '@culturadev/contracts';
import { PGlite } from '@electric-sql/pglite';
import { parseSetCookie } from 'cookie';
import { decodeJwt } from 'jose';
import { createApi } from '../dist/app.js';
import { discoverOidc } from '../dist/auth/oidc.js';
import { createDatabase } from '../dist/db.js';
import { migrate } from '../dist/migrations.js';
import { readSettings } from '../dist/settings.js';
import { simulatedProvider, testEnv } from '../fixtures/auth.mjs';

let db;
let connection;
let schema;
let app;
let base;
let external;

before(async () => {
  if (process.env.TEST_DATABASE_URL) {
    const url = new URL(process.env.TEST_DATABASE_URL);
    connection = createDatabase(url.href);
    const name = 'culturadev_test_' + randomBytes(8).toString('hex');
    await connection.query(`CREATE SCHEMA ${name}`);
    schema = name;
    url.searchParams.set('options', '-c search_path=' + schema);
    db = createDatabase(url.href);
  } else {
    db = new PGlite();
  }
  await migrate(db);
  await migrate(db);
  const settings = readSettings(testEnv);
  external = await simulatedProvider();
  app = await createApi(
    settings,
    db,
    await discoverOidc(settings, external.options),
  );
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});

after(async () => {
  await app?.close();
  await db?.close();
  if (connection) {
    try {
      if (schema) await connection.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await connection.close();
    }
  }
});

function request(route, init = {}) {
  return globalThis.fetch(base + '/api' + route, {
    redirect: 'manual',
    ...init,
  });
}

function readCookie(response, name) {
  const cookie = response.headers
    .getSetCookie()
    .map((setCookie) => parseSetCookie(setCookie))
    .find((entry) => entry.name === name);
  assert.ok(cookie, name);
  return cookie;
}

function cookieHeader(cookie) {
  return `${cookie.name}=${cookie.value}`;
}

function refresh(cookie, origin = testEnv.WEB_ORIGIN) {
  return request('/auth/refresh', {
    method: 'POST',
    headers: { Origin: origin, Cookie: cookieHeader(cookie) },
  });
}

function bearer(accessToken) {
  return { Authorization: 'Bearer ' + accessToken };
}

async function start() {
  const response = await request('/auth/oidc/start');
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const redirect = new URL(response.headers.get('location'));
  assert.equal(redirect.searchParams.get('response_type'), 'code');
  assert.equal(redirect.searchParams.get('scope'), 'openid');
  assert.equal(
    redirect.searchParams.get('redirect_uri'),
    testEnv.OIDC_REDIRECT_URI,
  );
  assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256');
  for (const parameter of ['state', 'nonce', 'code_challenge']) {
    assert.match(redirect.searchParams.get(parameter), /^[\w-]+$/);
  }
  const flow = readCookie(response, 'culturadev_oidc');
  assert.equal(flow.path, '/api/auth/oidc/callback');
  assert.equal(flow.maxAge, 300);
  assert.equal(flow.httpOnly, true);
  assert.equal(flow.secure, true);
  assert.equal(flow.sameSite, 'lax');
  return { redirect, flow };
}

function callback(code, state, flow) {
  return request(
    '/auth/oidc/callback?' + new URLSearchParams({ code, state }),
    {
      headers: flow ? { Cookie: cookieHeader(flow) } : {},
    },
  );
}

async function login(subject) {
  const { redirect, flow } = await start();
  const response = await callback(
    external.grant(redirect, subject),
    redirect.searchParams.get('state'),
    flow,
  );
  assert.equal(response.status, 303);
  assert.equal(
    response.headers.get('location'),
    testEnv.WEB_ORIGIN + '/auth/callback',
  );
  assert.equal(readCookie(response, 'culturadev_oidc').maxAge, 0);
  const cookie = readCookie(response, 'culturadev_refresh');
  assert.equal(cookie.path, '/api/auth');
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.secure, true);
  assert.equal(cookie.sameSite, 'lax');
  return cookie;
}

async function token(response) {
  assert.equal(response.status, 200);
  const { data } = authTokenResponseSchema.parse(await response.json());
  assert.ok(data.expiresIn > 0 && data.expiresIn <= 300);
  const claims = decodeJwt(data.accessToken);
  assert.equal(claims.exp - claims.iat, data.expiresIn);
  return data.accessToken;
}

async function problem(response, status, type) {
  assert.equal(response.status, status);
  assert.match(
    response.headers.get('content-type'),
    /^application\/problem\+json/,
  );
  const value = problemDetailsSchema.parse(await response.json());
  assert.equal(value.status, status);
  assert.equal(
    value.type,
    type ? 'urn:culturadev:problem:' + type : 'about:blank',
  );
  return value;
}

test('runs the OIDC code, PKCE and signature checks before creating a session', async () => {
  const { redirect, flow } = await start();
  const code = external.grant(redirect, 'verified');
  const state = redirect.searchParams.get('state');
  await problem(await callback(code, state), 400, 'oidc_callback_invalid');
  await problem(
    await callback(code, 'wrong-state', flow),
    400,
    'oidc_callback_invalid',
  );
  await problem(
    await callback(code, state, { ...flow, value: 'tampered' }),
    400,
    'oidc_callback_invalid',
  );
  assert.equal((await callback(code, state, flow)).status, 303);
  await problem(
    await callback(code, state, flow),
    400,
    'oidc_callback_invalid',
  );

  const badNonce = await start();
  await problem(
    await callback(
      external.grant(badNonce.redirect, 'nonce', { nonce: 'unexpected' }),
      badNonce.redirect.searchParams.get('state'),
      badNonce.flow,
    ),
    400,
    'oidc_callback_invalid',
  );

  const badSignature = await start();
  await problem(
    await callback(
      external.grant(badSignature.redirect, 'forged', { forged: true }),
      badSignature.redirect.searchParams.get('state'),
      badSignature.flow,
    ),
    400,
    'oidc_callback_invalid',
  );

  const outage = await start();
  const unavailable = await callback(
    external.grant(outage.redirect, 'outage', { unavailable: true }),
    outage.redirect.searchParams.get('state'),
    outage.flow,
  );
  await problem(unavailable, 502, 'oidc_provider_unavailable');
});

test('rolls back a failed write and keeps the database available', async () => {
  const id = 'b9a21bba-b3a7-48dd-8b4d-8152f124e1a7';
  await assert.rejects(
    db.transaction(async (sql) => {
      await sql.query(
        'INSERT INTO auth_users (id, issuer, subject) VALUES ($1, $2, $3)',
        [id, 'https://fixture.example.invalid', 'rollback-test'],
      );
      throw new Error('Fixture rollback');
    }),
    /Fixture rollback/,
  );
  const user = await db.query('SELECT id FROM auth_users WHERE id = $1', [id]);
  assert.deepEqual(user.rows, []);
});

test('rotates cookies, detects reuse and revokes previously issued access', async () => {
  const initial = await login('rotating');
  const denied = await refresh(initial, 'https://untrusted.example.invalid');
  await problem(denied, 403, 'invalid_origin');
  const first = await refresh(initial);
  const replacement = readCookie(first, 'culturadev_refresh');
  assert.notEqual(replacement.value, initial.value);
  const authorization = bearer(await token(first));

  const me = await request('/auth/me', { headers: authorization });
  assert.equal(
    sessionUserResponseSchema.parse(await me.json()).data.role,
    'member',
  );
  await problem(await refresh(initial), 401, 'auth_required');
  await problem(await refresh(replacement), 401, 'auth_required');
  await problem(
    await request('/auth/me', { headers: authorization }),
    401,
    'auth_required',
  );
});

test('serializes concurrent renewals of the same refresh token', async () => {
  const initial = await login('concurrent');
  const responses = await Promise.all([refresh(initial), refresh(initial)]);
  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [200, 401],
  );
  const winner = responses.find((response) => response.status === 200);
  const replacement = readCookie(winner, 'culturadev_refresh');
  await problem(await refresh(replacement), 401, 'auth_required');
});

test('persists the locale, enforces roles and revokes the session on logout', async () => {
  const initial = await login('preferences');
  const refreshed = await refresh(initial);
  const cookie = readCookie(refreshed, 'culturadev_refresh');
  const headers = bearer(await token(refreshed));

  await problem(
    await request('/auth/admin/access', { headers }),
    403,
    'forbidden',
  );
  const patch = {
    method: 'PATCH',
    headers: { ...headers, 'Content-Type': 'application/json' },
  };
  const invalid = await request('/auth/me/locale?lang=en', {
    ...patch,
    body: '{"locale":"fr"}',
  });
  const validation = await problem(invalid, 422, 'validation');
  assert.equal(invalid.headers.get('content-language'), 'en');
  assert.deepEqual(validation.errors, [
    {
      path: 'locale',
      code: 'invalid_value',
      message: 'Enter a valid value for this field.',
    },
  ]);
  await problem(
    await request('/auth/me/locale', { ...patch, body: '{"locale":' }),
    400,
  );

  const updated = await request('/auth/me/locale', {
    ...patch,
    body: '{"locale":"es"}',
  });
  assert.equal(updated.status, 200);
  const { data: user } = sessionUserResponseSchema.parse(await updated.json());
  assert.equal(user.locale, 'es');
  const current = await request('/auth/me', {
    headers: { ...headers, 'Accept-Language': 'en' },
  });
  assert.equal(current.headers.get('content-language'), 'es');
  assert.equal(
    (await request('/auth/me?lang=pt-PT', { headers })).headers.get(
      'content-language',
    ),
    'pt-BR',
  );

  await db.query('UPDATE auth_users SET role = $2 WHERE id = $1', [
    user.id,
    'admin',
  ]);
  const admin = await request('/auth/admin/access', { headers });
  assert.equal(admin.status, 200);
  assert.deepEqual(await admin.json(), { data: { allowed: true } });

  const logout = {
    method: 'POST',
    headers: { Origin: testEnv.WEB_ORIGIN, Cookie: cookieHeader(cookie) },
  };
  assert.equal((await request('/auth/logout', { method: 'POST' })).status, 403);
  const loggedOut = await request('/auth/logout', logout);
  assert.equal(loggedOut.status, 204);
  assert.equal(readCookie(loggedOut, 'culturadev_refresh').maxAge, 0);
  assert.equal((await request('/auth/logout', logout)).status, 204);
  assert.equal(
    (
      await request('/auth/logout', {
        method: 'POST',
        headers: { Origin: testEnv.WEB_ORIGIN },
      })
    ).status,
    204,
  );
  await problem(
    await request('/auth/admin/access', { headers }),
    401,
    'auth_required',
  );
});

test('rejects invalid, expired or missing credentials and uses safe locale fallbacks', async () => {
  const invalid = await request('/auth/me', {
    headers: {
      ...bearer('invalid'),
      'Accept-Language': 'de, es;q=0.9, en;q=0.5',
    },
  });
  const value = await problem(invalid, 401, 'auth_required');
  assert.equal(value.title, 'Autenticación necesaria');
  assert.equal(invalid.headers.get('content-language'), 'es');
  assert.equal(invalid.headers.get('www-authenticate'), 'Bearer');
  const missing = await request('/auth/me?lang=unknown');
  await problem(missing, 401, 'auth_required');
  assert.equal(missing.headers.get('content-language'), 'pt-BR');
  await problem(
    await request('/auth/refresh', {
      method: 'POST',
      headers: { Origin: testEnv.WEB_ORIGIN },
    }),
    401,
    'auth_required',
  );
  await problem(
    await refresh({ name: 'culturadev_refresh', value: 'unknown' }),
    401,
    'auth_required',
  );
  await problem(
    await refresh({ name: 'culturadev_refresh', value: 'a'.repeat(43) }),
    401,
    'auth_required',
  );

  const cookie = await login('expired');
  const refreshed = await refresh(cookie);
  const next = readCookie(refreshed, 'culturadev_refresh');
  const access = await token(refreshed);
  await db.query('UPDATE auth_sessions SET expires_at = now() WHERE id = $1', [
    decodeJwt(access).sid,
  ]);
  await problem(await refresh(next), 401, 'auth_required');
  await problem(
    await request('/auth/me', { headers: bearer(access) }),
    401,
    'auth_required',
  );

  const unknown = await request('/unknown', {
    headers: { 'Accept-Language': 'en' },
  });
  await problem(unknown, 404);
  const health = await request('/health', {
    headers: { 'Accept-Language': 'pt;q=0, *;q=0.5' },
  });
  assert.equal(health.headers.get('content-language'), 'en');
  assert.deepEqual(await health.json(), { data: { status: 'ok' } });
});
