/**
 * Service for generating default avatars
 * Creates simple colored SVG avatars based on hash
 */

/**
 * Validate if string is a valid SHA256 hex hash
 */
export function isValidSHA256Hash(hash: string): boolean {
  return /^[a-f0-9]{64}$/i.test(hash);
}

/**
 * Generate a color based on hash
 * Returns a hex color code
 */
export function generateColorFromHash(hash: string): string {
  // Take first 6 characters of hash and convert to color
  const hexColor = hash.substring(0, 6);
  return `#${hexColor}`;
}

/**
 * Generate a simple SVG avatar with initials
 * Used as fallback when user has no avatar
 */
export function generateDefaultAvatarSVG(
  hash: string,
  size: number = 80
): string {
  const color = generateColorFromHash(hash);
  const initial = hash.substring(0, 1).toUpperCase();

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" fill="${color}"/>
      <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-size="${size * 0.4}" font-weight="bold" fill="white" font-family="Arial, sans-serif">
        ${initial}
      </text>
    </svg>
  `.trim();
}

/**
 * Get MIME type for SVG
 */
export function getSVGMimeType(): string {
  return 'image/svg+xml';
}
