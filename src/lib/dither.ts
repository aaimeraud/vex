// Ordered dithering (Bayer 4 × 4): turns an image into two tones, one bit per
// pixel. Dark and transparent areas take the solid ink, light areas become
// dots of the second tone. Pure, so it is tested without a browser; the
// canvas side lives in components/dither/dither.tsx.

export type Rgb = readonly [number, number, number];
export type Tones = { solid: Rgb; dots: Rgb };

// Thresholds 0 to 15, arranged so neighbouring pixels never switch together.
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

// Extra contrast keeps the petals readable against the ink.
const CONTRAST = 1.5;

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
      const alpha = (source[i + 3] ?? 0) / 255;
      const luminance =
        ((0.299 * (source[i] ?? 0) + 0.587 * (source[i + 1] ?? 0) + 0.114 * (source[i + 2] ?? 0)) / 255) *
        alpha;
      const value = Math.min(1, Math.max(0, (luminance - 0.5) * CONTRAST + 0.5));
      const threshold = ((BAYER_4[(y & 3) * 4 + (x & 3)] ?? 0) + 0.5) / 16;
      const [r, g, b] = value > threshold ? dots : solid;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = 255;
    }
  }
}
