import { createDatabase } from '@src/database';
import { createApiKeys, type ApiKeys } from '@src/auth/api-key';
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
  const db = createDatabase(fastify);
  const apiKeys = await createApiKeys(
    db,
    process.env.UPLOAD_DIR || './uploads'
  );
  fastify.decorate('apiKeys', apiKeys);
  fastify.decorate(
    'authenticate',
    async (request: FastifyRequest, reply: FastifyReply) => {
      // A supplied credential must never silently fall back to browser cookies.
      if (request.headers.authorization !== undefined)
        return unauthorized(reply);
      const authToken = request.cookies.auth_token;

      if (!authToken) {
        return unauthorized(reply);
      }

      let userData: MeResponse & { sid: string };
      try {
        userData = fastify.jwt.verify<typeof userData>(authToken);
      } catch {
        return unauthorized(reply);
      }
      if (!userData.sid) return unauthorized(reply);
      // Another tab may have replaced the cookies since this account was shown.
      const expectedAccount = request.headers['x-account-id'];
      if (expectedAccount !== undefined && expectedAccount !== userData.id)
        return unauthorized(reply);
      const session = await db.queryOne(
        `SELECT 1 FROM refresh_tokens rt JOIN users u ON u.id=rt.user_id
         WHERE rt.id=$1 AND rt.user_id=$2 AND rt.revoked_at IS NULL
           AND rt.expires_at > CURRENT_TIMESTAMP AND u.suspended_at IS NULL`,
        [userData.sid, userData.id]
      );
      if (!session) return unauthorized(reply);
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
    }
  );

  fastify.decorate(
    'authenticateAvatar',
    async (request: FastifyRequest, reply: FastifyReply) => {
      const header = request.headers.authorization;
      if (header === undefined) return fastify.authenticate(request, reply);
      const match = /^Bearer +([^\s]+)$/i.exec(header);
      const user = match && (await apiKeys.authenticate(match[1]));
      if (!user) return unauthorized(reply);
      request.authUser = user;
    }
  );
});

declare module 'fastify' {
  interface FastifyInstance {
    apiKeys: ApiKeys;
    authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void>;
    authenticateAvatar(
      request: FastifyRequest,
      reply: FastifyReply
    ): Promise<void>;
  }

  interface FastifyRequest {
    authUser?: MeResponse;
  }
}
