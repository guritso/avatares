import { Database } from './db';
import type { Avatar, AvatarResponse } from '@src/types/avatar.type';

/**
 * Avatar database operations
 * Handles all avatar-related database queries
 */
export class AvatarService {
  constructor(private db: Database) {}

  /**
   * Get all avatars for a user
   */
  async getUserAvatars(userId: string): Promise<AvatarResponse[]> {
    return this.db.queryAll<AvatarResponse>(
      `SELECT id, image_url, mime_type, size, width, height, is_current, created_at
       FROM avatars WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
  }

  /**
   * Create a new avatar for a user
   */
  async create(
    userId: string,
    imageUrl: string,
    mimeType: string,
    size: number,
    width: number,
    height: number
  ): Promise<AvatarResponse> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      // Serialize first uploads with each other and with manual selections.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [
        userId,
      ]);
      const result = await client.query<AvatarResponse>(
        `INSERT INTO avatars (user_id, image_url, mime_type, size, width, height, is_current)
         VALUES ($1, $2, $3, $4, $5, $6,
                 NOT EXISTS (SELECT 1 FROM avatars WHERE user_id = $1))
         RETURNING id, image_url, mime_type, size, width, height, is_current, created_at`,
        [userId, imageUrl, mimeType, size, width, height]
      );
      const avatar = result.rows[0];
      if (!avatar) throw new Error('Failed to create avatar');
      await client.query('COMMIT');
      return avatar;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get avatar by ID and validate it belongs to user
   * Returns null if avatar doesn't exist or doesn't belong to user
   */
  async getById(avatarId: string, userId: string): Promise<Avatar | null> {
    return this.db.queryOne<Avatar>(
      'SELECT * FROM avatars WHERE id = $1 AND user_id = $2',
      [avatarId, userId]
    );
  }

  /**
   * Get avatar by ID and user ID for secure file download
   * Validates ownership before allowing access
   * Used in GET /:id endpoint
   */
  async getAvatarByIdAndUser(
    avatarId: string,
    userId: string
  ): Promise<Avatar | null> {
    return this.getById(avatarId, userId);
  }

  /**
   * Set avatar as current
   */
  async setAsCurrent(avatarId: string, userId: string): Promise<boolean> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      // All selections for this account must observe the previous committed choice.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [
        userId,
      ]);
      await client.query(
        'UPDATE avatars SET is_current = false WHERE user_id = $1 AND is_current AND id <> $2',
        [userId, avatarId]
      );
      const selected = await client.query(
        'UPDATE avatars SET is_current = true WHERE user_id = $1 AND id = $2',
        [userId, avatarId]
      );
      if (!selected.rowCount) {
        await client.query('ROLLBACK');
        return false;
      }

      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Delete avatar
   */
  async delete(avatarId: string, userId: string): Promise<Avatar | null> {
    const avatar = await this.db.queryOne<Avatar>(
      'SELECT * FROM avatars WHERE id = $1 AND user_id = $2',
      [avatarId, userId]
    );

    if (!avatar) {
      return null;
    }

    await this.db.query('DELETE FROM avatars WHERE id = $1', [avatarId]);

    return avatar;
  }
}

/**
 * Create an avatar service instance
 */
export function createAvatarService(db: Database): AvatarService {
  return new AvatarService(db);
}
