import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTestParticipant,
  deleteTestParticipant,
  redirectOf,
  signInAs,
  signOutOfJar,
  type TestParticipant,
} from "../../../test/participants";

import { landingPath, signOut } from "./actions";

let user: TestParticipant;
let responder: TestParticipant;

beforeAll(async () => {
  user = await createTestParticipant("user");
  responder = await createTestParticipant("responder");
});

afterAll(async () => {
  await Promise.all([deleteTestParticipant(user), deleteTestParticipant(responder)]);
});

describe("landingPath", () => {
  it("sends the user to /", async () => {
    await signInAs(user);
    expect(await landingPath()).toBe("/");
  });

  it("sends the responder to /admin", async () => {
    await signInAs(responder);
    expect(await landingPath()).toBe("/admin");
  });

  it("sends a visitor without a session back to /login", async () => {
    signOutOfJar();
    expect(await landingPath()).toBe("/login");
  });
});

describe("signOut", () => {
  it("ends the session and redirects to /login", async () => {
    await signInAs(user);

    expect(await redirectOf(signOut())).toBe("/login");
    expect(await landingPath()).toBe("/login");
  });
});
