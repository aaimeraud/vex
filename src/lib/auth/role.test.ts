import { describe, expect, it } from "vitest";

import { homePathFor, roleFromClaims } from "./role";

describe("roleFromClaims", () => {
  it("reads the responder role from app_metadata", () => {
    expect(roleFromClaims({ app_metadata: { role: "responder" } })).toBe("responder");
  });

  it("treats every other account as the user", () => {
    expect(roleFromClaims({ app_metadata: {} })).toBe("user");
    expect(roleFromClaims({})).toBe("user");
  });

  it("ignores a role written in user_metadata, which the user can edit", () => {
    expect(roleFromClaims({ user_metadata: { role: "responder" } })).toBe("user");
  });
});

describe("homePathFor", () => {
  it("sends the responder to /admin and the user to /", () => {
    expect(homePathFor("responder")).toBe("/admin");
    expect(homePathFor("user")).toBe("/");
  });
});
