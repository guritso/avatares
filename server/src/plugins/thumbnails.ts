import fp from 'fastify-plugin';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { ThumbnailCache } from '@src/images/thumbnail-cache';
import { resizeAvatar } from '@src/images/avatar';

export default fp(async (fastify) => {
  const uploads = process.env.UPLOAD_DIR || './uploads';
  const cache = new ThumbnailCache(uploads);
  fastify.decorate(
    'getThumbnail',
    (id: string, filename: string, mimeType: string, size: number) =>
      cache.get(id, size, extname(filename).slice(1), async () =>
        resizeAvatar(await readFile(join(uploads, filename)), mimeType, size)
      )
  );
  fastify.decorate('removeThumbnails', (id: string) => cache.remove(id));
  fastify.addHook('onClose', () => cache.drain());
});

declare module 'fastify' {
  interface FastifyInstance {
    getThumbnail(
      id: string,
      filename: string,
      mimeType: string,
      size: number
    ): Promise<Buffer>;
    removeThumbnails(id: string): Promise<void>;
  }
}
