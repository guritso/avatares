import type { FastifyPluginAsync } from 'fastify';
import { randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { writeFile, unlink, mkdir, stat } from 'fs/promises';
import { join } from 'path';
import { createDatabase, createAvatarService } from '@src/database';
import { DEFAULT_SIZE } from '@src/images/thumbnail-cache';
import { fileTypeFromBuffer } from 'file-type';
import {
  avatarDimensions,
  cropGif,
  GifPixelLimitError,
  resizeAvatar,
} from '@src/images/avatar';

const avatars: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
  fastify.addHook('preHandler', fastify.authenticateAvatar);

  fastify.addHook('preValidation', async (request, reply) => {
    const { id } = request.params as { id?: string };
    if (id && !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
      return reply
        .code(400)
        .send({ status: 'error', message: 'Invalid avatar ID' });
    }
  });

  // Ensure uploads directory exists
  await mkdir(UPLOAD_DIR, { recursive: true });

  const db = createDatabase(fastify);
  const avatarService = createAvatarService(db);

  // GET / - List user avatars
  fastify.get('/', async function (request, reply) {
    const user = request.authUser!;

    try {
      const result = await avatarService.getUserAvatars(user.id);

      // Earlier uploads recorded zero dimensions. Repair their metadata on first read.
      for (const avatar of result) {
        if (avatar.width && avatar.height) continue;
        if (avatar.image_url.includes('..') || avatar.image_url.includes('/'))
          continue;
        try {
          const { width, height } = await avatarDimensions(
            join(UPLOAD_DIR, avatar.image_url)
          );
          await db.query(
            'UPDATE avatars SET width = $1, height = $2 WHERE id = $3 AND user_id = $4',
            [width, height, avatar.id, user.id]
          );
          Object.assign(avatar, { width, height });
        } catch (error) {
          request.log.warn(
            { err: error, avatarId: avatar.id },
            'Could not restore avatar dimensions'
          );
        }
      }

      return {
        status: 'ok',
        data: result,
      };
    } catch (error: any) {
      fastify.log.error(error);
      reply.code(500);
      return { status: 'error', message: 'Internal Server Error' };
    }
  });

  // POST / - Upload new avatar
  fastify.post<{
    Querystring: {
      left?: number;
      top?: number;
      size?: number;
      publishIfFirst?: boolean;
    };
  }>(
    '/',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            left: { type: 'integer', minimum: 0 },
            top: { type: 'integer', minimum: 0 },
            size: { type: 'integer', minimum: 1 },
            publishIfFirst: { type: 'boolean' },
          },
        },
      },
    },
    async function (request, reply) {
      const user = request.authUser!;

      const data = await request.file();

      if (!data) {
        reply.status(400);
        return { status: 'error', message: 'No file provided' };
      }

      let buffer: Buffer = await data.toBuffer();

      // Validate file content using magic bytes
      const fileType = await fileTypeFromBuffer(buffer).catch(() => undefined);
      const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];

      if (!fileType || !allowedTypes.includes(fileType.mime)) {
        reply.status(400);
        return {
          status: 'error',
          message: 'Invalid file type',
        };
      }

      // Use detected extension and MIME type
      const ext = fileType.ext;
      const mimeType = fileType.mime;
      const filename = `${randomUUID()}.${ext}`;
      const filepath = join(UPLOAD_DIR, filename);

      let dimensions: { width: number; height: number };
      try {
        dimensions = await avatarDimensions(buffer);
        const { left, top, size } = request.query;
        if (left !== undefined || top !== undefined || size !== undefined) {
          if (
            mimeType !== 'image/gif' ||
            left === undefined ||
            top === undefined ||
            size === undefined ||
            left + size > dimensions.width ||
            top + size > dimensions.height
          ) {
            return reply
              .code(400)
              .send({ status: 'error', message: 'Invalid GIF crop' });
          }
          buffer = await cropGif(buffer, left, top, size);
          if (buffer.length > 5 * 1024 * 1024) {
            return reply
              .code(413)
              .send({ status: 'error', message: 'Cropped GIF exceeds 5 MB' });
          }
          dimensions = { width: size, height: size };
        } else {
          // Cropping already decoded all frames. Validate uncropped uploads here.
          await resizeAvatar(buffer, mimeType, 1);
        }
      } catch (error) {
        if (error instanceof GifPixelLimitError) {
          return reply
            .code(413)
            .send({ status: 'error', message: error.message });
        }
        return reply.code(400).send({
          status: 'error',
          message: 'Invalid image data or dimensions',
        });
      }

      try {
        // Save file
        await writeFile(filepath, buffer);

        const result = await avatarService.create(
          user.id,
          filename,
          mimeType,
          buffer.length,
          dimensions.width,
          dimensions.height,
          request.query.publishIfFirst
        );

        void fastify
          .getThumbnail(result.id, filename, mimeType, DEFAULT_SIZE)
          .catch((error) => {
            fastify.log.warn(
              { err: error, avatarId: result.id },
              'Default thumbnail generation failed'
            );
          });

        return {
          status: 'ok',
          data: result,
        };
      } catch (err) {
        // Clean up file if insert fails
        await unlink(filepath).catch(() => {});
        fastify.log.error(err);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );

  // PATCH /:id/current - Set avatar as active
  fastify.patch<{ Params: { id: string } }>(
    '/:id/current',
    async function (request, reply) {
      const user = request.authUser!;

      const { id } = request.params;

      try {
        const selected = await avatarService.setAsCurrent(id, user.id);

        if (!selected) {
          reply.status(404);
          return { status: 'error', message: 'Avatar not found' };
        }

        return { status: 'ok', message: 'Avatar set as current' };
      } catch (error: any) {
        fastify.log.error(error);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );

  // GET /:id - Serve avatar file with ownership validation
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    {
      config: {
        rateLimit: {
          max: 600,
          timeWindow: '1 minute',
        },
      },
    },
    async function (request, reply) {
      const user = request.authUser!;

      const { id } = request.params;

      try {
        // Validate ownership: only serve if avatar belongs to user
        const avatar = await avatarService.getAvatarByIdAndUser(id, user.id);

        if (!avatar) {
          reply.status(404);
          return { status: 'error', message: 'Avatar not found' };
        }

        const filepath = join(UPLOAD_DIR, avatar.image_url);

        // Validate filename (prevent path traversal)
        if (avatar.image_url.includes('..') || avatar.image_url.includes('/')) {
          reply.status(400);
          return { status: 'error', message: 'Invalid image path' };
        }

        try {
          await stat(filepath);
        } catch {
          reply.status(404);
          return { status: 'error', message: 'Image file not found' };
        }

        reply.header('Content-Type', avatar.mime_type);
        reply.header('Cache-Control', 'private, no-store');

        if ((request.query as { preview?: string }).preview === '1') {
          const image = await fastify.getThumbnail(
            id,
            avatar.image_url,
            avatar.mime_type,
            256
          );
          return reply.send(image);
        }
        return reply.send(createReadStream(filepath));
      } catch (error: any) {
        fastify.log.error(error);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );

  // DELETE /:id - Delete avatar
  fastify.delete<{ Params: { id: string } }>(
    '/:id',
    async function (request, reply) {
      const user = request.authUser!;

      const { id } = request.params;

      try {
        const avatar = await avatarService.delete(id, user.id);

        if (!avatar) {
          reply.status(404);
          return { status: 'error', message: 'Avatar not found' };
        }

        // Delete file
        const filepath = join(UPLOAD_DIR, avatar.image_url);
        if (
          !avatar.image_url.includes('..') &&
          !avatar.image_url.includes('/')
        ) {
          await unlink(filepath).catch((error) => request.log.warn(error));
        }
        await fastify.removeThumbnails(avatar.id);

        return { status: 'ok', message: 'Avatar deleted' };
      } catch (error: any) {
        fastify.log.error(error);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );
};

export default avatars;
