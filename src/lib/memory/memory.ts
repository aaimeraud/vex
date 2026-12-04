import { fr } from "@/lib/typography";

// The responder's note about a user: same limit as the table's check
// constraint, checked first to answer in French.

export const MEMORY_MAX_LENGTH = 50_000;

/** Characters as PostgreSQL counts them (code points), for the counter too. */
export function memoryLength(content: string): number {
  return [...content].length;
}

/** A count as French writes it: 50 000, with a narrow no-break space. */
export function formatCount(count: number): string {
  return count.toLocaleString("fr-FR");
}

export type MemoryValidation = { ok: true; content: string } | { ok: false; error: string };

export function validateMemory(content: string): MemoryValidation {
  // Kept exactly as written: it is a Markdown note, its blank lines count.
  if (memoryLength(content) > MEMORY_MAX_LENGTH) {
    return { ok: false, error: fr(`La mémoire dépasse ${formatCount(MEMORY_MAX_LENGTH)} caractères.`) };
  }
  return { ok: true, content };
}
