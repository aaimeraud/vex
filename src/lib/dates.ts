// The only module that formats dates, and the only one with the fr-FR locale.
// Client side only: dates are shown in the device's time zone, which the
// server does not know.

import { fr } from "@/lib/typography";

const LOCALE = "fr-FR";

const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit" });
const weekdayFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "long" });
const shortDateFormat = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short" });
const shortDateYearFormat = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const longDateFormat = new Intl.DateTimeFormat(LOCALE, {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const longDateYearFormat = new Intl.DateTimeFormat(LOCALE, {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const TODAY = fr("Aujourd'hui");
const YESTERDAY = fr("Hier");
const THIS_WEEK = fr("Cette semaine");
const OLDER = fr("Plus ancien");

/** "14:32" */
export function messageTime(date: Date): string {
  return timeFormat.format(date);
}

/** Date of a conversation in a list: "14:32", "Hier", "Mardi", "3 nov.", "3 déc. 2025". */
export function listLabel(date: Date, now: Date): string {
  const days = daysBetween(date, now);
  if (days === 0) return messageTime(date);
  if (days === 1) return YESTERDAY;
  if (days < 7) return capitalize(weekdayFormat.format(date));
  return sameYear(date, now) ? shortDateFormat.format(date) : shortDateYearFormat.format(date);
}

/** When a message was edited or replaced: "14:32", "Hier 14:32", "3 nov. 14:32". */
export function stampTime(date: Date, now: Date): string {
  return daysBetween(date, now) === 0 ? messageTime(date) : `${listLabel(date, now)} ${messageTime(date)}`;
}

/** Separator between the days of a thread: "Aujourd’hui", "Hier", "Mardi 1 décembre". */
export function daySeparator(date: Date, now: Date): string {
  const days = daysBetween(date, now);
  if (days === 0) return TODAY;
  if (days === 1) return YESTERDAY;
  return capitalize(
    sameYear(date, now) ? longDateFormat.format(date) : longDateYearFormat.format(date),
  );
}

/** "Vendredi 4 décembre", for the new conversation screen. */
export function fullDate(date: Date): string {
  return capitalize(longDateFormat.format(date));
}

/** Group of a conversation in the user's list. */
export function listGroup(date: Date, now: Date): string {
  const days = daysBetween(date, now);
  if (days === 0) return TODAY;
  if (days === 1) return YESTERDAY;
  if (days < 7) return THIS_WEEK;
  return OLDER;
}

/** True when both dates fall on the same calendar day, on the device. */
export function sameDay(a: Date, b: Date): boolean {
  return daysBetween(a, b) === 0;
}

// Calendar days between two dates, in the device's time zone: 23:59 the day
// before is "1", not "0".
function daysBetween(date: Date, now: Date): number {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Math.round absorbs the 23 h or 25 h days of daylight saving changes.
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

function sameYear(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear();
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
