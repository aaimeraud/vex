"use client";

import { useEffect, useState } from "react";

import { BAYER_LEVELS, bayerRank, ditherMask } from "@/lib/dither";
import { initialOf, type ParticipantProfile } from "@/lib/profile/profile";
import { cn } from "@/lib/utils";

// The « écrit… » signal: a participant's avatar reduced to 8 × 8 squares in
// the two inks of the moment, each one flickering at its own beat. With
// prefers-reduced-motion the squares stay still: the picture itself reads.

const GRID = 8;
const CELLS = Array.from({ length: GRID * GRID }, (_, index) => ({
  x: index % GRID,
  y: Math.floor(index / GRID),
}));

// Before the photo is read (and on the server): the Bayer pattern itself, a
// neutral half-tone that already looks like the grid.
const PLACEHOLDER = CELLS.map(({ x, y }) => bayerRank(x, y) >= BAYER_LEVELS / 2);

/** The 8 × 8 flickering grid of a participant. Avatar gives it its size. */
export function FlickerGrid({ profile, className }: { profile: ParticipantProfile; className?: string }) {
  const mask = useGridMask(profile);
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 grid-cols-8 overflow-hidden rounded-sm", className)}
    >
      {CELLS.map(({ x, y }, index) => (
        <span
          key={index}
          className={cn(mask[index] === true ? "bg-ink-dots" : "bg-ink", "motion-safe:animate-dither-blink")}
          // Neighbours never blink together: the Bayer rank spreads the start
          // times over one beat.
          style={{ animationDelay: `calc(var(--duration-dither-blink) * ${bayerRank(x, y) / BAYER_LEVELS})` }}
        />
      ))}
    </span>
  );
}

/** The dithered 8 × 8 mask of the photo, or of the initial without one. */
function useGridMask(profile: ParticipantProfile): readonly boolean[] {
  const { name, avatarUrl } = profile;
  const [mask, setMask] = useState<readonly boolean[]>(PLACEHOLDER);

  useEffect(() => {
    let cancelled = false;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = GRID;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) {
      console.error("FlickerGrid: no 2D canvas context, the grid stays a pattern");
      return;
    }
    const read = () => {
      if (!cancelled) setMask(ditherMask(context.getImageData(0, 0, GRID, GRID).data, GRID, GRID));
    };

    if (avatarUrl === null) {
      // The initial, light on dark like the dots on the ink. These colours
      // and this font only feed the luminance mask; nothing shows them.
      context.fillStyle = "black";
      context.fillRect(0, 0, GRID, GRID);
      context.fillStyle = "white";
      context.font = `bold ${GRID}px sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(initialOf(name), GRID / 2, GRID / 2 + 0.5);
      read();
    } else {
      const image = new Image();
      // Storage is another origin: CORS keeps the canvas readable.
      image.crossOrigin = "anonymous";
      image.src = avatarUrl;
      image
        .decode()
        .then(() => {
          context.drawImage(image, 0, 0, GRID, GRID);
          read();
        })
        .catch((error: unknown) => {
          // The pattern stays: the signal still shows someone types.
          console.error("FlickerGrid: could not load", avatarUrl, error);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [name, avatarUrl]);

  return mask;
}
