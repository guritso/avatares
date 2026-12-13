import { test } from 'node:test';
import * as assert from 'node:assert';
import { build } from '../helper';

test('root endpoint returns ok', async (t) => {
  const app = await build(t);

  const res = await app.inject({
    url: '/api',
  });

  const payload = JSON.parse(res.payload);
  assert.equal(payload.status, 'ok');
  assert.equal(payload.service, 'avatares-server');
  assert.ok(payload.timestamp);
});

test('readiness reports an unusable session schema without exposing SQL errors', async (t) => {
  const app = await build(t);
  const database: Pick<typeof app.pg, 'query'> = app.pg;
  t.mock.method(database, 'query', async () => {
    throw new Error('column u.suspended_at does not exist');
  });

  const res = await app.inject({ url: '/api/ready' });
  assert.equal(res.statusCode, 503);
  assert.equal(res.json().status, 'error');
  assert.doesNotMatch(res.payload, /suspended_at/);
});

test('public sign-in options and closed registration never grant access', async (t) => {
  const app = await build(t);
  app.config.ALLOW_REGISTRATION = false;
  const options = await app.inject({ url: '/api/auth/options' });
  assert.deepStrictEqual(options.json(), {
    registration: false,
    google: false,
  });
  assert.match(String(options.headers['cache-control']), /no-store/);
  const signup = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      username: 'new_member',
      email: 'member@example.test',
      password: 'TestPassword1',
      isAdmin: true,
    },
  });
  assert.equal(signup.statusCode, 403);
  const admin = await app.inject({ url: '/api/admin/users' });
  assert.equal(admin.statusCode, 401);
});
