import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { generateDefaultAvatarSVG } from '@src/database/default-avatar.service';

test('default prints are deterministic, distinct and render at public sizes', async () => {
  const hash = 'c2d408134332c086'.repeat(4);
  const pattern = generateDefaultAvatarSVG(hash);
  assert.equal(generateDefaultAvatarSVG(hash.toUpperCase()), pattern);
  assert.notEqual(generateDefaultAvatarSVG('a'.repeat(64)), pattern);
  assert.ok(!pattern.includes(hash));
  for (const size of [16, 80, 512]) {
    const svg = generateDefaultAvatarSVG(hash, size);
    const { info, data } = await sharp(Buffer.from(svg))
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [size, size]);
    const colors = new Set<number>();
    for (let i = 0; i < data.length; i += info.channels)
      colors.add(data.readUIntBE(i, 3));
    assert.ok(colors.size >= 3);
  }
});
