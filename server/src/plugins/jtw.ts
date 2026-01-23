import fp from 'fastify-plugin';
import jwt, { FastifyJWTOptions } from '@fastify/jwt';

export default fp<FastifyJWTOptions>(async (fastify) => {
  fastify.register(jwt, {
    secret: fastify.config.JWT_SECRET,
    sign: {
      expiresIn: '1d',
    },
  });
});
