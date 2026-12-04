"use client";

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
      {typer !== null && <TypingIndicator name={typer} />}
    </p>
  );
}

/**
 * A pulsing dot and "Léo écrit…" ("Écrit…" without a name). The shimmering
 * avatar comes with its own ticket.
 */
export function TypingIndicator({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5", className)}>
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full bg-ink-accent motion-safe:animate-[pulse_var(--duration-typing-pulse)_ease-in-out_infinite]"
      />
      <span className="truncate">
        {/* fr() is for the interface's own text, never for a participant's name. */}
        {name === "" ? fr("Écrit…") : `${name} ${fr("écrit…")}`}
      </span>
    </span>
  );
}
