import { randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  rename,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const DEFAULT_SIZE = 80;

export class ThumbnailCache {
  private readonly pending = new Map<string, Promise<Buffer>>();

  constructor(private readonly uploads: string) {}

  get(
    id: string,
    size: number,
    extension: string,
    generate: () => Promise<Buffer>
  ) {
    const file = join(this.uploads, 'thumbnails', id, `${size}.${extension}`);
    const existing = this.pending.get(file);
    if (existing) return existing;

    const task = this.load(file, generate).finally(() =>
      this.pending.delete(file)
    );
    this.pending.set(file, task);
    return task;
  }

  private async load(file: string, generate: () => Promise<Buffer>) {
    try {
      return await readFile(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }

    const directory = dirname(file);
    await mkdir(directory, { recursive: true });
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
      const result = await generate();
      await writeFile(temporary, result, { flag: 'wx' });
      await rename(temporary, file);
      return result;
    } catch (error) {
      await rm(temporary, { force: true });
      // An avatar may have been deleted while this request was starting.
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        await rmdir(directory).catch(() => {});
      }
      throw error;
    }
  }

  remove(id: string) {
    return rm(join(this.uploads, 'thumbnails', id), {
      recursive: true,
      force: true,
    });
  }

  async drain() {
    await Promise.allSettled(this.pending.values());
  }
}
