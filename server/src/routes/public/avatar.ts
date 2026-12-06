import type { FastifyPluginAsync } from 'fastify';
import { readFile } from 'fs/promises';
import { PUBLIC_SIZES, resizeAvatar } from '@src/images/avatar';
import { join } from 'path';
import {
  isValidSHA256Hash,
  generateDefaultAvatarSVG,
  getSVGMimeType,
} from '@src/database/default-avatar.service';
import { createDatabase } from '@src/database';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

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
      const requestedSize = Number(request.query.size);
      const size = PUBLIC_SIZES.includes(requestedSize)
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

        reply.header('Cache-Control', 'public, no-cache');
        if (result) {
          const { image_url, mime_type } = result;
          if (image_url.includes('..') || image_url.includes('/')) {
            return reply
              .code(400)
              .send({ status: 'error', message: 'Invalid image path' });
          }

          try {
            const input = await readFile(join(UPLOAD_DIR, image_url));
            const thumbnail = await resizeAvatar(input, mime_type, size);
            return reply.type(mime_type).send(thumbnail);
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
          }
        }

        return reply
          .type(getSVGMimeType())
          .send(generateDefaultAvatarSVG(hash, size));
      } catch (error: any) {
        fastify.log.error(error);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );
};

export default avatar;
