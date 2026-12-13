export function isValidSHA256Hash(hash: string): boolean {
  return /^[a-f0-9]{64}$/i.test(hash);
}

// A limited palette keeps the pattern legible on both light and dark surfaces.
const paper = [
  '#ff5726',
  '#c6e453',
  '#a699f6',
  '#9bd9f1',
  '#ffcc36',
  '#ff93bc',
];

export function generateColorFromHash(hash: string): string {
  return paper[parseInt(hash.slice(0, 2), 16) % paper.length]!;
}

// A 16-unit tile is still four pixels across in the smallest public avatar.
const tiles = [
  'M0 0H16V16H0Z',
  'M0 0H16L0 16Z',
  'M0 0H16A16 16 0 0 1 0 16Z',
  'M0 0H16A16 16 0 0 1 0 16V8A8 8 0 0 0 8 0Z',
  'M0 16V8A8 8 0 0 1 16 8V16Z',
  'M0 0A16 16 0 0 1 16 16A16 16 0 0 1 0 0Z',
  'M0 8A8 8 0 1 1 16 8A8 8 0 1 1 0 8Z',
  'M0 0H8V8H16V16H8V8H0Z',
];

// Mirror four tiles around the center. The darker inner and outer corners
// keep the design visible even in a small circular crop.
export function generateDefaultAvatarSVG(hash: string, size = 80): string {
  const seed = Buffer.from(hash, 'hex');
  const quadrant = Array.from({ length: 4 }, (_, i) => {
    const byte = seed[i + 1]!;
    const x = (i % 2) * 16,
      y = Math.floor(i / 2) * 16;
    const angle = ((byte >> 3) % 4) * 90;
    const fill = i === 0 || i === 3 ? '#1b1915' : '#fff5de';
    return `<path fill="${fill}" transform="translate(${x} ${y}) rotate(${angle} 8 8)" d="${tiles[byte % tiles.length]}"/>`;
  }).join('');
  const top = `${quadrant}<g transform="translate(64 0) scale(-1 1)">${quadrant}</g>`;
  const pattern = `${top}<g transform="translate(0 64) scale(1 -1)">${top}</g>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="${generateColorFromHash(hash)}"/>${pattern}</svg>`;
}

export function getSVGMimeType(): string {
  return 'image/svg+xml';
}
