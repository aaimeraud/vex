// The motion tokens live in CSS (globals.css). A library that takes its
// timings as numbers reads them from there, so the token stays the only
// source of a duration.

/** "28ms" → 28, ".52s" → 520; null when it is not a CSS duration. */
export function durationMs(value: string): number | null {
  const match = /^\s*(\d*\.?\d+)(ms|s)\s*$/.exec(value);
  if (match === null) return null;
  const [, amount, unit] = match;
  return Number(amount) * (unit === "s" ? 1000 : 1);
}
