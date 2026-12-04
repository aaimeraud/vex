import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("keeps the type scale tokens next to a text colour", () => {
    expect(cn("text-meta text-muted-foreground", "text-destructive")).toBe("text-meta text-destructive");
    expect(cn("text-greeting", "md:text-greeting-lg text-on-bouquet")).toBe(
      "text-greeting md:text-greeting-lg text-on-bouquet",
    );
  });

  it("still lets a later size win", () => {
    expect(cn("text-meta", "text-sm")).toBe("text-sm");
  });
});
