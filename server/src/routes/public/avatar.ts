import type { FastifyPluginAsync } from 'fastify';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { join } from 'path';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// Allowed sizes for resize
const ALLOWED_SIZES = [16, 32, 48, 64, 80, 96, 128, 256, 512];
const DEFAULT_SIZE = 80;

interface AvatarParams {
  hash: string;
}

interface AvatarQuery {
  size?: string;
}

const avatar: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  // GET /avatar/:hash - Serve active avatar by email hash
  fastify.get<{ Params: AvatarParams; Querystring: AvatarQuery }>(
    '/:hash',
    async function (request, reply) {
      const { hash } = request.params;
      const requestedSize = parseInt(
        request.query.size || String(DEFAULT_SIZE)
      );

      // Validate size
      const size = ALLOWED_SIZES.includes(requestedSize)
        ? requestedSize
        : DEFAULT_SIZE;

      const client = await fastify.pg.connect();
      try {
        // Find user by email_hash and get active avatar
        const result = await client.query(
          `SELECT a.image_url, a.mime_type 
           FROM avatars a
           INNER JOIN users u ON a.user_id = u.id
           WHERE u.email_hash = $1 AND a.is_current = true
           LIMIT 1`,
          [hash]
        );

        if (!result.rows.length) {
          // Return default avatar (redirect to DiceBear)
          reply.redirect(
            `https://api.dicebear.com/7.x/identicon/svg?seed=${hash}&size=${size}`
          );
          return;
        }

        const { image_url, mime_type } = result.rows[0];
        const filepath = join(UPLOAD_DIR, image_url);

        // Check if file exists
        try {
          await stat(filepath);
        } catch {
          reply.redirect(
            `https://api.dicebear.com/7.x/identicon/svg?seed=${hash}&size=${size}`
          );
          return;
        }

        // TODO: Implement resize with sharp if size != original
        // For now, serve original file

        reply.header('Content-Type', mime_type);
        reply.header('Cache-Control', 'public, max-age=86400'); // 24h cache

        return reply.send(createReadStream(filepath));
      } finally {
        client.release();
      }
    }
  );
};

export default avatar;
