import { Database } from './db';
import { hash, verify } from 'argon2';
import crypto from 'crypto';
import type { User } from '@src/types/user.type';
import type { MeResponse } from '@src/types/me.type';

// Authentication lookups never need the API key seed.
const userFields =
  'id, username, email, email_hash, password_hash, suspended_at, last_login, created_at';

/**
 * User database operations
 * Handles all user-related database queries
 */
export class UserService {
  constructor(private db: Database) {}

  /**
   * Create a new user
   */
  async create(
    username: string,
    email: string,
    password: string
  ): Promise<MeResponse> {
    const passwordHash = await hash(password);
    const emailHash = crypto.createHash('sha256').update(email).digest('hex');

    // Serialize the short insert after hashing. Use the timestamp after the
    // lock so concurrent signups agree on who registered first.
    const user = await this.db.queryOne<User>(
      `
      INSERT INTO users (username, email, email_hash, password_hash, created_at)
        SELECT $1, $2, $3, $4, clock_timestamp()
        FROM pg_advisory_xact_lock(hashtext('avatares:register'))
        RETURNING id, username, email, email_hash
      `,
      [username, email, emailHash, passwordHash]
    );

    if (!user) {
      throw new Error('Failed to create user');
    }

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      email_hash: user.email_hash,
    };
  }

  /**
   * Find user by username
   */
  async findByUsername(username: string): Promise<User | null> {
    return this.db.queryOne<User>(
      `SELECT ${userFields} FROM users WHERE username = $1`,
      [username]
    );
  }

  /**
   * Find user by email
   */
  async findByEmail(email: string): Promise<User | null> {
    return this.db.queryOne<User>(
      `SELECT ${userFields} FROM users WHERE email = $1`,
      [email]
    );
  }

  /**
   * Find user by ID
   */
  async findById(id: string): Promise<User | null> {
    return this.db.queryOne<User>(
      `SELECT ${userFields} FROM users WHERE id = $1`,
      [id]
    );
  }

  /**
   * Verify user password
   */
  async verifyPassword(
    passwordHash: string,
    password: string
  ): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /**
   * Update last login timestamp
   */
  async updateLastLogin(userId: string): Promise<void> {
    await this.db.query(
      'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
      [userId]
    );
  }

  /**
   * Check if username exists
   */
  async usernameExists(username: string): Promise<boolean> {
    const result = await this.db.queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM users WHERE username = $1',
      [username]
    );
    return (result?.count || 0) > 0;
  }

  /**
   * Check if email exists
   */
  async emailExists(email: string): Promise<boolean> {
    const result = await this.db.queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM users WHERE email = $1',
      [email]
    );
    return (result?.count || 0) > 0;
  }
}

/**
 * Create a user service instance
 */
export function createUserService(db: Database): UserService {
  return new UserService(db);
}
