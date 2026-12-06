import sharp from 'sharp';

const MAX_PIXELS = 48_000_000;

export const PUBLIC_SIZES = [16, 32, 48, 64, 80, 96, 128, 256, 512];

export async function avatarDimensions(input: Buffer | string) {
  const metadata = await sharp(input, {
    animated: true,
    limitInputPixels: MAX_PIXELS,
  }).metadata();
  return {
    width: metadata.autoOrient.width,
    height: metadata.pageHeight ?? metadata.autoOrient.height,
  };
}

export async function resizeAvatar(
  input: Buffer,
  mimeType: string,
  size: number
) {
  const options = {
    animated: mimeType === 'image/gif',
    limitInputPixels: MAX_PIXELS,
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
  return sharp(input, { animated: true, limitInputPixels: MAX_PIXELS })
    .extract({ left, top, width: size, height: size })
    .gif({ keepDuplicateFrames: true })
    .toBuffer();
}
