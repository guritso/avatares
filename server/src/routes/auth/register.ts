import { RegisterSchema, type RegisterType } from '@src/types/auth.type';
import type { FastifyPluginAsync } from 'fastify';
import { hash } from 'argon2';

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
      const client = await fastify.pg.connect();

      try {
        const passwordHash = await hash(password);
        const newUser = await client.query(
          `
          INSERT INTO users (username, email, password_hash)
            VALUES ($1, $2, $3)
            RETURNING id, username, email
          `,
          [username, email, passwordHash]
        );

        return {
          status: 'ok',
          id: newUser.rows[0].id,
          username: newUser.rows[0].username,
          email: newUser.rows[0].email,
          message: 'User registered successfully',
        };
      } catch (error: any) {
        fastify.log.error(error);
        if (error.code === '23505') {
          reply.code(409);
          return {
            status: 'error',
            message: 'Username or email already exists',
          };
        }
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      } finally {
        client.release();
      }
    }
  );
};

export default register;
