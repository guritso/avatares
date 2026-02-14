import type { LoginType } from '@src/types/auth.type';
import type { FastifyPluginAsync } from 'fastify';
import ms, { type StringValue } from 'ms';
import crypto from 'crypto';
import {
  createDatabase,
  createUserService,
  createRefreshTokenService,
} from '@src/database';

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
      const refreshMs = fastify.config.REFRESH_TOKEN_EXPIRES_IN;
      const refreshMaxAge = ms(refreshMs as StringValue) / 1000;
      if (!Number.isFinite(maxAge) || maxAge <= 0) {
        throw new Error('Invalid JWT_SESSION_EXPIRES_IN value');
      }
      if (!Number.isFinite(refreshMaxAge) || refreshMaxAge <= 0) {
        throw new Error('Invalid REFRESH_TOKEN_EXPIRES_IN value');
      }

      const refreshTokenService = createRefreshTokenService(db);
      const refreshToken = crypto.randomBytes(48).toString('base64url');
      const refreshTokenHash = crypto
        .createHash('sha256')
        .update(refreshToken)
        .digest('hex');
      const refreshExpiresAt = new Date(Date.now() + refreshMaxAge * 1000);

      await refreshTokenService.revokeAllForUser(user.id);
      await refreshTokenService.create(user.id, refreshTokenHash, refreshExpiresAt);

      reply.setCookie('auth_token', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge,
      });
      reply.setCookie('refresh_token', refreshToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/',
        maxAge: refreshMaxAge,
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
