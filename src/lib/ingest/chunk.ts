/**
 * Splits a document into chunks small enough to search precisely,
 * but big enough to keep their meaning.
 *
 * Strategy:
 *  1. Markdown documents are first split at their headings, so each section
 *     (for example one FAQ question) becomes its own chunk. Every chunk keeps the
 *     headings above it ("FAQ > Websites > Do you support Windows?") as context.
 *     Text without headings, such as most PDFs, is treated as one section.
 *  2. Inside a section, split on paragraphs (blank lines), which keeps related
 *     sentences together; paragraphs that are too long are split into sentences.
 *  3. Pack paragraphs into chunks of up to `maxChars`.
 *  4. Repeat the last short paragraph of a chunk at the start of the next one
 *     ("overlap"), so an answer that falls on a boundary is not cut in half.
 */

export type ChunkOptions = {
  maxChars?: number;
  overlapChars?: number;
};

type Section = { headings: string[]; body: string };

export function splitIntoChunks(text: string, options: ChunkOptions = {}): string[] {
  const maxChars = options.maxChars ?? 1000;
  const overlapChars = options.overlapChars ?? 200;

  return splitIntoSections(normalize(text)).flatMap(({ headings, body }) => {
    const header = headings.join("\n");
    const room = Math.max(maxChars - header.length - 2, maxChars / 2);
    return packParagraphs(body, room, overlapChars).map((chunk) => (header ? `${header}\n\n${chunk}` : chunk));
  });
}

/**
 * Splits Markdown at headings. Each section remembers the chain of headings above it.
 * Sections with no text of their own (a heading directly followed by a sub-heading)
 * are not kept as chunks; their heading still appears in the sub-sections' context.
 */
function splitIntoSections(text: string): Section[] {
  const sections: Section[] = [];
  const stack: { level: number; line: string }[] = [];
  let body: string[] = [];

  const flush = () => {
    const content = body.join("\n").trim();
    if (content) sections.push({ headings: stack.map((h) => h.line), body: content });
    body = [];
  };

  for (const line of text.split("\n")) {
    const heading = line.match(/^(#{1,6})\s+\S/);
    if (!heading) {
      body.push(line);
      continue;
    }
    flush();
    const level = heading[1].length;
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    stack.push({ level, line: line.trim() });
  }
  flush();

  return sections;
}

function packParagraphs(text: string, maxChars: number, overlapChars: number): string[] {
  const pieces = text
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
