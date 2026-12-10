import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discoverOidc } from '../dist/auth/oidc.js';
import { readSettings } from '../dist/settings.js';
import { simulatedProvider, testEnv } from '../fixtures/auth.mjs';

test('requires distinct keys, an HTTPS issuer and an exact callback path', () => {
  assert.equal(readSettings(testEnv).secureCookies, true);
  assert.throws(() =>
    readSettings({ ...testEnv, AUTH_FLOW_KEY: testEnv.AUTH_ACCESS_KEY }),
  );
  assert.throws(() => readSettings({ ...testEnv, AUTH_ACCESS_KEY: 'short' }));
  assert.throws(() =>
    readSettings({ ...testEnv, OIDC_ISSUER: 'http://localhost:8080' }),
  );
  assert.throws(() =>
    readSettings({
      ...testEnv,
      OIDC_REDIRECT_URI: testEnv.OIDC_REDIRECT_URI + '?redirect=x',
    }),
  );
  assert.throws(() =>
    readSettings({ ...testEnv, WEB_ORIGIN: testEnv.WEB_ORIGIN + '/a' }),
  );
  assert.throws(() =>
    readSettings({ ...testEnv, DATABASE_URL: 'https://example.invalid' }),
  );
});

test('allows HTTP only on loopback outside production', () => {
  const loopback = {
    ...testEnv,
    WEB_ORIGIN: 'http://127.0.0.1:3000',
    OIDC_REDIRECT_URI: 'http://127.0.0.1:3001/api/auth/oidc/callback',
  };
  assert.equal(readSettings(loopback).secureCookies, false);
  assert.throws(
    () => readSettings({ ...loopback, NODE_ENV: 'production' }),
    /require HTTPS/,
  );
  assert.throws(
    () =>
      readSettings({
        ...loopback,
        WEB_ORIGIN: 'http://culturadev.example.invalid',
      }),
    /require HTTPS/,
  );
});

test('rejects a provider that advertises only plain PKCE', async () => {
  const provider = await simulatedProvider(['plain']);
  await assert.rejects(
    discoverOidc(readSettings(testEnv), provider.options),
    /advertise S256 PKCE/,
  );
});
