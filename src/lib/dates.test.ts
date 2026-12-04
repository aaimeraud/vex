import { describe, expect, it } from "vitest";

import { daySeparator, fullDate, listGroup, listLabel, messageTime, stampTime } from "./dates";

// Local dates: the module formats in the device's time zone.
const now = new Date(2026, 11, 4, 15, 0); // Friday 4 December 2026, 15:00

describe("messageTime", () => {
  it("shows hours and minutes", () => {
    expect(messageTime(new Date(2026, 11, 4, 14, 32))).toBe("14:32");
    expect(messageTime(new Date(2026, 11, 4, 9, 5))).toBe("09:05");
  });
});

describe("stampTime", () => {
  it("shows the time alone for today", () => {
    expect(stampTime(new Date(2026, 11, 4, 8, 7), now)).toBe("08:07");
  });

  it("adds the day otherwise", () => {
    expect(stampTime(new Date(2026, 11, 3, 23, 59), now)).toBe("Hier 23:59");
    expect(stampTime(new Date(2026, 10, 3, 9, 5), now)).toBe("3 nov. 09:05");
  });
});

describe("listLabel", () => {
  it("shows the time for today", () => {
    expect(listLabel(new Date(2026, 11, 4, 8, 7), now)).toBe("08:07");
  });

  it("says « Hier » for yesterday, even a few minutes before midnight", () => {
    expect(listLabel(new Date(2026, 11, 3, 23, 59), now)).toBe("Hier");
  });

  it("shows the weekday within the last week", () => {
    expect(listLabel(new Date(2026, 11, 1, 10, 0), now)).toBe("Mardi");
  });

  it("shows day and short month further back", () => {
    expect(listLabel(new Date(2026, 10, 3, 10, 0), now)).toBe("3 nov.");
  });

  it("adds the year when it differs", () => {
    expect(listLabel(new Date(2025, 11, 3, 10, 0), now)).toBe("3 déc. 2025");
  });
});

describe("daySeparator", () => {
  it("says « Aujourd’hui » and « Hier »", () => {
    expect(daySeparator(new Date(2026, 11, 4, 1, 0), now)).toBe("Aujourd’hui");
    expect(daySeparator(new Date(2026, 11, 3, 12, 0), now)).toBe("Hier");
  });

  it("spells out older days", () => {
    expect(daySeparator(new Date(2026, 11, 1, 12, 0), now)).toBe("Mardi 1 décembre");
  });

  it("adds the year when it differs", () => {
    expect(daySeparator(new Date(2025, 11, 1, 12, 0), now)).toBe("Lundi 1 décembre 2025");
  });
});

describe("listGroup", () => {
  it("groups by « Aujourd’hui », « Hier », « Cette semaine » and « Plus ancien »", () => {
    expect(listGroup(new Date(2026, 11, 4, 0, 1), now)).toBe("Aujourd’hui");
    expect(listGroup(new Date(2026, 11, 3, 12, 0), now)).toBe("Hier");
    expect(listGroup(new Date(2026, 10, 28, 12, 0), now)).toBe("Cette semaine");
    expect(listGroup(new Date(2026, 10, 27, 12, 0), now)).toBe("Plus ancien");
  });
});

describe("fullDate", () => {
  it("spells out the day, for the new conversation screen", () => {
    expect(fullDate(now)).toBe("Vendredi 4 décembre");
  });
});
