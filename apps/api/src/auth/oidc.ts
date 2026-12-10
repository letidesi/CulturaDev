import { EncryptJWT, jwtDecrypt } from 'jose';
import * as client from 'openid-client';
import { z } from 'zod';
import { ApiProblem } from '../problems.js';
import type { Settings } from '../settings.js';

export const oidcCookieLifetime = 300;
const transactionClaims = z.object({
  verifier: z.string().min(43),
  state: z.string().min(1),
  nonce: z.string().min(1),
});
const flowType = 'culturadev-oidc+jwt';

export async function discoverOidc(
  settings: Settings,
  options?: client.DiscoveryRequestOptions,
) {
  const config = await client.discovery(
    settings.OIDC_ISSUER,
    settings.OIDC_CLIENT_ID,
    { token_endpoint_auth_method: 'client_secret_basic' },
    client.ClientSecretBasic(settings.OIDC_CLIENT_SECRET),
    options,
  );
  if (!config.serverMetadata().supportsPKCE('S256')) {
    throw new Error('The OIDC provider must advertise S256 PKCE');
  }
  client.enableNonRepudiationChecks(config);
  return new OidcFlow(settings, config);
}

export class OidcFlow {
  constructor(
    private readonly settings: Settings,
    private readonly provider: client.Configuration,
  ) {}

  async start() {
    const verifier = client.randomPKCECodeVerifier();
    const state = client.randomState();
    const nonce = client.randomNonce();
    const redirect = client.buildAuthorizationUrl(this.provider, {
      redirect_uri: this.settings.OIDC_REDIRECT_URI.href,
      response_type: 'code',
      scope: 'openid',
      code_challenge_method: 'S256',
      code_challenge: await client.calculatePKCECodeChallenge(verifier),
      state,
      nonce,
    });
    const transaction = await new EncryptJWT({ verifier, state, nonce })
      .setProtectedHeader({ alg: 'dir', enc: 'A256GCM', typ: flowType })
      .setIssuedAt()
      .setExpirationTime(`${oidcCookieLifetime}s`)
      .encrypt(this.settings.AUTH_FLOW_KEY);
    return { redirect, transaction };
  }

  async finish(requestUrl: string, cookie: string | undefined) {
    if (!cookie) throw new ApiProblem('oidc_callback_invalid', 400);

    try {
      const { payload } = await jwtDecrypt(
        cookie,
        this.settings.AUTH_FLOW_KEY,
        {
          typ: flowType,
          keyManagementAlgorithms: ['dir'],
          contentEncryptionAlgorithms: ['A256GCM'],
          requiredClaims: ['iat', 'exp'],
        },
      );
      const { state, nonce, verifier } = transactionClaims.parse(payload);
      const url = new URL(this.settings.OIDC_REDIRECT_URI.href);
      url.search = new URL(requestUrl, 'https://request.invalid').search;
      const tokens = await client.authorizationCodeGrant(this.provider, url, {
        expectedState: state,
        expectedNonce: nonce,
        pkceCodeVerifier: verifier,
      });
      const claims = tokens.claims();
      if (!claims?.iss || !claims.sub)
        throw new Error('Missing identity claims');
      return { issuer: claims.iss, subject: claims.sub };
    } catch (error) {
      if (
        error instanceof client.ClientError &&
        (error.code === 'OAUTH_TIMEOUT' ||
          (error.cause instanceof Response && error.cause.status >= 500))
      ) {
        throw new ApiProblem('oidc_provider_unavailable', 502);
      }
      throw new ApiProblem('oidc_callback_invalid', 400);
    }
  }
}
