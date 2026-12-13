import type { FastifyInstance, FastifyReply } from 'fastify';
import type { MeResponse } from '@src/types/me.type';
import ms, { type StringValue } from 'ms';
import crypto from 'crypto';
import { createDatabase, createRefreshTokenService } from '@src/database';

export async function issueSession(
  fastify: FastifyInstance,
  reply: FastifyReply,
  user: MeResponse
): Promise<void> {
  const accessMs = fastify.config.JWT_SESSION_EXPIRES_IN;
  const accessMaxAge = ms(accessMs as StringValue) / 1000;
  const refreshMs = fastify.config.REFRESH_TOKEN_EXPIRES_IN;
  const refreshMaxAge = ms(refreshMs as StringValue) / 1000;

  if (!Number.isFinite(accessMaxAge) || accessMaxAge <= 0) {
    throw new Error('Invalid JWT_SESSION_EXPIRES_IN value');
  }
  if (!Number.isFinite(refreshMaxAge) || refreshMaxAge <= 0) {
    throw new Error('Invalid REFRESH_TOKEN_EXPIRES_IN value');
  }

  const refreshToken = crypto.randomBytes(48).toString('base64url');
  const refreshTokenHash = crypto
    .createHash('sha256')
    .update(refreshToken)
    .digest('hex');
  const refreshExpiresAt = new Date(Date.now() + refreshMaxAge * 1000);

  const db = createDatabase(fastify);
  const refreshTokenService = createRefreshTokenService(db);
  // A login on another device gets its own session. Only moderation revokes
  // all of the account's sessions together.
  const sid = await refreshTokenService.create(
    user.id,
    refreshTokenHash,
    refreshExpiresAt
  );
  const token = fastify.jwt.sign({ ...user, sid });

  reply.setCookie('auth_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: accessMaxAge,
  });
  reply.setCookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: refreshMaxAge,
  });
}
