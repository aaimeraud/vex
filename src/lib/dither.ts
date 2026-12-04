// Ordered dithering (Bayer 4 × 4): turns an image into two tones, one bit per
// pixel. Dark and transparent areas take the solid ink, light areas become
// dots of the second tone. Pure, so it is tested without a browser; the
// canvas side lives in components/dither/dither.tsx.

export type Rgb = readonly [number, number, number];
export type Tones = { solid: Rgb; dots: Rgb };

// Thresholds 0 to 15, arranged so neighbouring pixels never switch together.
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

/** How many thresholds the matrix holds: bayerRank() runs from 0 to this, excluded. */
export const BAYER_LEVELS = BAYER_4.length;

// Extra contrast keeps the petals readable against the ink.
const CONTRAST = 1.5;

// Whether the pixel at (x, y) of `source` takes the dots tone.
function isDot(source: Uint8ClampedArray, cols: number, x: number, y: number): boolean {
  const i = (y * cols + x) * 4;
  const alpha = (source[i + 3] ?? 0) / 255;
  const luminance =
    ((0.299 * (source[i] ?? 0) + 0.587 * (source[i + 1] ?? 0) + 0.114 * (source[i + 2] ?? 0)) / 255) * alpha;
  const value = Math.min(1, Math.max(0, (luminance - 0.5) * CONTRAST + 0.5));
  return value > (bayerRank(x, y) + 0.5) / BAYER_LEVELS;
}

/**
 * Dithers `source` (RGBA, `cols × rows`) into `out`, same size. `out` is
 * passed in so the animation reuses one buffer per frame.
 */
export function ditherInto(
  source: Uint8ClampedArray,
  out: Uint8ClampedArray,
  cols: number,
  rows: number,
  { solid, dots }: Tones,
): void {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const [r, g, b] = isDot(source, cols, x, y) ? dots : solid;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = 255;
    }
  }
}

/**
 * The same dithering as a mask, row by row: true where the dots tone goes.
 * For pictures drawn with elements rather than a canvas (the 8 × 8 grid).
 */
export function ditherMask(source: Uint8ClampedArray, cols: number, rows: number): boolean[] {
  const mask: boolean[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) mask.push(isDot(source, cols, x, y));
  }
  return mask;
}

/** The Bayer threshold of a cell, 0 to 15: spreads the grid's flicker. */
export function bayerRank(x: number, y: number): number {
  return BAYER_4[(y & 3) * 4 + (x & 3)] ?? 0;
}
