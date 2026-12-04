import { describe, expect, it } from "vitest";

import { isCronRequest } from "./authorize";

const SECRET = "un-secret-de-test-assez-long";

describe("isCronRequest", () => {
  it("accepts Vercel's header: Bearer and the secret", () => {
    expect(isCronRequest(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it("refuses a missing, wrong or badly formed header", () => {
    expect(isCronRequest(null, SECRET)).toBe(false);
    expect(isCronRequest("Bearer autre-chose", SECRET)).toBe(false);
    expect(isCronRequest(SECRET, SECRET)).toBe(false);
    expect(isCronRequest(`bearer ${SECRET}`, SECRET)).toBe(false);
  });

  it("refuses everything when no secret is configured", () => {
    expect(isCronRequest("Bearer ", "")).toBe(false);
    expect(isCronRequest("Bearer undefined", undefined)).toBe(false);
  });
});
