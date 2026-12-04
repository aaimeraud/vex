// French typography for interface text: curly apostrophes, « » quotes and
// no-break spaces, so a line never starts with a lone "?" or "»".
// Interface strings are hard-coded (no i18n), so they go through `fr()`.

const NBSP = " "; // before ":" and inside « »
const NNBSP = " "; // thin, before ";", "!" and "?"

export function fr(text: string): string {
  return (
    text
      // Apostrophe between two letters: l'heure → l’heure.
      .replace(/(\p{L})'(\p{L})/gu, "$1’$2")
      // "texte" → « texte »
      .replace(/"([^"]*)"/g, `«${NBSP}$1${NBSP}»`)
      // Space (or nothing) after a word before ; ! ? → thin no-break space.
      // A run like "?!" only gets one space, before its first sign. The run
      // must end the word, so "?q=1" in a URL stays as is.
      .replace(/(\S)[   ]?([;!?]+)(?=\s|$|[»)])/gu, (match, before: string, signs: string) =>
        /[;!?]/.test(before) ? match : `${before}${NNBSP}${signs}`,
      )
      // Only a colon already preceded by a space: "14:32" and "https:" stay.
      .replace(/ :/g, `${NBSP}:`)
  );
}
