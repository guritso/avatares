import assert from 'node:assert/strict';
import { mkdtemp, readdir, stat, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApiKeys } from '../src/auth/api-key';
import { Database } from '../src/database';
import Fastify from 'fastify';

test('concurrent starts create one private signing secret and refuse a corrupt one', async (t) => {
  const volume = await mkdtemp(join(tmpdir(), 'avatares-keys-'));
  const app = Fastify();
  t.after(async () => {
    await app.close();
    await rm(volume, { force: true, recursive: true });
  });

  const db = new Database(app);
  t.mock.method(db, 'queryOne', async () => ({
    api_key_seed: Buffer.alloc(32, 1),
    version: 'v1',
  }));
  const workers = await Promise.all(
    Array.from({ length: 5 }, () => createApiKeys(db, volume))
  );
  const keys = await Promise.all(
    workers.map((worker) => worker.current('owner'))
  );
  assert.ok(keys.every((entry) => entry?.key === keys[0]?.key));
  const dir = join(volume, '.avatares');
  const secret = join(dir, 'api-key.secret');
  assert.deepEqual(await readdir(dir), ['api-key.secret']);
  const info = await stat(secret);
  assert.equal(info.size, 32);
  if (process.platform !== 'win32') {
    assert.equal(info.mode & 0o077, 0);
    assert.equal((await stat(dir)).mode & 0o077, 0);
  }

  await writeFile(secret, '');
  await assert.rejects(createApiKeys(db, volume), /Invalid API signing secret/);
  assert.equal((await stat(secret)).size, 0);
});
