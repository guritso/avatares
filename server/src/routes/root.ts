import type { FastifyPluginAsync } from 'fastify';
import type { RootResponse } from '@src/types/api.type';

const root: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.get<{ Reply: RootResponse }>('/', async function (request, reply) {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'avatares-server',
    };
  });
};

export default root;
