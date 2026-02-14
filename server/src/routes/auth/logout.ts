import type { FastifyPluginAsync } from 'fastify';
import crypto from 'crypto';
import { createDatabase, createRefreshTokenService } from '@src/database';

const logout: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.post('/logout', async function (request, reply) {
    const refreshToken = request.cookies.refresh_token;

    if (refreshToken) {
      try {
        const refreshTokenHash = crypto
          .createHash('sha256')
          .update(refreshToken)
          .digest('hex');
        const db = createDatabase(fastify);
        const refreshTokenService = createRefreshTokenService(db);
        await refreshTokenService.revokeByHash(refreshTokenHash);
      } catch (error) {
        fastify.log.error(error);
      }
    }

    reply.clearCookie('auth_token', { path: '/' });
    reply.clearCookie('refresh_token', { path: '/' });

    return {
      status: 'ok',
      message: 'Logout successful',
    };
  });
};

export default logout;
