import { RegisterSchema, type RegisterType } from '@src/types/auth.type';
import type { FastifyPluginAsync } from 'fastify';
import { hash } from 'argon2';
import crypto from 'crypto';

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
        const emailHash = crypto.createHash('sha256').update(email).digest('hex');
        const newUser = await client.query(
          `
          INSERT INTO users (username, email, email_hash, password_hash)
            VALUES ($1, $2, $3, $4)
            RETURNING id, username, email, email_hash
          `,
          [username, email, emailHash, passwordHash]
        );

        return {
          status: 'ok',
          message: 'User registered successfully',
          id: newUser.rows[0].id,
          username: newUser.rows[0].username,
          email: newUser.rows[0].email,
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
