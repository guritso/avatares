import {
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Database } from '@src/database';
import type { MeResponse } from '@src/types/me.type';

// Keep the signing secret separate from the database and from session JWTs.
// The server's private data volume persists across container replacements.
async function signingSecret(volume: string): Promise<Buffer> {
  const dir = join(volume, '.avatares');
  const path = join(dir, 'api-key.secret');
  try {
    return await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temporary = join(dir, randomUUID());
  await writeFile(temporary, randomBytes(32), { flag: 'wx', mode: 0o600 });
  try {
    // Publish a complete secret exactly once, even if two workers start together.
    await link(temporary, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  } finally {
    await unlink(temporary);
  }
  return readFile(path);
}

const keyPattern =
  /^avk_([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.[0-9a-zA-Z_-]{43}$/;
const keyFields =
  "api_key_seed, encode(sha256(api_key_seed), 'hex') AS version";
type KeyRow = { api_key_seed: Buffer; version: string };

export async function createApiKeys(db: Database, volume: string) {
  const secret = await signingSecret(volume);
  if (secret.length !== 32) throw new Error('Invalid API signing secret');

  function derive(id: string, seed: Buffer) {
    const signature = createHmac('sha256', secret)
      .update('avatares:api-key:v1:' + id)
      .update(seed)
      .digest('base64url');
    return 'avk_' + id + '.' + signature;
  }

  return {
    async current(id: string) {
      const row = await db.queryOne<KeyRow>(
        `SELECT ${keyFields} FROM users WHERE id=$1 AND suspended_at IS NULL`,
        [id]
      );
      return row && { key: derive(id, row.api_key_seed), version: row.version };
    },

    async rotate(id: string, version: string) {
      // The version is an optimistic lock. A stale tab cannot rotate twice.
      const row = await db.queryOne<KeyRow>(
        `UPDATE users SET api_key_seed=gen_random_bytes(32), updated_at=now()
         WHERE id=$1 AND suspended_at IS NULL AND sha256(api_key_seed)=decode($2,'hex')
         RETURNING ${keyFields}`,
        [id, version]
      );
      return row && { key: derive(id, row.api_key_seed), version: row.version };
    },

    async authenticate(key: string): Promise<MeResponse | null> {
      const match = keyPattern.exec(key);
      if (!match) return null;
      const row = await db.queryOne<MeResponse & { api_key_seed: Buffer }>(
        `SELECT id, username, email, email_hash, api_key_seed FROM users
         WHERE id=$1 AND suspended_at IS NULL`,
        [match[1]]
      );
      if (!row) return null;
      const { api_key_seed, ...user } = row;
      const expected = derive(user.id, api_key_seed);
      return timingSafeEqual(Buffer.from(key), Buffer.from(expected))
        ? user
        : null;
    },
  };
}

export type ApiKeys = Awaited<ReturnType<typeof createApiKeys>>;
