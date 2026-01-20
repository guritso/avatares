import { test } from 'node:test'
import * as assert from 'node:assert'
import { build } from '../helper'

test('example is loaded', async (t) => {
  const app = await build(t)

  const res = await app.inject({
    url: '/api/example'
  })

  const payload = JSON.parse(res.payload)
  assert.equal(payload.status, 'OK')
  assert.equal(payload.message, 'Hello World')
  assert.ok(payload.timestamp)
})
