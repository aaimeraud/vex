import { revealSegments } from "@/lib/reveal";

/**
 * A message that just arrived, revealed word by word. The stagger and the
 * fade come from the motion tokens; `motion-safe` turns the animation off
 * for people who ask for reduced motion.
 */
export function RevealText({ text }: { text: string }) {
  return revealSegments(text).map((segment, index) =>
    segment.word === null ? (
      segment.text
    ) : (
      <span
        // Segments never move: the index is a stable key.
        key={index}
        className="motion-safe:animate-in motion-safe:fill-mode-both motion-safe:fade-in motion-safe:duration-(--duration-word) motion-safe:ease-reveal"
        style={{ animationDelay: `calc(${segment.word} * var(--duration-word-stagger))` }}
      >
        {segment.text}
      </span>
    ),
  );
}
