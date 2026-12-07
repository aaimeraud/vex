"use client";

import { cn } from "@/lib/utils";

import { LIST_BOUQUET, PANEL_BOUQUET } from "./bouquets";
import { Dither } from "./dither";

// Both sit at z-index -1: the panel around them must be its own stacking
// context (`isolate`, or the glass' backdrop filter), so they paint above its
// background and below its content.

/** The bouquet filling a panel, behind its content. */
export function PanelBouquet({ veiled = false }: { veiled?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-1">
      {/* Still while veiled: no motion to pay for under the blur. */}
      <Dither layers={PANEL_BOUQUET} motion={!veiled} />
      {/* In a conversation the bouquet is frosted over, for reading. */}
      <div
        className={cn(
          "absolute inset-0 bg-bouquet-veil backdrop-blur-glass-soft transition-opacity duration-(--duration-fade) ease-hover",
          veiled ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}

/** A few flowers rising from the bottom of a list and fading upwards. */
export function ListBouquet() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 -z-1 h-(--bouquet-rise-height) mask-(--bouquet-rise-mask)"
    >
      <Dither layers={LIST_BOUQUET} />
    </div>
  );
}
