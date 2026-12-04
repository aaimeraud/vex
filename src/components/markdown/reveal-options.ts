import type { AnimateOptions } from "streamdown";

import { durationMs } from "@/lib/css-duration";

// Past this many words, the rest appear with the last one: a long message
// should not take seconds to finish appearing.
const MAX_STAGGERED_WORDS = 120;

/**
 * Streamdown's word-by-word fade-in, timed by the motion tokens. Browser
 * only: it reads the tokens from the page's CSS.
 */
export function revealOptions(): AnimateOptions {
  const css = getComputedStyle(document.documentElement);
  // The fallbacks only matter if the stylesheet is missing.
  const stagger = durationMs(css.getPropertyValue("--duration-word-stagger")) ?? 0;
  const duration = durationMs(css.getPropertyValue("--duration-word")) ?? 0;
  return {
    animation: "fadeIn",
    sep: "word",
    stagger,
    duration,
    // Empty only without the stylesheet: Streamdown then uses its default.
    easing: css.getPropertyValue("--ease-reveal").trim() || undefined,
    // Past this many words the rest appear with the last one: a long
    // message should not take seconds to finish appearing.
    maxBacklogMs: MAX_STAGGERED_WORDS * stagger,
  };
}
