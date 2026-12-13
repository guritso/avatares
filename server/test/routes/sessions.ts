import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

export async function registerAndLogin(
  app: FastifyInstance,
  createdUsers: string[]
) {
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
  return {
    cookies,
    isAdmin: me.json().data.isAdmin,
    hash: me.json().data.email_hash,
    id: me.json().data.id,
    credentials,
    refresh: login.cookies.find((c) => c.name === 'refresh_token')!.value,
  };
}

export async function checkIndependentSessions(app: FastifyInstance) {
  const ids: string[] = [];
  try {
    const admin = await registerAndLogin(app, ids);
    app.config.ADMIN_USER_IDS = admin.id;
    const member = await registerAndLogin(app, ids);
    const desktop = { ...member.cookies, refresh_token: member.refresh };
    const login = async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: member.credentials,
      });
      assert.equal(res.statusCode, 200, res.payload);
      return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
    };
    const me = (cookies: Record<string, string>) =>
      app.inject({ url: '/api/auth/me', cookies });
    const refresh = (cookies: Record<string, string>) =>
      app.inject({ method: 'POST', url: '/api/auth/refresh', cookies });
    const logout = (cookies: Record<string, string>) =>
      app.inject({ method: 'POST', url: '/api/auth/logout', cookies });

    const phone = await login();
    assert.equal((await me(desktop)).statusCode, 200);
    assert.equal((await me(phone)).statusCode, 200);

    // Two tabs send the same cookies. Only one may rotate, and its cookies
    // must survive the other response arriving last.
    const attempts = await Promise.all([refresh(desktop), refresh(desktop)]);
    const winner = attempts.find((r) => r.statusCode === 200);
    const late = attempts.find((r) => r.statusCode === 401);
    assert.ok(winner);
    assert.ok(late);
    assert.equal(late.headers['set-cookie'], undefined);
    const next = Object.fromEntries(
      winner.cookies.map((c) => [c.name, c.value])
    );
    assert.notEqual(next.refresh_token, desktop.refresh_token);
    assert.equal((await me(desktop)).statusCode, 401);
    assert.equal((await me(next)).statusCode, 200);

    assert.equal((await logout(phone)).statusCode, 200);
    assert.equal((await me(phone)).statusCode, 401);
    assert.equal((await refresh(phone)).statusCode, 401);
    assert.equal((await me(next)).statusCode, 200);

    const tablet = await login();
    assert.equal(
      (await logout({ auth_token: tablet.auth_token })).statusCode,
      200
    );
    assert.equal((await me(tablet)).statusCode, 401);
    assert.equal((await refresh(tablet)).statusCode, 401);
    assert.equal((await me(next)).statusCode, 200);

    const other = await login();
    const signout = await app.inject({
      method: 'PATCH',
      url: '/api/admin/users/' + member.id,
      cookies: admin.cookies,
      payload: { action: 'signout' },
    });
    assert.equal(signout.statusCode, 200, signout.payload);
    for (const session of [next, other]) {
      assert.equal((await me(session)).statusCode, 401);
      assert.equal((await refresh(session)).statusCode, 401);
    }
    assert.equal((await me(admin.cookies)).statusCode, 200);
  } finally {
    await app.pg.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
  }
}
