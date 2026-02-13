import type { FastifyPluginAsync } from 'fastify';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { join } from 'path';
import {
  isValidSHA256Hash,
  generateDefaultAvatarSVG,
  getSVGMimeType,
} from '@src/database/default-avatar.service';
import { createDatabase } from '@src/database';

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
  /**
   * OPTIONS /avatar/:hash - Handle CORS preflight requests
   */
  fastify.options<{ Params: AvatarParams }>(
    '/:hash',
    async function (request, reply) {
      reply.header('Access-Control-Allow-Origin', '*');
      reply.header('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      reply.header('Access-Control-Allow-Headers', 'Content-Type');
      reply.header('Access-Control-Max-Age', '86400');
      return reply.code(200).send();
    }
  );

  /**
   * GET /avatar/:hash - Serve active avatar by email hash
   * Validates hash as SHA256 hex to prevent injection attacks
   * CORS enabled for public access
   */
  fastify.get<{ Params: AvatarParams; Querystring: AvatarQuery }>(
    '/:hash',
    async function (request, reply) {
      // Allow cross-origin requests
      reply.header('Access-Control-Allow-Origin', '*');
      reply.header('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      reply.header('Access-Control-Allow-Headers', 'Content-Type');

      const { hash } = request.params;

      // Validate hash format (must be valid SHA256 hex)
      if (!isValidSHA256Hash(hash)) {
        reply.status(400);
        return { status: 'error', message: 'Invalid hash format' };
      }

      // Validate size
      const requestedSize = parseInt(
        request.query.size || String(DEFAULT_SIZE)
      );
      const size = ALLOWED_SIZES.includes(requestedSize)
        ? requestedSize
        : DEFAULT_SIZE;

      const db = createDatabase(fastify);

      try {
        // Find user by email_hash and get active avatar
        const result = await db.queryOne<{
          image_url: string;
          mime_type: string;
        }>(
          `SELECT a.image_url, a.mime_type 
           FROM avatars a
           INNER JOIN users u ON a.user_id = u.id
           WHERE u.email_hash = $1 AND a.is_current = true
           LIMIT 1`,
          [hash]
        );

        if (!result) {
          // Return default avatar (local SVG, no external API)
          const defaultAvatarSVG = generateDefaultAvatarSVG(hash, size);

          reply.header('Content-Type', getSVGMimeType());
          reply.header('Cache-Control', 'public, max-age=86400'); // 24h cache
          return reply.send(defaultAvatarSVG);
        }

        const { image_url, mime_type } = result;
        const filepath = join(UPLOAD_DIR, image_url);

        // Validate filename (prevent path traversal)
        if (image_url.includes('..') || image_url.includes('/')) {
          reply.status(400);
          return { status: 'error', message: 'Invalid image path' };
        }

        // Check if file exists
        try {
          await stat(filepath);
        } catch {
          // File not found, return default avatar
          const defaultAvatarSVG = generateDefaultAvatarSVG(hash, size);

          reply.header('Content-Type', getSVGMimeType());
          reply.header('Cache-Control', 'public, max-age=86400'); // 24h cache
          return reply.send(defaultAvatarSVG);
        }

        // TODO: Implement resize with sharp if size != original
        // For now, serve original file

        reply.header('Content-Type', mime_type);
        reply.header('Cache-Control', 'public, max-age=86400'); // 24h cache

        return reply.send(createReadStream(filepath));
      } catch (error: any) {
        fastify.log.error(error);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );
};

export default avatar;
