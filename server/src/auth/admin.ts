import type { FastifyInstance } from 'fastify';

// Resolve the same set for /me, the directory, and moderation. Never select a
// different owner just because the first account is suspended or signed out.
export async function getAdminIds(
  server: FastifyInstance
): Promise<Set<string>> {
  const ids = new Set(
    server.config.ADMIN_USER_IDS.split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
  );
  const { rows } = await server.pg.query<{ id: string }>(
    'SELECT id FROM users ORDER BY created_at, id LIMIT 1'
  );
  if (rows[0]) ids.add(rows[0].id);
  return ids;
}
