import type { FastifyPluginAsync } from 'fastify';
import crypto from 'crypto';
import { createDatabase, createUserService } from '@src/database';
import { issueSession } from '@src/auth/session';

interface GoogleUserInfo {
  email?: string;
  name?: string;
}

function normalizeUsername(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
}

async function buildUniqueUsername(
  base: string,
  exists: (username: string) => Promise<boolean>
): Promise<string> {
  const safeBase = normalizeUsername(base) || `user_${crypto.randomUUID().slice(0, 8)}`;
  let candidate = safeBase.slice(0, 20);
  let suffix = 1;

  while (await exists(candidate)) {
    const suffixText = String(suffix++);
    const maxBaseSize = 20 - suffixText.length - 1;
    candidate = `${safeBase.slice(0, maxBaseSize)}_${suffixText}`;
  }

  return candidate;
}

const google: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.get('/google/callback', async function (request, reply) {
    try {
      const googleOAuth2 = (fastify as any).googleOAuth2;
      if (!googleOAuth2) {
        reply.code(503);
        return { status: 'error', message: 'Google OAuth is not configured' };
      }

      const { token } =
        await googleOAuth2.getAccessTokenFromAuthorizationCodeFlow(request);

      const userInfoResponse = await fetch(
        'https://www.googleapis.com/oauth2/v3/userinfo',
        {
          headers: {
            Authorization: `Bearer ${token.access_token}`,
          },
        }
      );

      if (!userInfoResponse.ok) {
        reply.code(401);
        return { status: 'error', message: 'Google authentication failed' };
      }

      const profile = (await userInfoResponse.json()) as GoogleUserInfo;
      if (!profile.email) {
        reply.code(400);
        return { status: 'error', message: 'Google account has no email' };
      }

      const db = createDatabase(fastify);
      const userService = createUserService(db);
      let user = await userService.findByEmail(profile.email);

      if (!user) {
        if (!fastify.config.ALLOW_REGISTRATION) {
          reply.code(403);
          return {
            status: 'error',
            message: 'Registration is disabled, contact the administrator',
          };
        }

        const preferred =
          profile.name?.trim() || profile.email.split('@')[0] || 'user';
        const username = await buildUniqueUsername(preferred, (candidate) =>
          userService.usernameExists(candidate)
        );
        const randomPassword = crypto.randomBytes(32).toString('hex');
        await userService.create(username, profile.email, randomPassword);
        user = await userService.findByEmail(profile.email);
      }

      if (!user) {
        throw new Error('Failed to create OAuth user');
      }

      await issueSession(fastify, reply, {
        id: user.id,
        username: user.username,
        email: user.email,
        email_hash: user.email_hash,
      });
      await userService.updateLastLogin(user.id);

      return reply.redirect('/dashboard');
    } catch (error: any) {
      fastify.log.error(error);
      reply.code(500);
      return { status: 'error', message: 'Internal Server Error' };
    }
  });
};

export default google;
