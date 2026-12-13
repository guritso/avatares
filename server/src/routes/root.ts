import type { FastifyPluginAsync } from 'fastify';
import type { RootResponse } from '@src/types/api.type';

const root: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  // A running HTTP server alone does not mean sessions can be issued.
  fastify.get('/ready', async function (request, reply) {
    try {
      await fastify.pg.query(
        'SELECT u.suspended_at, u.api_key_seed, rt.revoked_at FROM users u JOIN refresh_tokens rt ON u.id = rt.user_id LIMIT 0'
      );
      return { status: 'ok' };
    } catch (error) {
      request.log.error(
        { err: error },
        'Check the database connection and session tables'
      );
      return reply.code(503).send({
        status: 'error',
        message: 'Database unavailable or schema out of date',
      });
    }
  });
  fastify.get<{ Reply: RootResponse }>('/', async function (request, reply) {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'avatares-server',
    };
  });
};

export default root;
