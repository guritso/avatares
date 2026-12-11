import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { build } from '../helper';

const databaseUrl = process.env.AVATARES_TEST_DATABASE_URL;

async function registerAndLogin(app: FastifyInstance, createdUsers: string[]) {
  const username = 'avatar_' + randomUUID().slice(0, 8);
  const credentials = { username, password: 'TestAvatars123' };
  const registration = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { ...credentials, email: username + '@example.test' },
  });
  assert.equal(registration.statusCode, 200, registration.payload);
  createdUsers.push(registration.json().id);

  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: credentials,
  });
  assert.equal(login.statusCode, 200, login.payload);
  const session = login.cookies.find((cookie) => cookie.name === 'auth_token');
  assert.ok(session);
  const cookies = { auth_token: session.value };
  const me = await app.inject({ url: '/api/auth/me', cookies });
  assert.equal(me.statusCode, 200, me.payload);
  return { cookies, hash: me.json().data.email_hash };
}

async function upload(
  app: FastifyInstance,
  cookies: { auth_token: string },
  color: string
) {
  const image = await sharp({
    create: { width: 4, height: 3, channels: 3, background: color },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.append(
    'file',
    new Blob([new Uint8Array(image)], { type: 'image/png' }),
    'avatar.png'
  );
  const request = new Request('http://localhost', {
    method: 'POST',
    body: form,
  });
  const response = await app.inject({
    method: 'POST',
    url: '/api/avatars',
    cookies,
    headers: { 'content-type': request.headers.get('content-type')! },
    payload: Buffer.from(await request.arrayBuffer()),
  });
  assert.equal(response.statusCode, 200, response.payload);
  const { id, width, height } = response.json().data;
  assert.deepEqual([width, height], [4, 3]);
  return { id, image, isCurrent: response.json().data.is_current };
}

test(
  'avatar selection updates the public image and keeps originals private',
  {
    skip: databaseUrl
      ? false
      : 'set AVATARES_TEST_DATABASE_URL to an initialized test database',
  },
  async (t) => {
    const app = await build(t, databaseUrl);
    const createdUsers: string[] = [];
    try {
      const owner = await registerAndLogin(app, createdUsers);
      const other = await registerAndLogin(app, createdUsers);
      const publicUrl = '/avatar/' + owner.hash + '?size=32';
      const fallback = await app.inject({ url: publicUrl });
      assert.equal(fallback.statusCode, 200);
      assert.match(String(fallback.headers['content-type']), /image\/svg\+xml/);
      assert.match(String(fallback.headers['cache-control']), /no-cache/);

      const red = await upload(app, owner.cookies, 'red');
      assert.equal(red.isCurrent, true);
      const blue = await upload(app, owner.cookies, 'blue');
      assert.equal(blue.isCurrent, false);
      const active = await app.inject({ url: publicUrl });
      assert.equal(active.statusCode, 200);
      const pixels = await sharp(active.rawPayload).removeAlpha().raw().toBuffer();
      assert.deepEqual([...pixels.subarray(0, 3)], [255, 0, 0]);

      const simultaneous = await Promise.all([
        upload(app, other.cookies, 'red'),
        upload(app, other.cookies, 'blue'),
      ]);
      assert.equal(simultaneous.filter((avatar) => avatar.isCurrent).length, 1);
      await app.pg.query(
        'UPDATE avatars SET width = 0, height = 0 WHERE id = $1',
        [red.id]
      );
      const repaired = await app.inject({
        url: '/api/avatars',
        cookies: owner.cookies,
      });
      assert.equal(repaired.statusCode, 200);
      const legacy = repaired
        .json()
        .data.find((avatar: { id: string }) => avatar.id === red.id);
      assert.deepEqual([legacy.width, legacy.height], [4, 3]);

      const privateUrl = '/api/avatars/' + red.id;
      const original = await app.inject({
        url: privateUrl,
        cookies: owner.cookies,
      });
      assert.equal(original.statusCode, 200);
      assert.deepEqual(original.rawPayload, red.image);
      assert.match(String(original.headers['cache-control']), /private/);
      assert.match(String(original.headers['cache-control']), /no-store/);
      assert.equal((await app.inject({ url: privateUrl })).statusCode, 401);
      assert.equal(
        (await app.inject({ url: privateUrl, cookies: other.cookies }))
          .statusCode,
        404
      );

      const select = (id: string, cookies = owner.cookies) =>
        app.inject({
          method: 'PATCH',
          url: '/api/avatars/' + id + '/current',
          cookies,
        });
      assert.equal((await select(red.id, other.cookies)).statusCode, 404);
      let validator = '';
      for (const [id, rgb] of [
        [red.id, [255, 0, 0]],
        [blue.id, [0, 0, 255]],
      ] as const) {
        assert.equal((await select(id)).statusCode, 200);
        const current = await app.inject({
          url: publicUrl,
          headers: { 'if-none-match': validator },
        });
        assert.equal(current.statusCode, 200);
        validator = String(current.headers.etag);
        const unchanged = await app.inject({
          url: publicUrl,
          headers: { 'if-none-match': validator },
        });
        assert.equal(unchanged.statusCode, 304);
        assert.equal(unchanged.payload, '');
        assert.match(String(current.headers['cache-control']), /no-cache/);
        const { data, info } = await sharp(current.rawPayload)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        assert.deepEqual([info.width, info.height], [32, 32]);
        assert.deepEqual([...data.subarray(0, 3)], rgb);
      }

      assert.equal((await select(randomUUID())).statusCode, 404);
      const afterMissing = await app.inject({
        url: '/api/avatars',
        cookies: owner.cookies,
      });
      assert.equal(
        afterMissing
          .json()
          .data.find((avatar: { is_current: boolean }) => avatar.is_current).id,
        blue.id
      );

      const selections = await Promise.all([select(red.id), select(blue.id)]);
      assert.deepEqual(
        selections.map((res) => res.statusCode),
        [200, 200]
      );
      const list = await app.inject({
        url: '/api/avatars',
        cookies: owner.cookies,
      });
      assert.equal(list.statusCode, 200);
      assert.equal(
        list
          .json()
          .data.filter((avatar: { is_current: boolean }) => avatar.is_current)
          .length,
        1
      );
      // This size was never requested by the public route.
      const directory = join(process.env.UPLOAD_DIR!, 'thumbnails', red.id);
      await t.waitFor(async () => {
        const preview = await sharp(
          await readFile(join(directory, '80.png'))
        ).metadata();
        assert.equal(preview.width, 80);
      });
      const removed = await app.inject({
        method: 'DELETE',
        url: '/api/avatars/' + red.id,
        cookies: owner.cookies,
      });
      assert.equal(removed.statusCode, 200);
      await assert.rejects(stat(directory), { code: 'ENOENT' });
    } finally {
      await app.pg.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
        createdUsers,
      ]);
    }
  }
);
