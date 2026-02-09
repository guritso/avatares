import type { FastifyPluginAsync } from 'fastify';
import type { MeResponse } from '@src/types/me.type';
import { randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { writeFile, unlink, mkdir, stat } from 'fs/promises';
import { join } from 'path';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// Helper to verify authentication and return user data
async function getAuthUser(
  request: any,
  reply: any,
  fastify: any
): Promise<MeResponse | null> {
  const authToken = request.cookies.auth_token;

  if (!authToken) {
    reply.status(401);
    return null;
  }

  try {
    const userData: MeResponse = fastify.jwt.verify(authToken);
    const { id, username, email, email_hash } = userData;
    if (!id || !username || !email || !email_hash) {
      reply.status(401);
      return null;
    }
    return userData;
  } catch {
    reply.status(401);
    return null;
  }
}

const avatars: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  // Ensure uploads directory exists
  await mkdir(UPLOAD_DIR, { recursive: true });

  // GET / - List user avatars
  fastify.get('/', async function (request, reply) {
    const user = await getAuthUser(request, reply, fastify);
    if (!user) return { status: 'error', message: 'Unauthorized' };

    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        `SELECT id, image_url, mime_type, size, width, height, is_current, created_at
         FROM avatars WHERE user_id = $1 ORDER BY created_at DESC`,
        [user.id]
      );

      return {
        status: 'ok',
        data: result.rows,
      };
    } finally {
      client.release();
    }
  });

  // POST / - Upload new avatar
  fastify.post('/', async function (request, reply) {
    const user = await getAuthUser(request, reply, fastify);
    if (!user) return { status: 'error', message: 'Unauthorized' };

    const data = await request.file();

    if (!data) {
      reply.status(400);
      return { status: 'error', message: 'No file provided' };
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];

    if (!allowedTypes.includes(data.mimetype)) {
      reply.status(400);
      return {
        status: 'error',
        message: 'Invalid file type. Allowed: jpeg, png, gif',
      };
    }

    const buffer = await data.toBuffer();
    const ext = data.mimetype.split('/')[1];
    const filename = `${randomUUID()}.${ext}`;
    const filepath = join(UPLOAD_DIR, filename);

    // Save file
    await writeFile(filepath, buffer);

    // Get image dimensions (basic - assumes valid image)
    // For production, use sharp or similar
    const size = buffer.length;
    const width = 0; // TODO: extract with sharp
    const height = 0; // TODO: extract with sharp

    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        `INSERT INTO avatars (user_id, image_url, mime_type, size, width, height, is_current)
         VALUES ($1, $2, $3, $4, $5, $6, false)
         RETURNING id, image_url, mime_type, size, width, height, is_current, created_at`,
        [user.id, filename, data.mimetype, size, width, height]
      );

      return {
        status: 'ok',
        data: result.rows[0],
      };
    } catch (err) {
      // Clean up file if insert fails
      await unlink(filepath).catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  });

  // PATCH /:id/current - Set avatar as active
  fastify.patch<{ Params: { id: string } }>(
    '/:id/current',
    async function (request, reply) {
      const user = await getAuthUser(request, reply, fastify);
      if (!user) return { status: 'error', message: 'Unauthorized' };

      const { id } = request.params;

      const client = await fastify.pg.connect();
      try {
        // Check if avatar belongs to user
        const avatar = await client.query(
          'SELECT id FROM avatars WHERE id = $1 AND user_id = $2',
          [id, user.id]
        );

        if (!avatar.rows.length) {
          reply.status(404);
          return { status: 'error', message: 'Avatar not found' };
        }

        // Unset all user avatars
        await client.query(
          'UPDATE avatars SET is_current = false WHERE user_id = $1',
          [user.id]
        );

        // Set selected as active
        await client.query(
          'UPDATE avatars SET is_current = true WHERE id = $1',
          [id]
        );

        return { status: 'ok', message: 'Avatar set as current' };
      } finally {
        client.release();
      }
    }
  );

  // GET /image/:filename - Serve image by filename (requires auth)
  fastify.get<{ Params: { filename: string } }>(
    '/image/:filename',
    async function (request, reply) {
      const user = await getAuthUser(request, reply, fastify);
      if (!user) return { status: 'error', message: 'Unauthorized' };

      const { filename } = request.params;

      // Validate filename (prevent path traversal)
      if (filename.includes('..') || filename.includes('/')) {
        reply.status(400);
        return { status: 'error', message: 'Invalid filename' };
      }

      const filepath = join(UPLOAD_DIR, filename);

      try {
        await stat(filepath);
      } catch {
        reply.status(404);
        return { status: 'error', message: 'Image not found' };
      }

      // Infer mime type from extension
      const ext = filename.split('.').pop()?.toLowerCase();
      const mimeTypes: Record<string, string> = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
      };

      reply.header(
        'Content-Type',
        mimeTypes[ext || ''] || 'application/octet-stream'
      );
      return reply.send(createReadStream(filepath));
    }
  );

  // DELETE /:id - Delete avatar
  fastify.delete<{ Params: { id: string } }>(
    '/:id',
    async function (request, reply) {
      const user = await getAuthUser(request, reply, fastify);
      if (!user) return { status: 'error', message: 'Unauthorized' };

      const { id } = request.params;

      const client = await fastify.pg.connect();
      try {
        // Find avatar and verify ownership
        const result = await client.query(
          'SELECT id, image_url FROM avatars WHERE id = $1 AND user_id = $2',
          [id, user.id]
        );

        if (!result.rows.length) {
          reply.status(404);
          return { status: 'error', message: 'Avatar not found' };
        }

        const avatar = result.rows[0];

        // Delete from database
        await client.query('DELETE FROM avatars WHERE id = $1', [id]);

        // Delete file
        const filepath = join(UPLOAD_DIR, avatar.image_url);
        await unlink(filepath).catch(() => {});

        return { status: 'ok', message: 'Avatar deleted' };
      } finally {
        client.release();
      }
    }
  );
};

export default avatars;
