"use client";

import { Avatar } from "@/components/profile/avatar";
import type { ParticipantProfile } from "@/lib/profile/profile";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

import { useTyper } from "./typing-provider";

/** "Léo écrit…" at the end of the thread while the other types. */
export function TypingLine({ conversationId }: { conversationId: string }) {
  const typer = useTyper(conversationId);
  return (
    // Always rendered, at its height: the thread does not jump when it shows.
    <p
      aria-live="polite"
      className="mx-auto flex min-h-5 w-full max-w-2xl px-6 text-meta text-muted-foreground"
    >
      {typer !== null && <TypingIndicator typer={typer} />}
    </p>
  );
}

/**
 * The typer's flickering 8 × 8 grid and "Léo écrit…" ("Écrit…" without a
 * name). `grid={false}` where the grid already shows elsewhere on the row.
 */
export function TypingIndicator({
  typer,
  grid = true,
  className,
}: {
  typer: ParticipantProfile;
  grid?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5", className)}>
      {grid && <Avatar profile={typer} size="xs" variant="grid" />}
      <span className="truncate">
        {/* fr() is for the interface's own text, never for a participant's name. */}
        {typer.name === "" ? fr("Écrit…") : `${typer.name} ${fr("écrit…")}`}
      </span>
    </span>
  );
}
