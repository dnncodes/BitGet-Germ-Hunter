// Single normaliser for pasted exchange credentials. Used by the UI and the service so that the
// displayed length and the value sent to the server are always identical.
//
// Removes: surrounding quotes/backticks, every whitespace and line-break character, control
// characters, and Unicode format characters (zero-width, BOM, soft hyphen, word joiner, bidi marks).
// Those invisible characters are the usual reason a pasted key shows one extra character.
export function normalizeCredential(input: unknown): string {
  let s = String(input ?? '');
  // Straight and typographic (smart) quotes often arrive from rich-text pastes.
  s = s.replace(/^[\s"'`\u201C\u201D\u2018\u2019]+|[\s"'`\u201C\u201D\u2018\u2019]+$/g, '');
  s = s.replace(/[\p{Cc}\p{Cf}\p{Z}\s]/gu, '');
  return s;
}
