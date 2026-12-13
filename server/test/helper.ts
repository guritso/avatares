import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import Fastify from 'fastify';
import fp from 'fastify-plugin';
import app from '../src/app';

export async function build(t: TestContext, databaseUrl?: string) {
  const database = databaseUrl ? new URL(databaseUrl) : undefined;
  const uploadDir = await mkdtemp(join(tmpdir(), 'avatares-uploads-'));
  // Each test file runs in a separate Node process. Supply explicit settings so
  // local .env files cannot redirect tests to a developer's database or uploads.
  Object.assign(process.env, {
    DATABASE_HOST: database?.hostname || '127.0.0.1',
    DATABASE_PORT: database?.port || '5432',
    DATABASE_NAME: database
      ? decodeURIComponent(database.pathname.slice(1))
      : 'avatares_test',
    DATABASE_USER: database
      ? decodeURIComponent(database.username)
      : 'avatares_test',
    DATABASE_PASS: database ? decodeURIComponent(database.password) : 'test',
    JWT_SECRET: 'avatares-integration-test-session-secret',
    JWT_SESSION_EXPIRES_IN: '15m',
    REFRESH_TOKEN_EXPIRES_IN: '30d',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GOOGLE_CALLBACK_URL: '',
    ALLOW_REGISTRATION: 'true',
    ADMIN_USER_IDS: '',
    UPLOAD_DIR: uploadDir,
  });

  const server = Fastify();
  t.after(async () => {
    try {
      await server.close();
    } finally {
      await rm(uploadDir, { recursive: true, force: true });
    }
  });
  await server.register(fp(app));
  return server;
}
