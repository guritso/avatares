import { LoginSchema, type LoginType } from '@src/types/auth.type';
import type { FastifyPluginAsync } from 'fastify';
import { createDatabase, createUserService } from '@src/database';
import { issueSession } from '@src/auth/session';

const login: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.post<{ Body: LoginType }>(
    '/login',
    { schema: { body: LoginSchema } },
    async function (request, reply) {
      const { username, password } = request.body;

      const db = createDatabase(fastify);
      const userService = createUserService(db);

      try {
        const user = await userService.findByUsername(username);

        if (!user) {
          reply.status(401);
          return {
            status: 'error',
            message: 'Incorrect username or password',
          };
        }

        const isPasswordValid = await userService.verifyPassword(
          user.password_hash,
          password
        );

        if (!isPasswordValid) {
          reply.status(401);
          return {
            status: 'error',
            message: 'Incorrect username or password',
          };
        }

        if (user.suspended_at) {
          return reply.code(403).send({
            status: 'error',
            message: 'Account suspended. Contact the administrator.',
          });
        }

        await issueSession(fastify, reply, {
          id: user.id,
          username: user.username,
          email: user.email,
          email_hash: user.email_hash,
        });

        await userService.updateLastLogin(user.id);

        return {
          status: 'ok',
          message: 'Login successful',
        };
      } catch (error: any) {
        fastify.log.error(error);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );
};

export default login;
