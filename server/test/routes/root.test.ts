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
