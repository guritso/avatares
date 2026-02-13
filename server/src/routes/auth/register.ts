import { RegisterSchema, type RegisterType } from '@src/types/auth.type';
import type { FastifyPluginAsync } from 'fastify';
import { createDatabase, createUserService } from '@src/database';

const register: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.post<{ Body: RegisterType }>(
    '/register',
    {
      schema: {
        body: RegisterSchema,
      },
    },
    async function (request, reply) {
      const allowRegistration = fastify.config.ALLOW_REGISTRATION;

      if (allowRegistration === false) {
        reply.code(403);
        return {
          status: 'error',
          message: 'Registration is disabled, contact the administrator',
        };
      }

      const { username, password, email } = request.body;
      const db = createDatabase(fastify);
      const userService = createUserService(db);

      try {
        const newUser = await userService.create(username, email, password);

        return {
          status: 'ok',
          message: 'User registered successfully',
          id: newUser.id,
          username: newUser.username,
          email: newUser.email,
        };
      } catch (error: any) {
        fastify.log.error(error);
        // PostgreSQL unique constraint violation error code
        if (error.code === '23505') {
          reply.code(409);
          return {
            status: 'error',
            message: 'Username or email already exists',
          };
        }
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );
};

export default register;
