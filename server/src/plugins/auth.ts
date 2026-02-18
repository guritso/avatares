import fp from 'fastify-plugin';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { MeResponse } from '@src/types/me.type';

function unauthorized(reply: FastifyReply) {
  return reply.status(401).send({
    status: 'error',
    message: 'Unauthorized',
  });
}

export default fp(async (fastify) => {
  fastify.decorate(
    'authenticate',
    async (request: FastifyRequest, reply: FastifyReply) => {
      const authToken = request.cookies.auth_token;

      if (!authToken) {
        return unauthorized(reply);
      }

      try {
        const userData = fastify.jwt.verify<MeResponse>(authToken);
        const { id, username, email, email_hash } = userData;

        if (!id || !username || !email || !email_hash) {
          return unauthorized(reply);
        }

        request.authUser = {
          id,
          username,
          email,
          email_hash,
        };
      } catch {
        return unauthorized(reply);
      }
    }
  );
});

declare module 'fastify' {
  interface FastifyInstance {
    authenticate(
      request: FastifyRequest,
      reply: FastifyReply
    ): Promise<void>;
  }

  interface FastifyRequest {
    authUser?: MeResponse;
  }
}
