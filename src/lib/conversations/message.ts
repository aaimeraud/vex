import { fr } from "@/lib/typography";

// Same rules as the `check` constraint of public.messages, checked first in
// the Server Actions to give a clear message in French.

export const MESSAGE_MAX_LENGTH = 10_000;

// The characters btrim() removes in the check: JS trim() removes more (such as
// the non-breaking space), which would refuse messages the database accepts.
const BLANK = /^[ \t\n\r]*$/;

export type BodyValidation = { ok: true; body: string } | { ok: false; error: string };

export function validateMessageBody(body: string): BodyValidation {
  if (BLANK.test(body)) {
    return { ok: false, error: fr("Ton message est vide.") };
  }
  // PostgreSQL counts characters (code points), not UTF-16 units.
  if ([...body].length > MESSAGE_MAX_LENGTH) {
    return { ok: false, error: fr("Ton message dépasse 10 000 caractères.") };
  }
  return { ok: true, body };
}
