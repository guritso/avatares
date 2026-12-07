import sharp from 'sharp';

const MAX_PIXELS = 48_000_000;
const MAX_GIF_INPUT_PIXELS = 96_000_000;

export class GifPixelLimitError extends Error {
  constructor() {
    super('Animated GIF exceeds 96 million decoded pixels across all frames');
  }
}

export const PUBLIC_SIZES = [16, 32, 48, 64, 80, 96, 128, 256, 512];

export async function avatarDimensions(input: Buffer | string) {
  const metadata = await sharp(input, {
    limitInputPixels: MAX_PIXELS,
  }).metadata();
  if (
    metadata.format === 'gif' &&
    metadata.width * metadata.height * (metadata.pages ?? 1) >
      MAX_GIF_INPUT_PIXELS
  ) {
    throw new GifPixelLimitError();
  }
  return {
    width: metadata.autoOrient.width,
    height: metadata.autoOrient.height,
  };
}

export async function resizeAvatar(
  input: Buffer,
  mimeType: string,
  size: number
) {
  const options = {
    animated: mimeType === 'image/gif',
    limitInputPixels:
      mimeType === 'image/gif' ? MAX_GIF_INPUT_PIXELS : MAX_PIXELS,
  };
  const image = sharp(input, options);
  if (options.animated) {
    const { pages = 1 } = await image.metadata();
    // Bound both the decoded source and the upscaled animation.
    if (pages * size * size > MAX_PIXELS) {
      return sharp(input, { limitInputPixels: MAX_PIXELS })
        .resize(size, size)
        .gif()
        .toBuffer();
    }
  }
  return image.autoOrient().resize(size, size, { fit: 'cover' }).toBuffer();
}

export async function cropGif(
  input: Buffer,
  left: number,
  top: number,
  size: number
) {
  return sharp(input, {
    animated: true,
    limitInputPixels: MAX_GIF_INPUT_PIXELS,
  })
    .extract({ left, top, width: size, height: size })
    .gif({ keepDuplicateFrames: true })
    .toBuffer();
}
