import { FastifyPluginAsync } from 'fastify'
import type { ApiResponse } from '@common/types/ping'

const example: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.get('/', async function (request, reply) {
    const response: ApiResponse = {
      status:"OK",
      message: 'Hello World',
      timestamp: new Date().toISOString()
    }
    return response;
  })
}

export default example
