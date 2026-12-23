"use client";

import { cn } from "@/lib/utils";

import { LIST_BOUQUET, PANEL_BOUQUET } from "./bouquets";
import { Dither } from "./dither";

// Both sit at z-index -1: the panel around them must be its own stacking
// context (`isolate`), so they paint above its background and below its content.

/** The big bouquet in its own frame, beside or above the content. */
export function FramedBouquet({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none relative overflow-hidden rounded-lg", className)}>
      {/* Out of the flow: the canvas' own size never stretches the layout. */}
      <div className="absolute inset-0">
        <Dither layers={PANEL_BOUQUET} />
      </div>
    </div>
  );
}

/** The bouquet filling a screen, behind its content. */
export function PanelBouquet({ veiled = false }: { veiled?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-1">
      {/* Still while veiled: no motion to pay for under the blur. */}
      <Dither layers={PANEL_BOUQUET} motion={!veiled} />
      {/* Frosted over behind the lock screen. */}
      <div
        className={cn(
          "absolute inset-0 bg-bouquet-veil backdrop-blur-bouquet-veil transition-opacity duration-(--duration-fade) ease-hover",
          veiled ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}

/**
 * The flower band of a list, above its footer. It takes its own room, so rows
 * stop above it; a phone held sideways has none to spare.
 */
export function ListBouquet() {
  return (
    <div aria-hidden="true" className="pointer-events-none relative mx-2 mb-2 h-(--bouquet-band-height) shrink-0 overflow-hidden rounded-lg short:hidden">
      <div className="absolute inset-0">
        <Dither layers={LIST_BOUQUET} />
      </div>
    </div>
  );
}
