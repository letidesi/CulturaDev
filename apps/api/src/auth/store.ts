import { randomUUID } from 'node:crypto';
import type { Locale, SessionUser } from '@culturadev/contracts';
import type { Database } from '../db.js';

export class SessionStore {
  constructor(private readonly db: Database) {}

  async create(issuer: string, subject: string, hash: string, expiresAt: Date) {
    return this.db.transaction(async (sql) => {
      const identity = await sql.query<{ id: string }>(
        `INSERT INTO auth_users (id, issuer, subject) VALUES ($1, $2, $3)
         ON CONFLICT (issuer, subject) DO UPDATE SET subject = EXCLUDED.subject
         RETURNING id`,
        [randomUUID(), issuer, subject],
      );
      const user = identity.rows[0]!;
      const session = { id: randomUUID(), userId: user.id, expiresAt };
      await sql.query(
        'INSERT INTO auth_sessions (id, user_id, expires_at) VALUES ($1, $2, $3)',
        [session.id, session.userId, session.expiresAt],
      );
      await sql.query(
        'INSERT INTO auth_refresh_tokens (token_hash, session_id) VALUES ($1, $2)',
        [hash, session.id],
      );
      return session;
    });
  }

  async rotate(hash: string, replacementHash: string) {
    return this.db.transaction(async (sql) => {
      const locked = await sql.query<{
        id: string;
        userId: string;
        expiresAt: Date;
        revokedAt: Date | null;
      }>(
        `SELECT s.id, s.user_id AS "userId", s.expires_at AS "expiresAt", s.revoked_at AS "revokedAt"
         FROM auth_sessions s JOIN auth_refresh_tokens t ON t.session_id = s.id
         WHERE t.token_hash = $1 FOR UPDATE OF s`,
        [hash],
      );
      const session = locked.rows[0];
      if (
        !session ||
        session.revokedAt ||
        session.expiresAt.getTime() <= Date.now()
      )
        return null;

      // Read token state in a new statement after acquiring the session lock.
      const token = await sql.query<{ usedAt: Date | null }>(
        'SELECT used_at AS "usedAt" FROM auth_refresh_tokens WHERE token_hash = $1',
        [hash],
      );
      if (token.rows[0]?.usedAt) {
        await sql.query(
          'UPDATE auth_sessions SET revoked_at = now() WHERE id = $1',
          [session.id],
        );
        return null;
      }

      await sql.query(
        'UPDATE auth_refresh_tokens SET used_at = now() WHERE token_hash = $1',
        [hash],
      );
      await sql.query(
        'INSERT INTO auth_refresh_tokens (token_hash, session_id) VALUES ($1, $2)',
        [replacementHash, session.id],
      );
      return session;
    });
  }

  async revoke(hash: string) {
    await this.db.query(
      `UPDATE auth_sessions s SET revoked_at = now()
       FROM auth_refresh_tokens t
       WHERE t.token_hash = $1 AND s.id = t.session_id AND s.revoked_at IS NULL`,
      [hash],
    );
  }

  async findActive(
    userId: string,
    sessionId: string,
  ): Promise<SessionUser | undefined> {
    const result = await this.db.query<SessionUser>(
      `SELECT u.id, u.role, u.locale FROM auth_users u
       JOIN auth_sessions s ON s.user_id = u.id
       WHERE u.id = $1 AND s.id = $2 AND s.revoked_at IS NULL AND s.expires_at > now()`,
      [userId, sessionId],
    );
    return result.rows[0];
  }

  async setLocale(
    userId: string,
    locale: Locale,
  ): Promise<SessionUser | undefined> {
    const result = await this.db.query<SessionUser>(
      'UPDATE auth_users SET locale = $2 WHERE id = $1 RETURNING id, role, locale',
      [userId, locale],
    );
    return result.rows[0];
  }
}
