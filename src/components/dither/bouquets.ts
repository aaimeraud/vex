import type { Layer } from "./dither";

// The flower cut-outs (public/flowers, WebP 400 px) arranged into bouquets
// for <Dither>. Positions are fractions of the canvas: see Layer.

/** The big bouquet behind a conversation panel. */
export const PANEL_BOUQUET: readonly Layer[] = [
  { src: "/flowers/hibiscus-trio.webp", x: 0.06, y: 0.5, size: 1.0, rotate: -8 },
  { src: "/flowers/lys.webp", x: 0.34, y: 0.12, size: 0.55, rotate: 18 },
  { src: "/flowers/orchidee-pourpre.webp", x: 0.88, y: 0.14, size: 0.48, rotate: 10 },
  { src: "/flowers/hibiscus-duo.webp", x: 0.6, y: 0.92, size: 0.62, rotate: -6 },
  { src: "/flowers/orchidee-rose.webp", x: 0.8, y: 0.56, size: 0.46, rotate: -14 },
  { src: "/flowers/cerisier.webp", x: 0.48, y: 0.5, size: 0.42, rotate: 4 },
  { src: "/flowers/hibiscus.webp", x: 0.2, y: 0.95, size: 0.5, rotate: 28 },
  { src: "/flowers/orchidee.webp", x: 1.0, y: 0.9, size: 0.42, rotate: 8 },
];

/** A smaller bunch rising from the bottom of a list (tall, narrow canvas). */
export const LIST_BOUQUET: readonly Layer[] = [
  { src: "/flowers/orchidee-rose.webp", x: 0.9, y: 0.55, size: 0.55, rotate: -18 },
  { src: "/flowers/hibiscus.webp", x: 0.15, y: 0.75, size: 0.7, rotate: 22 },
  { src: "/flowers/cerisier.webp", x: 0.6, y: 0.95, size: 0.5, rotate: 6 },
];
