import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ThumbnailCache } from '../../src/images/thumbnail-cache';

test('overlapping requests share the generation and later processes reuse the disk file', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'avatar-cache-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cache = new ThumbnailCache(dir);
  const pixels = Buffer.from('thumbnail');
  let calls = 0;
  const generate = async () => {
    calls++;
    return pixels;
  };
  const [one, two] = await Promise.all([
    cache.get('avatar', 80, 'gif', generate),
    cache.get('avatar', 80, 'gif', generate),
  ]);
  assert.deepEqual(one, two);
  assert.deepEqual(
    await new ThumbnailCache(dir).get('avatar', 80, 'gif', generate),
    pixels
  );
  assert.equal(calls, 1);
  await cache.get('avatar', 32, 'gif', generate);
  await cache.remove('avatar');
  await assert.rejects(readFile(join(dir, 'thumbnails', 'avatar', '32.gif')), {
    code: 'ENOENT',
  });
  await assert.rejects(readFile(join(dir, 'thumbnails', 'avatar', '80.gif')), {
    code: 'ENOENT',
  });
});

test('deleting during generation does not republish a thumbnail', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'avatar-delete-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cache = new ThumbnailCache(dir);
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<Buffer>();
  const pending = cache.get('deleted', 80, 'gif', async () => {
    started.resolve();
    return finish.promise;
  });
  await started.promise;
  await cache.remove('deleted');
  finish.resolve(Buffer.from('thumbnail'));
  await assert.rejects(pending, { code: 'ENOENT' });
  await assert.rejects(readFile(join(dir, 'thumbnails', 'deleted', '80.gif')), {
    code: 'ENOENT',
  });
});
