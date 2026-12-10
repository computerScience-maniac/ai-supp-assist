import type { ChatSource } from "@/lib/chat-events";

/**
 * Readable names for the passages an answer cites, shared by the source list
 * under each answer and the copied/downloaded transcript.
 */

/** "refund-policy.md" -> "Refund policy" */
export function documentTitle(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** The headings a passage starts with. Chunks keep the headings above them, top level first. */
function passageHeadings(content: string): string[] {
  const headings: string[] = [];
  for (const line of content.split("\n")) {
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    if (!heading) break;
    headings.push(heading[1].trim());
  }
  return headings;
}

/** The passage without its leading headings, which `sourceLabel` already shows. */
export function passageBody(content: string): string {
  const lines = content.split("\n");
  const start = passageHeadings(content).length;
  return lines.slice(start).join("\n").trim() || content;
}

/**
 * "Refund policy: What is not refundable"
 *
 * The title is the document's top heading, without a "Company — " prefix and in
 * sentence case; or, for documents without headings (most PDFs), the file name.
 * The section is the deepest heading above the passage, if there is one besides the title.
 */
export function sourceLabel(source: Pick<ChatSource, "documentName" | "content">): string {
  const headings = passageHeadings(source.content);
  const fromHeading = headings[0]?.replace(/^.+?\s[—–-]\s/, "");
  const title = fromHeading ? sentenceCase(fromHeading) : documentTitle(source.documentName);
  const section = headings.length > 1 ? headings[headings.length - 1] : undefined;
  return section ? `${title}: ${section}` : title;
}

/** "Frequently Asked Questions" -> "Frequently asked questions" (acronyms like "SSL" are kept). */
function sentenceCase(text: string): string {
  return text.replace(/(?<=\s)[A-Z][a-z]+\b/g, (word) => word.toLowerCase());
}

/**
 * Source lines for a transcript: one line per passage, with every number that
 * cites it, e.g. "[2][3] Refund policy: What is not refundable".
 */
export function transcriptSourceLines(sources: ChatSource[]): string[] {
  const numbersByLabel = new Map<string, number[]>();
  for (const s of sources) {
    const label = sourceLabel(s);
    numbersByLabel.set(label, [...(numbersByLabel.get(label) ?? []), s.number]);
  }
  return [...numbersByLabel].map(([label, numbers]) => `${numbers.map((n) => `[${n}]`).join("")} ${label}`);
}
