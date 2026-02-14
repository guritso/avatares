import type { FastifyPluginAsync } from 'fastify';
import type { MeResponse } from '@src/types/me.type';
import { randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { writeFile, unlink, mkdir, stat } from 'fs/promises';
import { join } from 'path';
import { createDatabase, createAvatarService } from '@src/database';
import { fileTypeFromBuffer } from 'file-type';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

/**
 * Helper to verify authentication and return user data
 */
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

  const db = createDatabase(fastify);
  const avatarService = createAvatarService(db);

  // GET / - List user avatars
  fastify.get('/', async function (request, reply) {
    const user = await getAuthUser(request, reply, fastify);
    if (!user) return { status: 'error', message: 'Unauthorized' };

    try {
      const result = await avatarService.getUserAvatars(user.id);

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
  fastify.post('/', async function (request, reply) {
    const user = await getAuthUser(request, reply, fastify);
    if (!user) return { status: 'error', message: 'Unauthorized' };

    const data = await request.file();

    if (!data) {
      reply.status(400);
      return { status: 'error', message: 'No file provided' };
    }

    const buffer = await data.toBuffer();

    // Validate file content using magic bytes
    const fileType = await fileTypeFromBuffer(buffer);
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

    try {
      // Save file
      await writeFile(filepath, buffer);

      // Get image dimensions (basic - assumes valid image)
      // For production, use sharp or similar
      const size = buffer.length;
      const width = 0; // TODO: extract with sharp
      const height = 0; // TODO: extract with sharp

      const result = await avatarService.create(
        user.id,
        filename,
        mimeType,
        size,
        width,
        height
      );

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
  });

  // PATCH /:id/current - Set avatar as active
  fastify.patch<{ Params: { id: string } }>(
    '/:id/current',
    async function (request, reply) {
      const user = await getAuthUser(request, reply, fastify);
      if (!user) return { status: 'error', message: 'Unauthorized' };

      const { id } = request.params;

      try {
        const belongsToUser = await avatarService.belongsToUser(id, user.id);

        if (!belongsToUser) {
          reply.status(404);
          return { status: 'error', message: 'Avatar not found' };
        }

        await avatarService.setAsCurrent(id, user.id);

        return { status: 'ok', message: 'Avatar set as current' };
      } catch (error: any) {
        fastify.log.error(error);
        reply.code(500);
        return { status: 'error', message: 'Internal Server Error' };
      }
    }
  );

  // GET /:id/download - Serve avatar file with ownership validation
  fastify.get<{ Params: { id: string } }>(
    '/:id/download',
    async function (request, reply) {
      const user = await getAuthUser(request, reply, fastify);
      if (!user) return { status: 'error', message: 'Unauthorized' };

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
        reply.header('Cache-Control', 'public, max-age=86400'); // 24h cache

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
      const user = await getAuthUser(request, reply, fastify);
      if (!user) return { status: 'error', message: 'Unauthorized' };

      const { id } = request.params;

      try {
        const avatar = await avatarService.delete(id, user.id);

        if (!avatar) {
          reply.status(404);
          return { status: 'error', message: 'Avatar not found' };
        }

        // Delete file
        const filepath = join(UPLOAD_DIR, avatar.image_url);
        await unlink(filepath).catch(() => {});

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
