import assert from 'node:assert/strict';
import { createApiKeys } from '../../src/auth/api-key';
import { createDatabase } from '../../src/database';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { registerAndLogin } from './sessions';

const endpoint = '/api/auth/api-key';
const rotate = endpoint + '/rotate';
const avatars = '/api/avatars';
const directory = '/api/admin/users';
type ApiKey = { key: string; version: string };
const bearer = (key: string) => ({ authorization: 'Bearer ' + key });

// Never include a secret or a full credential response in assertion output.
function readKey(response: LightMyRequestResponse): ApiKey {
  assert.equal(response.statusCode, 200);
  assert.match(String(response.headers['cache-control']), /no-store/);
  const { status, data } = response.json();
  assert.equal(status, 'ok');
  assert.ok(typeof data?.key === 'string' && data.key.length > 0);
  assert.ok(typeof data.version === 'string' && data.version.length > 0);
  return data;
}

function sameKey(a: ApiKey, b: ApiKey) {
  assert.ok(
    a.key === b.key && a.version === b.version,
    'API key changed unexpectedly'
  );
}

export async function checkKeyManagement(app: FastifyInstance) {
  const ids: string[] = [];
  try {
    const admin = await registerAndLogin(app, ids);
    app.config.ADMIN_USER_IDS = admin.id;
    const member = await registerAndLogin(app, ids);
    const get = async (cookies: { auth_token: string }) =>
      readKey(await app.inject({ url: endpoint, cookies }));
    const original = await get(member.cookies);
    const adminKey = await get(admin.cookies);
    const restarted = await createApiKeys(
      createDatabase(app),
      process.env.UPLOAD_DIR!
    );
    assert.equal((await restarted.authenticate(original.key))?.id, member.id);
    assert.ok(
      original.key !== adminKey.key,
      'Accounts must have distinct keys'
    );
    sameKey(original, await get(member.cookies));

    const me = await app.inject({
      url: '/api/auth/me',
      cookies: member.cookies,
    });
    const users = await app.inject({
      url: directory,
      cookies: admin.cookies,
      query: { q: member.credentials.username },
    });
    for (const response of [me, users]) {
      assert.equal(response.statusCode, 200);
      assert.ok(!response.payload.includes(original.key));
      assert.ok(!response.payload.includes(adminKey.key));
    }
    assert.equal(users.json().users[0]?.id, member.id);

    assert.equal((await app.inject({ url: endpoint })).statusCode, 401);
    // A different tab has logged in with another account's cookies.
    const wrongAccount = { 'x-account-id': admin.id };
    assert.equal(
      (
        await app.inject({
          url: endpoint,
          cookies: member.cookies,
          headers: wrongAccount,
        })
      ).statusCode,
      401
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: rotate,
          cookies: member.cookies,
          headers: wrongAccount,
          payload: { version: original.version },
        })
      ).statusCode,
      401
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: rotate,
          payload: { version: original.version },
        })
      ).statusCode,
      401
    );
    // Even an administrator's key grants only avatar access. Explicit
    // Authorization must never silently fall back to an ambient cookie.
    for (const cookies of [undefined, admin.cookies]) {
      const invalid = bearer('invalid');
      for (const headers of [bearer(adminKey.key), invalid]) {
        for (const url of [directory, endpoint, '/api/auth/me']) {
          assert.equal(
            (await app.inject({ url, headers, cookies })).statusCode,
            401,
            url
          );
        }
        const rejected = await app.inject({
          method: 'POST',
          url: rotate,
          headers,
          cookies,
          payload: { version: adminKey.version },
        });
        assert.equal(rejected.statusCode, 401);
      }
      const tampered =
        original.key.slice(0, -1) + (original.key.endsWith('A') ? 'B' : 'A');
      for (const headers of [
        invalid,
        { authorization: 'Basic invalid' },
        bearer(tampered),
        bearer(original.key.replace(member.id, admin.id)),
      ]) {
        assert.equal(
          (await app.inject({ url: avatars, headers, cookies })).statusCode,
          401
        );
      }
      const moderation = await app.inject({
        method: 'PATCH',
        url: directory + '/' + member.id,
        payload: { action: 'signout' },
        headers: bearer(adminKey.key),
        cookies,
      });
      assert.equal(moderation.statusCode, 401);
    }

    const change = (payload?: object) =>
      app.inject({
        method: 'POST',
        url: rotate,
        cookies: member.cookies,
        payload,
      });
    for (const payload of [undefined, {}, { version: '' }, { version: {} }]) {
      assert.equal((await change(payload)).statusCode, 400);
    }
    sameKey(original, await get(member.cookies));

    const request = { version: original.version };
    const attempts = await Promise.all([change(request), change(request)]);
    assert.deepEqual(attempts.map((r) => r.statusCode).sort(), [200, 409]);
    const next = readKey(attempts.find((r) => r.statusCode === 200)!);
    assert.ok(next.key !== original.key && next.version !== original.version);
    assert.equal(await restarted.authenticate(original.key), null);
    assert.equal((await restarted.authenticate(next.key))?.id, member.id);
    const stale = await change(request);
    assert.equal(stale.statusCode, 409);
    assert.ok(!stale.payload.includes(next.key));
    sameKey(next, await get(member.cookies));
    sameKey(adminKey, await get(admin.cookies));
    for (const cookies of [undefined, member.cookies]) {
      const expired = await app.inject({
        url: avatars,
        headers: bearer(original.key),
        cookies,
      });
      assert.equal(expired.statusCode, 401);
    }
    assert.equal(
      (await app.inject({ url: avatars, headers: bearer(next.key) }))
        .statusCode,
      200
    );
  } finally {
    await app.pg.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
  }
}

export async function checkKeyAvatarAccess(
  app: FastifyInstance,
  uploadPrivate: (headers: {
    authorization: string;
  }) => Promise<{ id: string; image: Buffer; isCurrent: boolean }>
) {
  const ids: string[] = [];
  try {
    const admin = await registerAndLogin(app, ids);
    app.config.ADMIN_USER_IDS = admin.id;
    const owner = await registerAndLogin(app, ids);
    const headersFor = async (cookies: { auth_token: string }) =>
      bearer(readKey(await app.inject({ url: endpoint, cookies })).key);
    const headers = await headersFor(owner.cookies);
    const other = await headersFor(admin.cookies);
    const photo = await uploadPrivate(headers);
    assert.equal(photo.isCurrent, false);
    const image = avatars + '/' + photo.id;
    const select = image + '/current';
    const list = await app.inject({
      url: avatars,
      headers,
      cookies: admin.cookies,
    });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().data.length, 1);
    assert.equal(list.json().data[0].id, photo.id);
    const theirs = await app.inject({ url: avatars, headers: other });
    assert.equal(theirs.statusCode, 200);
    assert.equal(theirs.json().data.length, 0);
    const original = await app.inject({ url: image, headers });
    assert.equal(original.statusCode, 200);
    assert.ok(original.rawPayload.equals(photo.image));
    for (const [method, url] of [
      ['GET', image],
      ['GET', image + '?preview=1'],
      ['PATCH', select],
      ['DELETE', image],
    ] as const) {
      const denied = await app.inject({ method, url, headers: other });
      assert.equal(denied.statusCode, 404, method + ' ' + url);
    }
    assert.equal(
      (await app.inject({ method: 'PATCH', url: select, headers })).statusCode,
      200
    );
    assert.equal(
      (await app.inject({ url: avatars, cookies: owner.cookies })).json()
        .data[0].is_current,
      true
    );

    const logout = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      cookies: { ...owner.cookies, refresh_token: owner.refresh },
    });
    assert.equal(logout.statusCode, 200);
    assert.equal(
      (await app.inject({ url: endpoint, cookies: owner.cookies })).statusCode,
      401
    );
    assert.equal((await app.inject({ url: image, headers })).statusCode, 200);

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: owner.credentials,
    });
    assert.equal(login.statusCode, 200);
    const cookie = login.cookies.find((entry) => entry.name === 'auth_token');
    assert.ok(cookie);
    const recovered = await headersFor({ auth_token: cookie.value });
    assert.ok(recovered.authorization === headers.authorization);

    const moderate = (action: string) =>
      app.inject({
        method: 'PATCH',
        url: directory + '/' + owner.id,
        cookies: admin.cookies,
        payload: { action },
      });
    assert.equal((await moderate('suspend')).statusCode, 200);
    for (const url of [avatars, image]) {
      const denied = await app.inject({ url, headers });
      assert.ok(
        [401, 403].includes(denied.statusCode),
        'Suspended account retained API access'
      );
    }
    assert.equal((await moderate('restore')).statusCode, 200);
    assert.equal(
      (await app.inject({ method: 'DELETE', url: image, headers })).statusCode,
      200
    );
    const final = await app.inject({ url: avatars, headers });
    assert.equal(final.statusCode, 200);
    assert.equal(final.json().data.length, 0);
  } finally {
    await app.pg.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
  }
}
