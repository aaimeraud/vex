import { fr } from "@/lib/typography";

/** The badge of a conversation with a message newer than the last read. */
export function UnreadDot() {
  return (
    <span className="size-2 shrink-0 rounded-full bg-ink-accent">
      <span className="sr-only">{fr("Non lue")}</span>
    </span>
  );
}
