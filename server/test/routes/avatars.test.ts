import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { build } from '../helper';
import { checkKeyManagement, checkKeyAvatarAccess } from './api-key';
import { registerAndLogin, checkIndependentSessions } from './sessions';

const databaseUrl = process.env.AVATARES_TEST_DATABASE_URL;

async function upload(
  app: FastifyInstance,
  credentials: { auth_token: string } | { authorization: string },
  color: string,
  publishIfFirst?: boolean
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
    query:
      publishIfFirst === undefined
        ? {}
        : { publishIfFirst: String(publishIfFirst) },
    cookies: 'auth_token' in credentials ? credentials : undefined,
    headers: {
      'content-type': request.headers.get('content-type')!,
      ...('authorization' in credentials ? credentials : {}),
    },
    payload: Buffer.from(await request.arrayBuffer()),
  });
  assert.equal(response.statusCode, 200, 'avatar upload failed');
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
      assert.equal((await app.inject({ url: '/api/ready' })).statusCode, 200);
      const owner = await registerAndLogin(app, createdUsers);
      const other = await registerAndLogin(app, createdUsers);
      const publicUrl = '/avatar/' + owner.hash + '?size=32';
      const fallback = await app.inject({ url: publicUrl });
      assert.equal(fallback.statusCode, 200);
      assert.equal(Number(fallback.headers['x-ratelimit-limit']), 600);
      assert.match(String(fallback.headers['content-type']), /image\/svg\+xml/);
      assert.match(String(fallback.headers['cache-control']), /no-cache/);

      const red = await upload(app, owner.cookies, 'red');
      assert.equal(red.isCurrent, true);
      const blue = await upload(app, owner.cookies, 'blue');
      assert.equal(blue.isCurrent, false);
      const active = await app.inject({ url: publicUrl });
      assert.equal(active.statusCode, 200);
      const pixels = await sharp(active.rawPayload)
        .removeAlpha()
        .raw()
        .toBuffer();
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
      // Another tab removed the last image while a private upload was open.
      const last = await app.inject({
        method: 'DELETE',
        url: '/api/avatars/' + blue.id,
        cookies: owner.cookies,
      });
      assert.equal(last.statusCode, 200);
      const privateUpload = await upload(app, owner.cookies, 'green', false);
      assert.equal(privateUpload.isCurrent, false);
      const defaultImage = await app.inject({ url: publicUrl });
      assert.equal(defaultImage.payload, fallback.payload);
      assert.equal((await select(privateUpload.id)).statusCode, 200);
      assert.match(
        String((await app.inject({ url: publicUrl })).headers['content-type']),
        /image\/png/
      );
    } finally {
      await app.pg.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
        createdUsers,
      ]);
    }
  }
);

test(
  'only the first concurrent registration becomes admin and remains protected',
  { skip: !databaseUrl },
  async (t) => {
    const app = await build(t, databaseUrl);
    if ((await app.pg.query('SELECT id FROM users LIMIT 1')).rowCount) {
      return t.skip('requires an empty test instance');
    }
    const ids: string[] = [];
    try {
      const accounts = await Promise.all([
        registerAndLogin(app, ids),
        registerAndLogin(app, ids),
      ]);
      const { rows } = await app.pg.query(
        'SELECT id FROM users ORDER BY created_at, id'
      );
      const first = accounts.find((user) => user.id === rows[0].id)!;
      const second = accounts.find((user) => user.id === rows[1].id)!;
      assert.equal(first.isAdmin, true);
      assert.equal(second.isAdmin, false);
      const url = '/api/admin/users';
      const list = await app.inject({ url, cookies: first.cookies });
      assert.equal(list.statusCode, 200);
      assert.deepEqual(
        list.json().users.map((u: { isAdmin: boolean }) => u.isAdmin),
        [false, true]
      );
      assert.equal(
        (await app.inject({ url, cookies: second.cookies })).statusCode,
        403
      );
      app.config.ADMIN_USER_IDS = second.id;
      assert.equal(
        (await app.inject({ url, cookies: first.cookies })).statusCode,
        200
      );
      assert.equal(
        (await app.inject({ url, cookies: second.cookies })).statusCode,
        200
      );
      const protectedFirst = await app.inject({
        url: url + '/' + first.id,
        method: 'PATCH',
        cookies: second.cookies,
        payload: { action: 'suspend' },
      });
      assert.equal(protectedFirst.statusCode, 403);
    } finally {
      await app.pg.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
    }
  }
);

// Run all database cases serially in this test file. The first registration
// test requires an empty instance while it is in progress.
test(
  'independent logins, concurrent refresh, device logout and admin signout',
  { skip: !databaseUrl },
  async (t) => checkIndependentSessions(await build(t, databaseUrl))
);

test(
  'API keys are stable, session-managed and rotated only once per version',
  { skip: !databaseUrl },
  async (t) => checkKeyManagement(await build(t, databaseUrl))
);

test(
  'API keys only access owner avatars and respect account suspension',
  { skip: !databaseUrl },
  async (t) => {
    const app = await build(t, databaseUrl);
    await checkKeyAvatarAccess(app, (headers) =>
      upload(app, headers, 'green', false)
    );
  }
);

test(
  'admin permissions, session revocation and reversible moderation',
  { skip: !databaseUrl },
  async (t) => {
    const app = await build(t, databaseUrl);
    const ids: string[] = [];
    try {
      // Leave the first account separate so removing the configured grant
      // below tests an additional administrator.
      await registerAndLogin(app, ids);
      const admin = await registerAndLogin(app, ids);
      const member = await registerAndLogin(app, ids);
      app.config.ADMIN_USER_IDS = admin.id;
      const url = '/api/admin/users';
      const cookies = admin.cookies;
      const action = (
        action: string,
        id = member.id,
        actor = cookies,
        avatarId?: string
      ) =>
        app.inject({
          method: 'PATCH',
          url: url + '/' + id,
          cookies: actor,
          payload: { action, avatarId },
        });
      assert.equal((await app.inject({ url })).statusCode, 401);
      assert.equal(
        (await app.inject({ url, cookies: member.cookies })).statusCode,
        403
      );
      assert.equal(
        (await action('suspend', admin.id, member.cookies)).statusCode,
        403
      );
      assert.equal(
        (await action('suspend', admin.id.toUpperCase())).statusCode,
        403
      );
      assert.equal((await action('suspend', 'bad')).statusCode, 400);
      assert.equal((await action('suspend', randomUUID())).statusCode, 404);
      assert.equal(
        (await app.inject({ url: '/api/auth/me', cookies })).json().data
          .isAdmin,
        true
      );
      const avatar = await upload(app, member.cookies, 'red');
      const preview = '/api/avatars/' + avatar.id + '?preview=1';
      assert.equal(
        (await app.inject({ url: preview, cookies })).statusCode,
        404
      );
      assert.equal(
        (
          await sharp(
            (await app.inject({ url: preview, cookies: member.cookies }))
              .rawPayload
          ).metadata()
        ).width,
        256
      );
      const list = await app.inject({
        url,
        cookies,
        query: { q: member.credentials.username.toUpperCase() },
      });
      assert.equal(list.statusCode, 200, list.payload);
      assert.equal(list.json().totals.matches, 1);
      assert.equal(list.json().users[0].current_id, avatar.id);
      assert.ok(!list.payload.includes('password_hash'));
      const visible = async () =>
        String(
          (await app.inject({ url: '/avatar/' + member.hash })).headers[
            'content-type'
          ]
        ).includes('png');
      assert.ok(await visible());
      assert.equal((await action('suspend')).statusCode, 200);
      assert.ok(!(await visible()));
      const login = () =>
        app.inject({
          url: '/api/auth/login',
          method: 'POST',
          payload: member.credentials,
        });
      assert.equal((await login()).statusCode, 403);
      assert.equal((await action('restore')).statusCode, 200);
      assert.ok(await visible());
      assert.equal(
        (await app.inject({ url: '/api/auth/me', cookies: member.cookies }))
          .statusCode,
        401
      );
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/auth/refresh',
            cookies: { refresh_token: member.refresh },
          })
        ).statusCode,
        401
      );
      assert.equal(
        (await action('unpublish', member.id, cookies, randomUUID()))
          .statusCode,
        409
      );
      assert.equal(
        (await action('unpublish', member.id, cookies, avatar.id)).statusCode,
        200
      );
      assert.ok(!(await visible()));
      const session = await login();
      const refreshed = await app.inject({
        method: 'POST',
        url: '/api/auth/refresh',
        cookies: {
          refresh_token: session.cookies.find(
            (c) => c.name === 'refresh_token'
          )!.value,
        },
      });
      assert.equal(refreshed.statusCode, 200, refreshed.payload);
      const me = () =>
        app.inject({
          url: '/api/auth/me',
          cookies: {
            auth_token: refreshed.cookies.find((c) => c.name === 'auth_token')!
              .value,
          },
        });
      assert.equal((await me()).statusCode, 200);
      assert.equal((await action('signout')).statusCode, 200);
      assert.equal((await me()).statusCode, 401);
      app.config.ADMIN_USER_IDS = '';
      assert.equal((await app.inject({ url, cookies })).statusCode, 403);
    } finally {
      await app.pg.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
    }
  }
);

test(
  'Google callback checks verification and suspension and logout revokes access',
  { skip: !databaseUrl },
  async (t) => {
    const app = await build(t, databaseUrl);
    app.decorate('googleOAuth2', {
      getAccessTokenFromAuthorizationCodeFlow: async () => ({
        token: { access_token: 'test' },
      }),
    });
    const email = 'qa_' + randomUUID() + '@example.test';
    let verified = false;
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ email, email_verified: verified })
    );
    const callback = () => app.inject({ url: '/api/auth/google/callback' });
    try {
      assert.equal(
        (await app.inject({ url: '/api/auth/options' })).json().google,
        true
      );
      assert.equal((await callback()).headers.location, '/login?error=google');
      verified = true;
      app.config.ALLOW_REGISTRATION = false;
      assert.equal((await callback()).headers.location, '/login?error=closed');
      app.config.ALLOW_REGISTRATION = true;
      const response = await callback();
      assert.equal(response.headers.location, '/dashboard');
      const cookies = Object.fromEntries(
        response.cookies.map((c) => [c.name, c.value])
      );
      const me = () => app.inject({ url: '/api/auth/me', cookies });
      assert.equal((await me()).json().data.email, email);
      const credential = await app.inject({
        url: '/api/auth/api-key',
        cookies,
      });
      assert.equal(credential.statusCode, 200);
      assert.ok(credential.json().data.key.startsWith('avk_'));
      assert.equal(
        (await app.inject({ url: '/api/auth/logout', method: 'POST', cookies }))
          .statusCode,
        200
      );
      assert.equal((await me()).statusCode, 401);
      await app.pg.query('UPDATE users SET suspended_at=now() WHERE email=$1', [
        email,
      ]);
      assert.equal(
        (await callback()).headers.location,
        '/login?error=suspended'
      );
    } finally {
      await app.pg.query('DELETE FROM users WHERE email=$1', [email]);
    }
  }
);
