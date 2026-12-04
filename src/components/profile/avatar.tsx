"use client";

import { useMemo } from "react";

import { Dither, type Layer, type ToneColors } from "@/components/dither/dither";
import { initialOf, type ParticipantProfile } from "@/lib/profile/profile";
import { cn } from "@/lib/utils";

import { FlickerGrid } from "./flicker-grid";

// Every avatar of the app. Decoration only (aria-hidden): the name is always
// written next to it. See content/docs/design-system.mdx, « Avatars ».

export type AvatarSize = "xs" | "sm" | "md" | "lg";

const SIZES: Record<AvatarSize, string> = {
  // Only the grid: too small for a readable initial.
  xs: "size-4",
  sm: "size-6 text-xs",
  md: "size-7 text-sm",
  lg: "size-20 text-3xl",
};

/**
 * dithered: the photo, whole in its circle, in the two inks of the moment
 * (the initial without one). grid: the 8 × 8 flickering « écrit… » signal.
 */
type AvatarProps = { profile: ParticipantProfile; className?: string } & (
  | { variant: "grid"; size: AvatarSize }
  // xs is too small for a readable initial: the type keeps it to the grid.
  | { variant?: "dithered"; size: Exclude<AvatarSize, "xs"> }
);

export function Avatar({ profile, size, variant = "dithered", className }: AvatarProps) {
  if (variant === "grid") return <FlickerGrid profile={profile} className={cn(SIZES[size], className)} />;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink font-serif text-ink-dots select-none",
        SIZES[size],
        className,
      )}
    >
      {profile.avatarUrl === null ? initialOf(profile.name) : <DitheredPhoto url={profile.avatarUrl} />}
    </span>
  );
}

// Dark areas in the solid ink, light ones in dots: a face reads as in a print.
const PHOTO_TONES: ToneColors = { solid: "var(--ink-solid)", dots: "var(--ink-dots)" };

// Photos are 256 px squares: one centred layer fills the circle.
function DitheredPhoto({ url }: { url: string }) {
  const layers = useMemo<readonly Layer[]>(() => [{ src: url, x: 0.5, y: 0.5, size: 1, rotate: 0 }], [url]);
  return (
    <span className="absolute inset-0">
      {/* One dithered pixel per CSS pixel: a small face stays legible. */}
      <Dither layers={layers} tones={PHOTO_TONES} motion={false} cell={1} />
    </span>
  );
}
