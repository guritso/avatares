import { FastifyPluginAsync } from 'fastify'

const health: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.get('/', async function (request, reply) {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'avataris-server'
    }
  })
}

export default health
