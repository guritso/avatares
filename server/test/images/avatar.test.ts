import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import {
  avatarDimensions,
  cropGif,
  resizeAvatar,
} from '../../src/images/avatar';

test('JPEG dimensions and thumbnail use the EXIF display orientation', async () => {
  const jpeg = await sharp({
    create: { width: 12, height: 4, channels: 3, background: 'red' },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  assert.deepEqual(await avatarDimensions(jpeg), { width: 4, height: 12 });
  const output = await resizeAvatar(jpeg, 'image/jpeg', 32);
  assert.deepEqual(await avatarDimensions(output), { width: 32, height: 32 });
});

test('animated GIF dimensions are per frame and thumbnails preserve frame delays', async () => {
  const frameBytes = 12 * 4 * 3;
  const gif = await sharp(
    Buffer.concat([
      Buffer.alloc(frameBytes, 30),
      Buffer.alloc(frameBytes, 230),
    ]),
    {
      raw: { width: 12, height: 8, channels: 3, pageHeight: 4 },
    }
  )
    .gif({ delay: [100, 200] })
    .toBuffer();

  assert.deepEqual(await avatarDimensions(gif), { width: 12, height: 4 });
  const output = await resizeAvatar(gif, 'image/gif', 32);
  const metadata = await sharp(output, { animated: true }).metadata();
  assert.equal(metadata.width, 32);
  assert.equal(metadata.pageHeight, 32);
  assert.equal(metadata.pages, 2);
  assert.deepEqual(metadata.delay, [100, 200]);
});

test('GIF crop saves the selected off-center pixels in every frame', async () => {
  const pixels = Buffer.from([
    255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 0, 0, 0, 255, 0, 255, 255, 0,
  ]);
  const source = await sharp(pixels, {
    raw: { width: 3, height: 2, channels: 3, pageHeight: 1 },
  })
    .gif({ delay: [100, 200] })
    .toBuffer();
  const crop = await cropGif(source, 2, 0, 1);
  const output = sharp(crop, { animated: true });
  const metadata = await output.metadata();
  assert.equal(metadata.width, 1);
  assert.equal(metadata.pageHeight, 1);
  assert.deepEqual(metadata.delay, [100, 200]);
  assert.deepEqual(
    [...(await output.removeAlpha().raw().toBuffer())],
    [0, 0, 255, 255, 255, 0]
  );
});
