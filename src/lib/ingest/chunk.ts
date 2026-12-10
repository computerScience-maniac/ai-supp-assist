/**
 * Splits a document into chunks small enough to search precisely,
 * but big enough to keep their meaning.
 *
 * Strategy:
 *  1. Split on paragraphs (blank lines), which keeps related sentences together.
 *  2. Split paragraphs that are too long into sentences (and, rarely, into hard cuts).
 *  3. Pack pieces into chunks of up to `maxChars`.
 *  4. Repeat the last short piece of each chunk at the start of the next one ("overlap"),
 *     so an answer that falls on a boundary is not cut in half.
 */

export type ChunkOptions = {
  maxChars?: number;
  overlapChars?: number;
};

export function splitIntoChunks(text: string, options: ChunkOptions = {}): string[] {
  const maxChars = options.maxChars ?? 1000;
  const overlapChars = options.overlapChars ?? 200;

  const pieces = normalize(text)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => splitLongPiece(p, maxChars));

  const chunks: string[] = [];
  let current: string[] = [];
  let currentLength = 0;

  for (const piece of pieces) {
    const addedLength = piece.length + (current.length ? 2 : 0); // 2 = the "\n\n" separator

    if (current.length && currentLength + addedLength > maxChars) {
      chunks.push(current.join("\n\n"));

      // Start the next chunk with the previous chunk's last piece, if it is short.
      const last = current[current.length - 1];
      const carry = last.length <= overlapChars && last.length + 2 + piece.length <= maxChars;
      current = carry ? [last] : [];
      currentLength = carry ? last.length : 0;
    }

    currentLength += piece.length + (current.length ? 2 : 0);
    current.push(piece);
  }

  if (current.length) chunks.push(current.join("\n\n"));
  return chunks;
}

/** Unify line endings, drop trailing spaces, collapse runs of blank lines. */
function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitLongPiece(piece: string, maxChars: number): string[] {
  if (piece.length <= maxChars) return [piece];

  // Split after sentence endings, then pack sentences back up to maxChars.
  const sentences = piece.split(/(?<=[.!?])\s+/);
  const result: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) result.push(current);
      current = "";
      // A single "sentence" longer than maxChars (e.g. a table row dump): hard cut.
      for (let i = 0; i < sentence.length; i += maxChars) {
        result.push(sentence.slice(i, i + maxChars));
      }
      continue;
    }
    if (current && current.length + 1 + sentence.length > maxChars) {
      result.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current) result.push(current);
  return result;
}
