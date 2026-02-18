import type { MeResponse } from '@src/types/me.type';
import type { FastifyPluginAsync } from 'fastify';

const me: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.get('/me', { preHandler: fastify.authenticate }, async function (request) {
    const userData = request.authUser as MeResponse;
    const { id, username, email, email_hash } = userData;

    return {
      status: 'ok',
      data: {
        id,
        username,
        email,
        email_hash,
      },
    };
  });
};

export default me;
