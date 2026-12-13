// The contact sheet contains six equally sized frames in reading order.
export const prints = [
  'Bengal',
  'Nine Lives',
  'Stereo',
  'Orbit',
  'Sunflower',
  'Night Shift',
];

export const inks = [
  { name: 'Original', dark: '', light: '' },
  { name: 'Carbon', dark: '#171713', light: '#f8f4e9' },
  { name: 'Vermilion', dark: '#241614', light: '#ff592e' },
  { name: 'Acid', dark: '#17211a', light: '#d7f958' },
  { name: 'Cobalt', dark: '#2634be', light: '#f5edda' },
  { name: 'Punch', dark: '#360f34', light: '#ff98c9' },
];

export type Photo = { image: HTMLImageElement; frame?: number; name: string };
export type View = {
  zoom: number;
  x: number;
  y: number;
  turns: number;
  mirrored: boolean;
  ink: number;
};
export const initial: View = {
  zoom: 1,
  x: 0,
  y: 0,
  turns: 0,
  mirrored: false,
  ink: 0,
};
export const resolution = 512;

export function dimensions(photo: Photo, view: View) {
  const { naturalWidth, naturalHeight } = photo.image;
  const width = photo.frame === undefined ? naturalWidth : naturalWidth / 3;
  const height = photo.frame === undefined ? naturalHeight : naturalHeight / 2;
  const scale = view.zoom / Math.min(width, height);
  const rotated = view.turns % 2;
  return {
    width,
    height,
    scale,
    dx: Math.max(0, ((rotated ? height : width) * scale - 1) / 2),
    dy: Math.max(0, ((rotated ? width : height) * scale - 1) / 2),
  };
}

// Keep translation in view coordinates so dragging follows the pointer
// even when the image is rotated or mirrored.
export function constrain(photo: Photo, view: View) {
  const { dx, dy } = dimensions(photo, view);
  return {
    ...view,
    x: Math.max(-dx, Math.min(dx, view.x)),
    y: Math.max(-dy, Math.min(dy, view.y)),
  };
}

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function print(ctx: CanvasRenderingContext2D, ink: number) {
  const { dark, light } = inks[ink];
  const low = rgb(dark);
  const high = rgb(light);
  const pixels = ctx.getImageData(0, 0, resolution, resolution);
  const data = pixels.data;
  // A staggered screen gives the midtones a printed texture at avatar scale.
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      const offset = (y * resolution + x) * 4;
      const value =
        (54 * data[offset] + 183 * data[offset + 1] + 19 * data[offset + 2]) /
        65280;
      const sx = ((x + 2 * (Math.floor(y / 4) % 2)) % 4) - 1.5;
      const sy = (y % 4) - 1.5;
      const grain = (sx * sx + sy * sy - 2.5) * 0.35;
      const intensity = Math.max(
        0,
        Math.min(1, value + grain * value * (1 - value) * 2.2)
      );
      for (let i = 0; i < 3; i++)
        data[offset + i] = low[i] + (high[i] - low[i]) * intensity;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

export function render(canvas: HTMLCanvasElement, photo: Photo, view: View) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context)
    throw new Error('Image editing is unavailable in this browser.');
  const { width, height, scale } = dimensions(photo, view);
  const frame = photo.frame ?? 0;
  context.clearRect(0, 0, resolution, resolution);
  context.save();
  context.translate(resolution * (0.5 + view.x), resolution * (0.5 + view.y));
  context.scale(view.mirrored ? -1 : 1, 1);
  context.rotate((view.turns * Math.PI) / 2);
  context.scale(scale * resolution, scale * resolution);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    photo.image,
    (frame % 3) * width,
    Math.floor(frame / 3) * height,
    width,
    height,
    -width / 2,
    -height / 2,
    width,
    height
  );
  context.restore();
  if (view.ink) print(context, view.ink);
}

export function exportPng(
  canvas: HTMLCanvasElement,
  size: number,
  circle: boolean
) {
  const target = document.createElement('canvas');
  target.width = target.height = size;
  const ctx = target.getContext('2d');
  if (!ctx) throw new Error('Could not export this image.');
  if (circle) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, size, size);
  return target.toDataURL('image/png');
}
