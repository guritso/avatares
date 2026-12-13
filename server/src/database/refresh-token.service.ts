import { Database } from './db';
import type { MeResponse } from '@src/types/me.type';

export class RefreshTokenService {
  constructor(private db: Database) {}

  async create(
    userId: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<string> {
    const session = await this.db.queryOne<{ id: string }>(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       SELECT id, $2, $3 FROM users WHERE id = $1 AND suspended_at IS NULL
       FOR UPDATE RETURNING id`,
      [userId, tokenHash, expiresAt]
    );
    if (!session) throw new Error('Account unavailable');
    return session.id;
  }

  async revokeById(sessionId: string, userId: string): Promise<void> {
    await this.db.query(
      `UPDATE refresh_tokens
       SET revoked_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [sessionId, userId]
    );
  }

  async revokeByHash(tokenHash: string): Promise<void> {
    await this.db.query(
      `UPDATE refresh_tokens
       SET revoked_at = CURRENT_TIMESTAMP
       WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash]
    );
  }

  async rotate(
    tokenHash: string,
    newTokenHash: string,
    newExpiresAt: Date
  ): Promise<(MeResponse & { sid: string }) | null> {
    const client = await this.db.connect();

    try {
      await client.query('BEGIN');

      const tokenResult = await client.query<{
        id: string;
        user_id: string;
        username: string;
        email: string;
        email_hash: string;
      }>(
        `SELECT rt.id, rt.user_id, u.username, u.email, u.email_hash
         FROM refresh_tokens rt
         INNER JOIN users u ON u.id = rt.user_id
         WHERE rt.token_hash = $1
           AND u.suspended_at IS NULL
           AND rt.revoked_at IS NULL
           AND rt.expires_at > CURRENT_TIMESTAMP
         FOR UPDATE OF u, rt`,
        [tokenHash]
      );

      const token = tokenResult.rows[0];
      if (!token) {
        await client.query('ROLLBACK');
        return null;
      }

      await client.query(
        `UPDATE refresh_tokens
         SET revoked_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [token.id]
      );

      const session = await client.query<{ id: string }>(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3) RETURNING id`,
        [token.user_id, newTokenHash, newExpiresAt]
      );

      await client.query('COMMIT');

      return {
        sid: session.rows[0]!.id,
        id: token.user_id,
        username: token.username,
        email: token.email,
        email_hash: token.email_hash,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

export function createRefreshTokenService(db: Database): RefreshTokenService {
  return new RefreshTokenService(db);
}
