import type { LoginType } from '@src/types/auth.type';
import type { FastifyPluginAsync } from 'fastify';
import ms, { type StringValue } from 'ms';
import { createDatabase, createUserService } from '@src/database';

const login: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.post<{ Body: LoginType }>('/login', async function (request, reply) {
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

      const token = fastify.jwt.sign({
        id: user.id,
        username: user.username,
        email: user.email,
        email_hash: user.email_hash,
      });

      const jwtMs = fastify.config.JWT_SESSION_EXPIRES_IN;
      const maxAge = ms(jwtMs as StringValue) / 1000;

      reply.setCookie('auth_token', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge,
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
  });
};

export default login;
