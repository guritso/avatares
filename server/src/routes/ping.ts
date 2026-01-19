import { FastifyInstance } from 'fastify';
import type { ApiResponse } from '@common/types/ping'

export async function pingRoutes(fastify: FastifyInstance) {
  fastify.get('/api/hello', async (request, reply) => {
    const response: ApiResponse = {
      status: 'ok',
      message: 'Hello World',
      timestamp: new Date().toISOString(),
    };

    return response;
  });
}
