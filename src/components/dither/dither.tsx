"use client";

import { useEffect, useRef } from "react";

import { durationMs } from "@/lib/css-duration";
import { ditherInto, type Rgb, type Tones } from "@/lib/dither";

/**
 * One image of the composition. x, y: its centre, as a fraction of the
 * canvas; size: its height, relative to the canvas' larger side; rotate:
 * degrees. Layers are drawn back to front.
 */
export type Layer = { src: string; x: number; y: number; size: number; rotate: number };

/** The two tones as CSS colours (tokens): ground and pattern. */
export type ToneColors = { solid: string; dots: string };

export type DitherProps = {
  /** The images to compose, then dither. */
  layers: readonly Layer[];
  /**
   * By default the flowers are drawn in the moment's ink on a light ground:
   * the dots tone fills the ground, the solid ink draws the petals.
   */
  tones?: ToneColors;
  /** The layers sway a little. Always off with prefers-reduced-motion. */
  motion?: boolean;
  /** CSS pixels per dithered pixel: 1 keeps a small avatar's face readable. */
  cell?: number;
};

const DEFAULT_TONES: ToneColors = { solid: "var(--ink-dots)", dots: "var(--ink-solid)" };

// By default one dithered pixel covers 2 × 2 CSS pixels: the dots stay
// visible on a retina screen and the per-frame loop has four times fewer
// pixels.
const DEFAULT_CELL = 2;
// 30 frames a second: a smooth sway that stays light on a phone.
const FRAME_MS = 1000 / 30;
// Each layer starts its sway at a different point of the cycle, so the
// flowers never move in step.
const PHASE_STEP = 1.7;
// Amplitude of the sway, in dithered pixels and degrees: a breath, not a wind.
const SWAY_SHIFT = 1.5;
const SWAY_TURN = 1.5;
// Fallback when --duration-bouquet-sway cannot be read.
const DEFAULT_SWAY_MS = 12_600;

/**
 * A two-tone dithered picture (Bayer 4 × 4) drawn on a canvas, decoration
 * only (aria-hidden). See content/docs/design-system.mdx, « Bouquet tramé ».
 */
export function Dither({ layers, tones = DEFAULT_TONES, motion = true, cell = DEFAULT_CELL }: DitherProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { solid, dots } = tones;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const source = document.createElement("canvas");
    const sourceCtx = source.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx || !sourceCtx) {
      console.error("dither: no 2D canvas context, the bouquet stays plain");
      return;
    }

    let resolved: Tones = { solid: [0, 0, 0], dots: [0, 0, 0] };
    let cols = 0;
    let rows = 0;
    let output: ImageData | null = null;
    let frame = 0;
    let last = 0;
    let visible = true;
    let cancelled = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const darkTheme = window.matchMedia("(prefers-color-scheme: dark)");
    const swayMs =
      durationMs(getComputedStyle(canvas).getPropertyValue("--duration-bouquet-sway")) ?? DEFAULT_SWAY_MS;

    const images = layers.map((layer) => {
      const image = new Image();
      // Photos come from Storage, another origin: without CORS the canvas
      // is tainted and getImageData throws.
      image.crossOrigin = "anonymous";
      image.src = layer.src;
      return image;
    });

    const resolveTones = () => {
      resolved = { solid: cssColorToRgb(canvas, solid), dots: cssColorToRgb(canvas, dots) };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      cols = Math.max(1, Math.ceil(rect.width / cell));
      rows = Math.max(1, Math.ceil(rect.height / cell));
      canvas.width = source.width = cols;
      canvas.height = source.height = rows;
      output = ctx.createImageData(cols, rows);
    };

    const swaying = () => motion && visible && !reducedMotion.matches;

    const draw = (time: number) => {
      if (output === null) return;
      const angle = (time / swayMs) * 2 * Math.PI;
      const side = Math.max(cols, rows);
      const moving = swaying();

      sourceCtx.clearRect(0, 0, cols, rows);
      layers.forEach((layer, index) => {
        const image = images[index];
        if (image === undefined || !image.complete || image.naturalWidth === 0) return;
        const sway = moving ? Math.sin(angle + index * PHASE_STEP) : 0;
        const height = side * layer.size;
        const width = (image.naturalWidth / image.naturalHeight) * height;
        sourceCtx.save();
        sourceCtx.translate(cols * layer.x + sway * SWAY_SHIFT, rows * layer.y + sway);
        sourceCtx.rotate(((layer.rotate + sway * SWAY_TURN) * Math.PI) / 180);
        sourceCtx.drawImage(image, -width / 2, -height / 2, width, height);
        sourceCtx.restore();
      });
      ditherInto(sourceCtx.getImageData(0, 0, cols, rows).data, output.data, cols, rows, resolved);
      ctx.putImageData(output, 0, 0);
    };

    const loop = (time: number) => {
      if (time - last >= FRAME_MS) {
        // Keep the remainder so frames stay evenly spaced on a 60 Hz screen.
        last = time - ((time - last) % FRAME_MS);
        draw(time);
      }
      frame = requestAnimationFrame(loop);
    };

    // Draws once, then animates only while it moves and is on screen.
    const start = () => {
      cancelAnimationFrame(frame);
      draw(performance.now());
      if (swaying()) frame = requestAnimationFrame(loop);
    };

    // The ink follows the theme and the moment (data-moment on <html>).
    const restyle = () => {
      resolveTones();
      start();
    };
    const momentObserver = new MutationObserver(restyle);
    const sizeObserver = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    // A closed sidebar or a scrolled-away panel costs nothing.
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      start();
    });

    void Promise.all(
      images.map((image) =>
        image.decode().catch((error: unknown) => {
          // The bouquet is drawn without this flower rather than not at all.
          console.error("dither: could not load", image.src, error);
        }),
      ),
    ).then(() => {
      if (cancelled) return;
      resolveTones();
      resize();
      start();
      sizeObserver.observe(canvas);
      visibilityObserver.observe(canvas);
      momentObserver.observe(document.documentElement, { attributeFilter: ["data-moment"] });
      darkTheme.addEventListener("change", restyle);
      reducedMotion.addEventListener("change", start);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      visibilityObserver.disconnect();
      momentObserver.disconnect();
      darkTheme.removeEventListener("change", restyle);
      reducedMotion.removeEventListener("change", start);
    };
  }, [layers, solid, dots, motion, cell]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none size-full [image-rendering:pixelated]"
      // Painted before the first frame, so the space never flashes empty.
      style={{ backgroundColor: solid }}
    />
  );
}

// Any CSS colour (a token, hex, oklch…) as RGB: the browser computes it on a
// hidden element, then a 1 × 1 canvas turns it into bytes.
function cssColorToRgb(anchor: HTMLElement, color: string): Rgb {
  const probe = document.createElement("span");
  probe.style.color = color;
  probe.hidden = true;
  // Inside the canvas' parent, so the tokens resolve as they do there.
  (anchor.parentElement ?? document.body).append(probe);
  const computed = getComputedStyle(probe).color;
  probe.remove();

  const pixel = document.createElement("canvas").getContext("2d");
  if (pixel === null) {
    console.error("dither: no 2D canvas context to read", color);
    return [0, 0, 0];
  }
  pixel.canvas.width = pixel.canvas.height = 1;
  pixel.fillStyle = computed;
  pixel.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = pixel.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}
