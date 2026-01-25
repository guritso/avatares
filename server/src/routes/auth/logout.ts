import type { FastifyPluginAsync } from 'fastify';

const logout: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.post('/logout', async function (request, reply) {
    reply.clearCookie('auth_token', { path: '/' });

    return {
      status: 'ok',
      message: 'Logout successful',
    };
  });
};

export default logout;
