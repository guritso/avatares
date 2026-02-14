import { Database } from './db';
import type { MeResponse } from '@src/types/me.type';

export class RefreshTokenService {
  constructor(private db: Database) {}

  async create(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.db.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt]
    );
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.db.query(
      `UPDATE refresh_tokens
       SET revoked_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId]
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

  async rotate(tokenHash: string, newTokenHash: string, newExpiresAt: Date): Promise<MeResponse | null> {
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
           AND rt.revoked_at IS NULL
           AND rt.expires_at > CURRENT_TIMESTAMP
         FOR UPDATE`,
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

      await client.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [token.user_id, newTokenHash, newExpiresAt]
      );

      await client.query('COMMIT');

      return {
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
