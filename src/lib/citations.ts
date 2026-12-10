/**
 * Renumbers citation markers while an answer is streaming.
 *
 * The model cites passages by their position in the prompt, e.g. "[4]" then "[2]".
 * Customers should see "[1]" then "[2]", in reading order, matching the source list.
 * This class rewrites markers on the fly and remembers which passage each number means.
 *
 * Markers can be split across stream pieces ("... [" + "4] ..."), so a possible
 * unfinished marker at the end of a piece is held back until the next piece arrives.
 */
export class CitationRenumberer {
  private pending = "";
  /** Passage position (1-based, as in the prompt) -> number shown to the customer. */
  private readonly displayNumber = new Map<number, number>();

  constructor(private readonly passageCount: number) {}

  /** Feed a piece of the answer; returns the text that is safe to show now. */
  push(piece: string): string {
    const text = this.pending + piece;
    // Hold back a trailing "[", "[1", "[1, 2" ... that may continue in the next piece.
    const unfinished = text.match(/\[[\d,\s]*$/);
    const cut = unfinished && unfinished[0].length <= 20 ? unfinished.index! : text.length;
    this.pending = text.slice(cut);
    return this.renumber(text.slice(0, cut));
  }

  /** Call when the answer is complete. Returns any remaining text. */
  flush(): string {
    const rest = this.renumber(this.pending);
    this.pending = "";
    return rest;
  }

  /** Cited passage positions (1-based), ordered by their displayed number. */
  citedPassages(): number[] {
    return [...this.displayNumber.entries()].sort((a, b) => a[1] - b[1]).map(([passage]) => passage);
  }

  private renumber(text: string): string {
    // Matches "[3]" and also "[1, 3]", which models sometimes write.
    return text.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_match, list: string) =>
      list
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => n >= 1 && n <= this.passageCount) // drop numbers that match no passage
        .map((n) => `[${this.numberFor(n)}]`)
        .join(""),
    );
  }

  private numberFor(passage: number): number {
    let shown = this.displayNumber.get(passage);
    if (shown === undefined) {
      shown = this.displayNumber.size + 1;
      this.displayNumber.set(passage, shown);
    }
    return shown;
  }
}
