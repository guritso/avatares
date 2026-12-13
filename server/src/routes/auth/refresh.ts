import type { FastifyPluginAsync } from 'fastify';
import ms, { type StringValue } from 'ms';
import crypto from 'crypto';
import { createDatabase, createRefreshTokenService } from '@src/database';

const refresh: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.post('/refresh', async function (request, reply) {
    const refreshToken = request.cookies.refresh_token;

    if (!refreshToken) {
      reply.status(401);
      return { status: 'error', message: 'Unauthorized' };
    }

    const db = createDatabase(fastify);
    const refreshTokenService = createRefreshTokenService(db);

    try {
      const refreshMs = fastify.config.REFRESH_TOKEN_EXPIRES_IN;
      const refreshMaxAge = ms(refreshMs as StringValue) / 1000;
      if (!Number.isFinite(refreshMaxAge) || refreshMaxAge <= 0) {
        throw new Error('Invalid REFRESH_TOKEN_EXPIRES_IN value');
      }

      const refreshTokenHash = crypto
        .createHash('sha256')
        .update(refreshToken)
        .digest('hex');

      const newRefreshToken = crypto.randomBytes(48).toString('base64url');
      const newRefreshTokenHash = crypto
        .createHash('sha256')
        .update(newRefreshToken)
        .digest('hex');
      const newRefreshExpiresAt = new Date(Date.now() + refreshMaxAge * 1000);

      const user = await refreshTokenService.rotate(
        refreshTokenHash,
        newRefreshTokenHash,
        newRefreshExpiresAt
      );

      if (!user) {
        // A sibling tab may have just rotated the same token. Its fresh
        // cookies must survive a late rejection for the previous token.
        reply.status(401);
        return { status: 'error', message: 'Unauthorized' };
      }

      const accessToken = fastify.jwt.sign(user);
      const accessMs = fastify.config.JWT_SESSION_EXPIRES_IN;
      const accessMaxAge = ms(accessMs as StringValue) / 1000;
      if (!Number.isFinite(accessMaxAge) || accessMaxAge <= 0) {
        throw new Error('Invalid JWT_SESSION_EXPIRES_IN value');
      }

      reply.setCookie('auth_token', accessToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: accessMaxAge,
      });
      reply.setCookie('refresh_token', newRefreshToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/',
        maxAge: refreshMaxAge,
      });

      return { status: 'ok', message: 'Token refreshed' };
    } catch (error: any) {
      fastify.log.error(error);
      reply.code(500);
      return { status: 'error', message: 'Internal Server Error' };
    }
  });
};

export default refresh;
