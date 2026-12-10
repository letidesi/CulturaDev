import { createHash, randomBytes } from 'node:crypto';
import { entityIdSchema } from '@culturadev/contracts';
import type { AuthTokenResponse } from '@culturadev/contracts';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { ApiProblem } from '../problems.js';
import type { Settings } from '../settings.js';
import type { SessionStore } from './store.js';

const accessLifetime = 300;
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const accessIssuer = 'urn:culturadev:auth';
const accessAudience = 'urn:culturadev:api';
const accessType = 'at+jwt';
const refreshPattern = /^[A-Za-z0-9_-]{43}$/;
const accessClaims = z.object({ sub: entityIdSchema, sid: entityIdSchema });

function hash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export class AuthService {
  constructor(
    private readonly settings: Settings,
    readonly sessions: SessionStore,
  ) {}

  async login(issuer: string, subject: string) {
    const refresh = randomBytes(32).toString('base64url');
    const session = await this.sessions.create(
      issuer,
      subject,
      hash(refresh),
      new Date(Date.now() + sessionLifetime),
    );
    return { refresh, expires: session.expiresAt };
  }

  async refresh(token: string | undefined) {
    if (!token || !refreshPattern.test(token))
      throw new ApiProblem('auth_required', 401);

    const refresh = randomBytes(32).toString('base64url');
    const session = await this.sessions.rotate(hash(token), hash(refresh));
    if (!session) throw new ApiProblem('auth_required', 401);

    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresIn = Math.min(
      accessLifetime,
      Math.floor(session.expiresAt.getTime() / 1000) - issuedAt,
    );
    if (expiresIn <= 0) throw new ApiProblem('auth_required', 401);
    const accessToken = await new SignJWT({ sid: session.id })
      .setProtectedHeader({ alg: 'HS256', typ: accessType })
      .setSubject(session.userId)
      .setIssuer(accessIssuer)
      .setAudience(accessAudience)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + expiresIn)
      .sign(this.settings.AUTH_ACCESS_KEY);

    const response: AuthTokenResponse = {
      data: { accessToken, tokenType: 'Bearer', expiresIn },
    };
    return { response, refresh, expires: session.expiresAt };
  }

  async logout(token: string | undefined) {
    if (token && refreshPattern.test(token))
      await this.sessions.revoke(hash(token));
  }

  async authenticate(header: string | undefined) {
    const token = /^Bearer ([^\s,]+)$/i.exec(header ?? '')?.[1];
    if (!token) throw new ApiProblem('auth_required', 401);

    let claims: z.infer<typeof accessClaims>;
    try {
      const { payload } = await jwtVerify(
        token,
        this.settings.AUTH_ACCESS_KEY,
        {
          issuer: accessIssuer,
          audience: accessAudience,
          typ: accessType,
          algorithms: ['HS256'],
          requiredClaims: ['exp', 'iat'],
          maxTokenAge: accessLifetime,
        },
      );
      claims = accessClaims.parse(payload);
    } catch {
      throw new ApiProblem('auth_required', 401);
    }
    const user = await this.sessions.findActive(claims.sub, claims.sid);
    if (!user) throw new ApiProblem('auth_required', 401);
    return user;
  }
}
