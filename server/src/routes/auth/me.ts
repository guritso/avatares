import { getAdminIds } from '@src/auth/admin';
import type { MeResponse } from '@src/types/me.type';
import type { FastifyPluginAsync } from 'fastify';

const me: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.get('/options', async () => ({
    registration: fastify.config.ALLOW_REGISTRATION,
    google: fastify.hasDecorator('googleOAuth2'),
  }));
  fastify.get(
    '/me',
    { preHandler: fastify.authenticate },
    async function (request) {
      const userData = request.authUser as MeResponse;
      const { id, username, email, email_hash } = userData;

      return {
        status: 'ok',
        data: {
          isAdmin: (await getAdminIds(fastify)).has(id),
          id,
          username,
          email,
          email_hash,
        },
      };
    }
  );
};

export default me;
