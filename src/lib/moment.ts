// The time of day on the device drives the ink of the theme (design tokens
// --ink-*) and, later, the greeting of a new conversation.

export const MOMENTS = ["matin", "journee", "soir", "nuit"] as const;
export type Moment = (typeof MOMENTS)[number];

// First hour of each moment, in order. Night wraps around midnight.
const STARTS: readonly (readonly [Moment, number])[] = [
  ["matin", 5],
  ["journee", 11],
  ["soir", 17],
  ["nuit", 22],
];

export function momentAt(date: Date): Moment {
  const hour = date.getHours();
  let moment: Moment = "nuit";
  for (const [candidate, start] of STARTS) {
    if (hour >= start) moment = candidate;
  }
  return moment;
}

/**
 * Inline script for <head>: sets `data-moment` before the first paint, so the
 * page never flashes the wrong ink. Built from STARTS to stay in sync.
 */
export function momentScript(): string {
  const starts = JSON.stringify(STARTS);
  return `(function(){var h=new Date().getHours(),m="nuit",s=${starts};for(var i=0;i<s.length;i++){if(h>=s[i][1])m=s[i][0];}document.documentElement.dataset.moment=m;})();`;
}
