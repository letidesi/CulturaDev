import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { URL, URLSearchParams } from 'node:url';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { customFetch } from 'openid-client';

export const issuer = 'https://id.example.invalid/realms/culturadev';
export const testEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
  WEB_ORIGIN: 'https://culturadev.example.invalid',
  OIDC_ISSUER: issuer,
  OIDC_CLIENT_ID: 'culturadev',
  OIDC_CLIENT_SECRET: 'test-only-client-secret',
  OIDC_REDIRECT_URI: 'https://api.example.invalid/api/auth/oidc/callback',
  AUTH_ACCESS_KEY: Buffer.alloc(32, 1).toString('base64url'),
  AUTH_FLOW_KEY: Buffer.alloc(32, 2).toString('base64url'),
};

export async function simulatedProvider(advertisedMethods = ['S256']) {
  const { privateKey, publicKey } = await generateKeyPair('ES256');
  const { privateKey: forgedKey } = await generateKeyPair('ES256');
  const publicJwk = {
    ...(await exportJWK(publicKey)),
    kid: 'test-key',
    alg: 'ES256',
    use: 'sig',
  };
  const codes = new Map();
  const metadata = {
    issuer,
    authorization_endpoint: issuer + '/authorize',
    token_endpoint: issuer + '/token',
    jwks_uri: issuer + '/jwks',
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['ES256'],
    code_challenge_methods_supported: advertisedMethods,
    token_endpoint_auth_methods_supported: ['client_secret_basic'],
  };

  const options = {
    [customFetch]: async (input, init) => {
      const url = new URL(input);
      if (url.pathname.includes('/.well-known/openid-configuration')) {
        return globalThis.Response.json(metadata);
      }
      if (url.href === metadata.jwks_uri) {
        return globalThis.Response.json({ keys: [publicJwk] });
      }
      assert.equal(url.href, metadata.token_endpoint);
      assert.equal(init.method, 'POST');
      const authorization = new globalThis.Headers(init.headers).get(
        'authorization',
      );
      assert.match(authorization, /^Basic /);
      const credentials = Buffer.from(
        authorization.slice(6),
        'base64',
      ).toString();
      const [id, secret] = credentials.split(':');
      assert.equal(decodeURIComponent(id), testEnv.OIDC_CLIENT_ID);
      assert.equal(decodeURIComponent(secret), testEnv.OIDC_CLIENT_SECRET);
      const body = new URLSearchParams(init.body);
      assert.equal(body.get('redirect_uri'), testEnv.OIDC_REDIRECT_URI);
      assert.equal(body.get('grant_type'), 'authorization_code');
      const code = body.get('code');
      const grant = codes.get(code);
      if (!grant)
        return globalThis.Response.json(
          { error: 'invalid_grant' },
          { status: 400 },
        );
      codes.delete(code);
      if (grant.unavailable)
        return new globalThis.Response(null, { status: 503 });
      const actualChallenge = createHash('sha256')
        .update(body.get('code_verifier'))
        .digest('base64url');
      assert.equal(actualChallenge, grant.challenge);

      const idToken = await new SignJWT({ nonce: grant.nonce })
        .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
        .setIssuer(issuer)
        .setAudience(testEnv.OIDC_CLIENT_ID)
        .setSubject(grant.subject)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(grant.forged ? forgedKey : privateKey);
      return globalThis.Response.json({
        id_token: idToken,
        access_token: 'external-fixture-token',
        token_type: 'Bearer',
        expires_in: 300,
      });
    },
  };

  return {
    options,
    grant(redirect, subject, overrides = {}) {
      const code = 'fixture-code-' + subject;
      codes.set(code, {
        nonce: redirect.searchParams.get('nonce'),
        challenge: redirect.searchParams.get('code_challenge'),
        subject,
        ...overrides,
      });
      return code;
    },
  };
}
