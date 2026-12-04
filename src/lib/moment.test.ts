import { describe, expect, it } from "vitest";

import { fr } from "./typography";
import { GREETINGS, greetingAt, momentAt, momentScript } from "./moment";

function at(hour: number, minute = 0) {
  return new Date(2026, 11, 4, hour, minute);
}

describe("momentAt", () => {
  it.each([
    [5, "matin"],
    [10, "matin"],
    [11, "journee"],
    [16, "journee"],
    [17, "soir"],
    [21, "soir"],
    [22, "nuit"],
    [0, "nuit"],
    [4, "nuit"],
  ] as const)("at %i h it is %s", (hour, moment) => {
    expect(momentAt(at(hour))).toBe(moment);
  });

  it("switches at the hour, not before", () => {
    expect(momentAt(at(10, 59))).toBe("matin");
  });
});

describe("momentScript", () => {
  it("sets data-moment on <html> from the device's hour, like momentAt", () => {
    const html = { dataset: {} as Record<string, string> };
    for (const hour of [0, 5, 11, 17, 22]) {
      new Function("document", "Date", momentScript())(
        { documentElement: html },
        class extends Date {
          override getHours() {
            return hour;
          }
        },
      );
      expect(html.dataset.moment).toBe(momentAt(at(hour)));
    }
  });
});

describe("greetingAt", () => {
  it("picks a greeting of the current moment, in French typography", () => {
    const greeting = greetingAt(at(8), 0);
    expect(GREETINGS.matin.map(fr)).toContain(greeting);
  });

  it("adds a nod to the weekday when it fits", () => {
    // Friday 4 December 2026, evening: "Enfin vendredi !" joins the pool.
    const friday = new Date(2026, 11, 4, 19, 0);
    const pool = GREETINGS.soir.length + 1;
    expect(greetingAt(friday, (pool - 1) / pool)).toBe(fr("Enfin vendredi !"));
  });

  it("is stable for a given draw", () => {
    expect(greetingAt(at(14), 0.5)).toBe(greetingAt(at(14), 0.5));
  });
});
