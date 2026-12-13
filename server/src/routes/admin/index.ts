import type { FastifyPluginAsync } from 'fastify';
import { getAdminIds } from '@src/auth/admin';
import { createDatabase } from '@src/database';

declare module 'fastify' {
  interface FastifyRequest {
    adminIds?: ReadonlySet<string> | null;
  }
}

const admin: FastifyPluginAsync = async (server) => {
  const db = createDatabase(server);
  server.decorateRequest('adminIds', null);
  server.addHook('onRequest', server.authenticate);
  server.addHook('onRequest', async (request, reply) => {
    request.adminIds = await getAdminIds(server);
    if (!request.adminIds.has(request.authUser!.id)) {
      return reply
        .code(403)
        .send({ status: 'error', message: 'Admin access required' });
    }
  });

  server.get<{ Querystring: { q?: string; page?: number } }>(
    '/users',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            q: { type: 'string', maxLength: 254 },
            page: { type: 'integer', minimum: 1, maximum: 10000000 },
          },
        },
      },
    },
    async (request) => {
      const { q = '', page = 1 } = request.query;
      const limit = 20;
      const search = q.trim();
      const filter = `strpos(lower(username),lower($1)) > 0 OR strpos(lower(email),lower($1)) > 0`;
      const [totals, users] = await Promise.all([
        db.queryOne(
          `SELECT count(*)::int AS accounts,
        count(*) FILTER (WHERE suspended_at IS NOT NULL)::int AS suspended,
        count(*) FILTER (WHERE ${filter})::int AS matches,
        (SELECT count(*)::int FROM avatars) AS avatars,
        (SELECT coalesce(sum(size),0)::float8 FROM avatars) AS bytes
        FROM users`,
          [search]
        ),
        db.queryAll(
          `SELECT u.id,u.username,u.email,u.email_hash,u.last_login,u.created_at,u.suspended_at,
        count(a.id)::int AS avatars,coalesce(sum(a.size),0)::float8 AS bytes,
        max(a.id::text) FILTER (WHERE a.is_current) AS current_id
        FROM (SELECT id,username,email,email_hash,last_login,created_at,suspended_at FROM users WHERE ${filter}
          ORDER BY created_at DESC,id LIMIT $2 OFFSET $3) u
        LEFT JOIN avatars a ON a.user_id=u.id
        GROUP BY u.id,u.username,u.email,u.email_hash,u.last_login,u.created_at,u.suspended_at
        ORDER BY u.created_at DESC,u.id`,
          [search, limit, (page - 1) * limit]
        ),
      ]);
      return {
        totals,
        limit,
        users: users.map((user) => ({
          ...user,
          isAdmin: request.adminIds!.has(user.id),
        })),
      };
    }
  );

  server.patch<{
    Params: { id: string };
    Body: {
      action: 'unpublish' | 'suspend' | 'restore' | 'signout';
      avatarId?: string;
    };
  }>(
    '/users/:id',
    {
      schema: {
        params: {
          type: 'object',
          properties: { id: { type: 'string', format: 'uuid' } },
        },
        body: {
          type: 'object',
          required: ['action'],
          properties: {
            action: { enum: ['unpublish', 'suspend', 'restore', 'signout'] },
            avatarId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request, reply) => {
      const id = request.params.id.toLowerCase();
      const { action, avatarId } = request.body;
      if (request.adminIds!.has(id))
        return reply
          .code(403)
          .send({ status: 'error', message: 'Admin accounts are protected' });
      const client = await db.connect();
      try {
        await client.query('BEGIN');
        const account = await client.query(
          'SELECT id FROM users WHERE id=$1 FOR UPDATE',
          [id]
        );
        if (!account.rowCount) {
          await client.query('ROLLBACK');
          return reply
            .code(404)
            .send({ status: 'error', message: 'Account not found' });
        }
        if (action === 'unpublish') {
          const result = await client.query(
            'UPDATE avatars SET is_current=false WHERE user_id=$1 AND id=$2 AND is_current',
            [id, avatarId]
          );
          if (!result.rowCount) {
            await client.query('ROLLBACK');
            return reply.code(409).send({
              status: 'error',
              message: 'Avatar changed. Refresh and try again.',
            });
          }
        } else {
          if (action !== 'signout') {
            await client.query(
              'UPDATE users SET suspended_at=$2,updated_at=now() WHERE id=$1',
              [id, action === 'suspend' ? new Date() : null]
            );
          }
          if (action !== 'restore') {
            await client.query(
              'UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',
              [id]
            );
          }
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      request.log.info(
        { actor: request.authUser!.id, target: id, action, avatarId },
        'Account moderation'
      );
      return { status: 'ok' };
    }
  );
};
export default admin;
