import type { FastifyPluginAsync } from 'fastify';

const apiKey: FastifyPluginAsync = async (server) => {
  server.get(
    '/api-key',
    { onRequest: server.authenticate },
    async (request, reply) => {
      const data = await server.apiKeys.current(request.authUser!.id);
      if (!data)
        return reply
          .code(401)
          .send({ status: 'error', message: 'Unauthorized' });
      return { status: 'ok', data };
    }
  );

  server.post<{ Body: { version: string } }>(
    '/api-key/rotate',
    {
      onRequest: server.authenticate,
      schema: {
        body: {
          type: 'object',
          required: ['version'],
          additionalProperties: false,
          properties: {
            version: { type: 'string', pattern: '^[a-f0-9]{64}$' },
          },
        },
      },
    },
    async (request, reply) => {
      const data = await server.apiKeys.rotate(
        request.authUser!.id,
        request.body.version
      );
      if (!data)
        return reply.code(409).send({
          status: 'error',
          message:
            'Your API key has already changed. Check the current key before rotating again.',
        });
      return { status: 'ok', data };
    }
  );
};

export default apiKey;
