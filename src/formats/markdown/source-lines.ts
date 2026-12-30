/** Marks of list items at the start of a line, also several of them. */
const ITEM_MARKS = /^\s*(?:(?:[-+*]|\d{1,9}[.)])\s+)+/;

/** Gives access to the source of parsed blocks, which the parser locates only by line. */
export class SourceLines {
  readonly #lines: readonly string[];

  constructor(source: string) {
    this.#lines = source.split('\n');
  }

  /**
   * The source of a block without the indentation of the list around it.
   * @param startsItem whether the marks of a list item stand before the block in its first line
   */
  block([start, end]: readonly [number, number], startsItem: boolean): string[] {
    const lines = this.#lines.slice(start, end).map(expandIndentation);
    if (startsItem)
      lines[0] = lines[0]?.replace(ITEM_MARKS, (marks) => ' '.repeat(marks.length)) ?? '';
    // The parser may count blank lines after a block as part of it.
    while (lines.length > 1 && lines.at(-1)?.trim() === '') lines.pop();
    const width = indentationOf(lines[0] ?? '');
    return lines.map((line) => line.slice(Math.min(width, indentationOf(line))));
  }
}

function indentationOf(line: string): number {
  return line.length - line.trimStart().length;
}

function expandIndentation(line: string): string {
  let column = 0;
  return line.replace(/^[ \t]+/, (spaces) => {
    for (const space of spaces) column += space === '\t' ? 4 - (column % 4) : 1;
    return ' '.repeat(column);
  });
}
