import { describe, expect, it } from "vitest";

import { ditherInto, type Rgb } from "./dither";

const SOLID: Rgb = [10, 20, 30];
const DOTS: Rgb = [240, 230, 220];

// A source of `cols × rows` pixels, all of one grey and one opacity.
function flat(cols: number, rows: number, grey: number, alpha = 255): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(cols * rows * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels.set([grey, grey, grey, alpha], i);
  }
  return pixels;
}

function tonesOf(out: Uint8ClampedArray): Rgb[] {
  const tones: Rgb[] = [];
  for (let i = 0; i < out.length; i += 4) {
    tones.push([out[i] ?? -1, out[i + 1] ?? -1, out[i + 2] ?? -1]);
  }
  return tones;
}

describe("ditherInto", () => {
  it("paints only the two tones, fully opaque", () => {
    const out = new Uint8ClampedArray(4 * 4 * 4);
    ditherInto(flat(4, 4, 128), out, 4, 4, { solid: SOLID, dots: DOTS });
    for (const tone of tonesOf(out)) expect([SOLID, DOTS]).toContainEqual(tone);
    for (let i = 3; i < out.length; i += 4) expect(out[i]).toBe(255);
  });

  it("turns black and transparent areas into the solid ink", () => {
    const out = new Uint8ClampedArray(4 * 4 * 4);
    ditherInto(flat(4, 4, 0), out, 4, 4, { solid: SOLID, dots: DOTS });
    expect(tonesOf(out).every((tone) => tone.join() === SOLID.join())).toBe(true);

    ditherInto(flat(4, 4, 255, 0), out, 4, 4, { solid: SOLID, dots: DOTS });
    expect(tonesOf(out).every((tone) => tone.join() === SOLID.join())).toBe(true);
  });

  it("turns white petals into dots", () => {
    const out = new Uint8ClampedArray(4 * 4 * 4);
    ditherInto(flat(4, 4, 255), out, 4, 4, { solid: SOLID, dots: DOTS });
    expect(tonesOf(out).every((tone) => tone.join() === DOTS.join())).toBe(true);
  });

  it("spreads a mid grey as a pattern of both tones (ordered dithering)", () => {
    const out = new Uint8ClampedArray(4 * 4 * 4);
    ditherInto(flat(4, 4, 128), out, 4, 4, { solid: SOLID, dots: DOTS });
    const dots = tonesOf(out).filter((tone) => tone.join() === DOTS.join()).length;
    // Half the 4 × 4 Bayer cell, give or take the contrast boost.
    expect(dots).toBeGreaterThanOrEqual(6);
    expect(dots).toBeLessThanOrEqual(10);
  });
});
