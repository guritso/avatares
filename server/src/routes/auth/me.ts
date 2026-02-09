import type { MeResponse } from '@src/types/me.type';
import type { FastifyPluginAsync } from 'fastify';

const me: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.get('/me', async function (request, reply) {
    const authToken = request.cookies.auth_token;

    if (!authToken) {
      reply.status(401);
      return {
        status: 'error',
        message: 'Unauthorized',
      };
    }

    const userData: MeResponse = fastify.jwt.verify(authToken);

    const { id, username, email, email_hash } = userData;

    if (!id || !username || !email || !email_hash) {
      reply.status(401);
      return {
        status: 'error',
        message: 'Unauthorized',
      };
    }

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
