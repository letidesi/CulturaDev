import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { URL, URLSearchParams } from 'node:url';
import {
  importBatchResponseSchema,
  importListResponseSchema,
  indicatorsResponseSchema,
  researchReportResponseSchema,
  sharedResearchDetailSchema,
  sharedResearchListSchema,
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

test('imports eligible closed answers, manages the batch and suppresses small groups', async () => {
  const session = await login('imports-admin');
  const access = await token(await refresh(session));
  const headers = { ...bearer(access), 'Content-Type': 'application/json' };
  const call = (path, method = 'GET', body) =>
    request('/imports' + path, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await problem(await request('/imports'), 401, 'auth_required');
  await problem(await call(''), 403, 'forbidden');
  await db.query("UPDATE auth_users SET role = 'admin' WHERE id = $1", [
    decodeJwt(access).sub,
  ]);

  const questionnaire = {
    eligibility: { column: 'Elegível?', yes: 'Sim', no: 'Não' },
    questions: [
      {
        key: 'communication',
        column: 'Escala',
        dimension: 'Comunicação',
        kind: 'single',
        options: ['A', 'B'],
      },
      {
        key: 'support',
        column: 'Apoios',
        dimension: 'Apoio',
        kind: 'multiple',
        options: ['Equipe', 'Gestão'],
      },
      {
        key: 'rare',
        column: 'Raro',
        dimension: 'Perfil',
        kind: 'single',
        options: ['A', 'B'],
      },
      {
        key: 'empty',
        column: 'Vazio',
        dimension: 'Perfil',
        kind: 'single',
        options: ['A', 'B'],
      },
    ],
  };
  const header = 'Elegível?,Escala,Apoios,Raro,Vazio,Comentário';
  const requestBody = { name: 'Lote sintético', questionnaire };
  const rejected = await problem(
    await call('', 'POST', {
      ...requestBody,
      csv: header + '\nSim,inválido,,A,,texto ignorado',
    }),
    422,
    'invalid_csv',
  );
  assert.deepEqual(
    rejected.errors.map(({ path, code }) => ({ path, code })),
    [{ path: 'csv.2.2', code: 'csv_unknown_option' }],
  );
  assert.equal(
    importListResponseSchema.parse(await (await call('')).json()).pagination
      .total,
    0,
  );

  const csv = [
    '\uFEFF' + header,
    'Sim,A,"Equipe, Gestão, Equipe",A,,texto fictício',
    ...Array(4).fill('Sim,A,"Equipe, Gestão",B,,'),
    ...Array(5).fill('Sim,B,Equipe,B,,'),
    'Não,inválido,ignorado,ignorado,,',
  ].join('\r\n');
  const file = Buffer.from(csv.slice(1), 'latin1').toString('base64');
  const columns = await call('/columns', 'POST', { file });
  assert.deepEqual(await columns.json(), { data: header.split(',') });
  assert.equal(
    importListResponseSchema.parse(await (await call('')).json()).pagination
      .total,
    0,
  );
  const created = await call('', 'POST', { ...requestBody, file });
  assert.equal(created.status, 201);
  const { data: batch } = importBatchResponseSchema.parse(await created.json());
  assert.equal(batch.totalRows, 11);
  assert.equal(batch.eligibleRows, 10);
  assert.equal(batch.sharedWithMembers, false);
  await problem(
    await call('', 'POST', { ...requestBody, csv }),
    409,
    'duplicate_import',
  );
  const list = importListResponseSchema.parse(
    await (await call('?search=LOTE&pageSize=1')).json(),
  );
  assert.equal(list.data[0].id, batch.id);
  assert.equal(
    importListResponseSchema.parse(
      await (await call('?page=2&pageSize=1')).json(),
    ).data.length,
    0,
  );
  assert.equal(
    importBatchResponseSchema.parse(await (await call('/' + batch.id)).json())
      .data.id,
    batch.id,
  );
  const updated = await call('/' + batch.id, 'PATCH', { name: 'Renomeado' });
  assert.equal(
    importBatchResponseSchema.parse(await updated.json()).data.name,
    'Renomeado',
  );

  const { data: items } = indicatorsResponseSchema.parse(
    await (await call('/' + batch.id + '/indicators')).json(),
  );
  assert.equal(items[0].denominator, 10);
  assert.deepEqual(
    items[0].options.map(({ percentage }) => percentage),
    [50, 50],
  );
  assert.deepEqual(
    items[1].options.map(({ count, percentage }) => [count, percentage]),
    [
      [10, 100],
      [5, 50],
    ],
  );
  assert.deepEqual(items[2], {
    key: 'rare',
    question: 'Raro',
    dimension: 'Perfil',
    status: 'suppressed',
  });
  assert.equal(items[3].status, 'empty');
  const reportResponse = await call('/' + batch.id + '/report');
  const report = await reportResponse.json();
  assert.deepEqual(researchReportResponseSchema.parse(report), report);
  assert.deepEqual(report.data, {
    batch: { ...batch, name: 'Renomeado' },
    eligibility: questionnaire.eligibility,
    items,
  });
  const member = await token(await refresh(await login('research-member')));
  const memberHeaders = {
    ...bearer(member),
    'Content-Type': 'application/json',
  };
  const research = (path = '') =>
    request('/research' + path, { headers: memberHeaders });
  const researchPath = '/' + batch.id;
  const visibilityPath = researchPath + '/visibility';
  await problem(await request('/research'), 401, 'auth_required');
  await problem(await research(researchPath), 404, 'import_not_found');
  assert.deepEqual(
    sharedResearchListSchema.parse(await (await research()).json()).data,
    [],
  );
  await problem(
    await request('/imports' + visibilityPath, {
      method: 'PATCH',
      headers: memberHeaders,
      body: JSON.stringify({ sharedWithMembers: true }),
    }),
    403,
    'forbidden',
  );
  assert.equal(
    importBatchResponseSchema.parse(
      await (
        await call(visibilityPath, 'PATCH', { sharedWithMembers: true })
      ).json(),
    ).data.sharedWithMembers,
    true,
  );
  assert.deepEqual(await (await research('?search=renomeado')).json(), {
    data: [{ id: batch.id, name: 'Renomeado' }],
    pagination: { page: 1, pageSize: 20, total: 1 },
  });
  const shared = await (await research(researchPath)).json();
  assert.deepEqual(shared, {
    data: { id: batch.id, name: 'Renomeado', items: items.slice(0, 2) },
  });
  sharedResearchDetailSchema.parse(shared);
  await problem(
    await request('/imports' + researchPath + '/indicators', {
      headers: memberHeaders,
    }),
    403,
    'forbidden',
  );
  await problem(
    await request('/imports' + researchPath + '/report', {
      headers: memberHeaders,
    }),
    403,
    'forbidden',
  );
  assert.equal(
    importBatchResponseSchema.parse(
      await (
        await call(visibilityPath, 'PATCH', { sharedWithMembers: false })
      ).json(),
    ).data.sharedWithMembers,
    false,
  );
  await problem(await research(researchPath), 404, 'import_not_found');
  assert.equal(
    sharedResearchListSchema.parse(await (await research()).json()).pagination
      .total,
    0,
  );
  const rows = await db.query(
    'SELECT answers FROM research_answers WHERE import_id = $1 ORDER BY row_number',
    [batch.id],
  );
  assert.equal(rows.rows.length, 10);
  assert.deepEqual(rows.rows[0].answers, {
    communication: ['A'],
    support: ['Equipe', 'Gestão'],
    rare: ['A'],
  });
  assert.equal((await call('/' + batch.id, 'DELETE')).status, 200);
  await problem(
    await call(visibilityPath, 'PATCH', { sharedWithMembers: true }),
    404,
    'import_not_found',
  );
  await problem(
    await call('/' + batch.id + '/indicators'),
    404,
    'import_not_found',
  );
  assert.equal(
    (
      await db.query('SELECT * FROM research_answers WHERE import_id = $1', [
        batch.id,
      ])
    ).rows.length,
    0,
  );
});
