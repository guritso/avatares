import type { FastifyPluginAsync } from 'fastify';
import crypto from 'crypto';
import { createDatabase, createRefreshTokenService } from '@src/database';

type Session = { sid: string; id: string };

const logout: FastifyPluginAsync = async (fastify): Promise<void> => {
  const refreshTokenService = createRefreshTokenService(
    createDatabase(fastify)
  );
  fastify.post('/logout', async function (request, reply) {
    const refreshToken = request.cookies.refresh_token;
    const accessToken = request.cookies.auth_token;
    try {
      if (refreshToken) {
        const refreshTokenHash = crypto
          .createHash('sha256')
          .update(refreshToken)
          .digest('hex');
        await refreshTokenService.revokeByHash(refreshTokenHash);
      } else if (accessToken) {
        // The refresh cookie may have been removed or withheld. A valid
        // signed access cookie still identifies just this browser's session.
        let session: Session | undefined;
        try {
          session = fastify.jwt.verify<Session>(accessToken);
        } catch {
          // Expired or invalid cookies should still be cleared below.
        }
        if (session?.sid && session.id)
          await refreshTokenService.revokeById(session.sid, session.id);
      }
    } catch (error) {
      fastify.log.error(error);
      return reply.code(503).send({
        status: 'error',
        message: 'Unable to revoke session. Try again.',
      });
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
