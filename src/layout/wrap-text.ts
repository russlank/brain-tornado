export type MeasureWidth = (text: string) => number;

export interface WrapOptions {
  readonly maxWidth: number;
  readonly maxLines: number;
}

const ELLIPSIS = '…';
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Breaks text into lines at spaces and line breaks. A word that is too long for a line, such as a
 * URL or a sentence in a script without spaces, is broken between characters. Text that needs more
 * lines than allowed ends with an ellipsis.
 */
export function wrapText(
  text: string,
  widthOf: MeasureWidth,
  { maxWidth, maxLines }: WrapOptions,
): string[] {
  const fits = (line: string) => widthOf(line) <= maxWidth;
  const lines: string[] = [];
  for (const line of allLines(text.trim(), fits)) {
    if (lines.length === maxLines) {
      lines.push(shorten(lines.pop() as string, fits));
      break;
    }
    lines.push(line);
  }
  return lines;
}

/** Lazy, so that a very long text costs no more than the lines that are shown. */
function* allLines(text: string, fits: (line: string) => boolean): Generator<string> {
  for (const paragraph of text.split(/\r\n|\r|\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const extended = line === '' ? word : `${line} ${word}`;
      if (fits(extended)) {
        line = extended;
        continue;
      }
      if (line !== '') yield line;
      line = '';
      for (const piece of breakWord(word, fits)) {
        if (line !== '') yield line;
        line = piece;
      }
    }
    yield line;
  }
}

function* breakWord(word: string, fits: (line: string) => boolean): Generator<string> {
  let piece = '';
  for (const { segment } of graphemes.segment(word)) {
    if (piece !== '' && !fits(piece + segment)) {
      yield piece;
      piece = '';
    }
    piece += segment;
  }
  yield piece;
}

function shorten(line: string, fits: (line: string) => boolean): string {
  const characters = Array.from(graphemes.segment(line), ({ segment }) => segment);
  while (characters.length > 0 && !fits(characters.join('').trimEnd() + ELLIPSIS)) characters.pop();
  return characters.join('').trimEnd() + ELLIPSIS;
}
