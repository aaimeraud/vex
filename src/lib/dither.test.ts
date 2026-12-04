import { describe, expect, it } from "vitest";

import { BAYER_LEVELS, bayerRank, ditherInto, ditherMask, type Rgb } from "./dither";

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

describe("ditherMask", () => {
  it("marks the cells that take the dots tone, as ditherInto paints them", () => {
    const source = flat(8, 8, 128);
    const out = new Uint8ClampedArray(8 * 8 * 4);
    ditherInto(source, out, 8, 8, { solid: SOLID, dots: DOTS });
    const painted = tonesOf(out).map((tone) => tone[0] === DOTS[0]);
    expect(ditherMask(source, 8, 8)).toEqual(painted);
  });

  it("is all solid on black and all dots on white", () => {
    expect(ditherMask(flat(8, 8, 0), 8, 8).every((dot) => !dot)).toBe(true);
    expect(ditherMask(flat(8, 8, 255), 8, 8).every(Boolean)).toBe(true);
  });

  it("gives one cell per pixel", () => {
    expect(ditherMask(flat(8, 8, 90), 8, 8)).toHaveLength(64);
  });
});

describe("bayerRank", () => {
  it("gives every rank once in a 4 × 4 tile", () => {
    const ranks = Array.from({ length: 16 }, (_, i) => bayerRank(i % 4, Math.floor(i / 4)));
    expect(new Set(ranks).size).toBe(BAYER_LEVELS);
    expect(Math.min(...ranks)).toBe(0);
    expect(Math.max(...ranks)).toBe(BAYER_LEVELS - 1);
  });

  it("repeats every 4 cells", () => {
    expect(bayerRank(5, 6)).toBe(bayerRank(1, 2));
  });
});
