import type { FastifyPluginAsync } from 'fastify';
import { stat } from 'fs/promises';
import { DEFAULT_SIZE } from '@src/images/thumbnail-cache';
import { PUBLIC_SIZES } from '@src/images/avatar';
import { join } from 'path';
import {
  isValidSHA256Hash,
  generateDefaultAvatarSVG,
  getSVGMimeType,
} from '@src/database/default-avatar.service';
import { createDatabase } from '@src/database';

interface AvatarParams {
  hash: string;
}

interface AvatarQuery {
  size?: string;
}

const avatar: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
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
    // A full page of public previews must not consume the sign-in budget.
    { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } },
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
          id: string;
          image_url: string;
          mime_type: string;
        }>(
          `SELECT a.id, a.image_url, a.mime_type
           FROM avatars a
           INNER JOIN users u ON a.user_id = u.id
           WHERE u.email_hash = $1 AND u.suspended_at IS NULL AND a.is_current = true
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
            const path = join(UPLOAD_DIR, image_url);
            const file = await stat(path);
            const key = `${image_url}-${file.size}-${file.mtimeMs}-${size}`;
            const etag = `W/"v1-${key}"`;
            const validators = request.headers['if-none-match']
              ?.split(',')
              .map((tag) => tag.trim());
            if (
              validators?.some(
                (tag) =>
                  tag === '*' || tag.replace(/^W\//, '') === etag.slice(2)
              )
            ) {
              return reply.header('ETag', etag).code(304).send();
            }
            const thumbnail = await fastify.getThumbnail(
              result.id,
              image_url,
              mime_type,
              size
            );
            return reply.header('ETag', etag).type(mime_type).send(thumbnail);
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
