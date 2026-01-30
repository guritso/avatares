import { LoginSchema, type LoginType } from '@src/types/auth.type';
import type { FastifyPluginAsync } from 'fastify';
import { verify } from 'argon2';
import ms, { type StringValue } from 'ms'

const login: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.post<{ Body: LoginType }>(
    '/login',
    {
      schema: {
        body: LoginSchema,
      },
    },
    async function (request, reply) {
      const { username, password } = request.body;

      const client = await fastify.pg.connect();
      try {
        const user = await client.query(
          'SELECT * FROM users WHERE username = $1',
          [username]
        );

        if (!user.rows.length) {
          reply.status(401);
          return {
            status: 'error',
            message: 'Invalid credentials',
          };
        }

        const userData = user.rows[0];
        const isPasswordValid = await verify(userData.password_hash, password);

        if (!isPasswordValid) {
          reply.status(401);
          return {
            status: 'error',
            message: 'Invalid credentials',
          };
        }

        const token = fastify.jwt.sign(
          {
            id: userData.id,
            username: userData.username,
            email: userData.email,
          }
        );

        const jwtMs = fastify.config.JWT_SESSION_EXPIRES_IN;
        const maxAge = ms(jwtMs as StringValue) / 1000;

        reply.setCookie('auth_token', token, {
          httpOnly: true,
          secure: true,
          sameSite: 'strict',
          path: '/',
          maxAge,
        });

        await client.query(
          'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
          [userData.id]
        );

        return { status: 'ok', message: "Authenticated" };
      } finally {
        client.release();
      }
    }
  );
};

export default login;
