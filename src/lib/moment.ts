// The time of day on the device drives the ink of the theme (design tokens
// --ink-*) and the greeting of a new conversation.

import { fr } from "./typography";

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

// Greetings of the "Nouvelle conversation" screen, by moment of the day.
export const GREETINGS: Record<Moment, readonly string[]> = {
  matin: [
    "Bien dormi ?",
    "Café d'abord, questions ensuite ?",
    "Qu'est-ce qui t'occupe ce matin ?",
    "Le jour se lève, et toi ?",
  ],
  journee: [
    "On s'y met ?",
    "Qu'est-ce qui te trotte dans la tête ?",
    "Une pause bien méritée ?",
    "Raconte, je t'écoute.",
  ],
  soir: [
    "Comment s'est passée ta journée ?",
    "Un dernier truc avant ce soir ?",
    "On refait le monde ?",
    "Ça mijote quoi ce soir ?",
  ],
  nuit: [
    "Encore debout ?",
    "Insomnie ou inspiration ?",
    "Les meilleures idées arrivent tard.",
    "Chut, tout le monde dort. Sauf nous.",
  ],
};

// A nod to the day of the week, added to the pool when it fits.
function weekdayGreetings(date: Date, moment: Moment): string[] {
  const day = date.getDay();
  if (day === 1 && moment === "matin") return ["Courage pour ce lundi."];
  if (day === 5 && moment !== "matin") return ["Enfin vendredi !"];
  if (day === 0) return ["Un dimanche tranquille ?"];
  return [];
}

/**
 * A greeting for this date. `draw` is a number in [0, 1), like
 * Math.random(): passed in so the choice is testable and stays the same
 * across renders.
 */
export function greetingAt(date: Date, draw: number): string {
  const moment = momentAt(date);
  const pool = [...GREETINGS[moment], ...weekdayGreetings(date, moment)];
  const index = Math.min(Math.floor(draw * pool.length), pool.length - 1);
  return fr(pool[index] ?? GREETINGS[moment][0] ?? "");
}
