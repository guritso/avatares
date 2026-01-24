import type { FastifyPluginAsync } from 'fastify';
import type { RootResponse } from '@common/types/api';

const root: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.get<{ Reply: RootResponse }>('/', async function (request, reply) {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'avataris-server',
    };
  });
};

export default root;
