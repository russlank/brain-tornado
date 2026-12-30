import type { Size } from '../geometry/index.ts';
import { wrapText, type MeasureWidth } from '../layout/index.ts';
import { NODE_STYLE, TEXT_STYLE } from './style.ts';

export interface SizedTitle {
  readonly lines: readonly string[];
  /** Size of the whole node box. */
  readonly size: Size;
}

/** Wraps titles and computes box sizes. Results are kept while their titles stay in use. */
export class TitleSizer {
  readonly #widthOf: MeasureWidth;
  #recent = new Map<string, SizedTitle>();
  #previous = new Map<string, SizedTitle>();

  constructor(widthOf: MeasureWidth) {
    this.#widthOf = widthOf;
  }

  /** Starts a layout pass. Titles that the pass before did not use are forgotten. */
  startPass(): void {
    this.#previous = this.#recent;
    this.#recent = new Map();
  }

  /** Forgets everything, for use after the font has changed. */
  clear(): void {
    this.#recent.clear();
    this.#previous.clear();
  }

  measure(title: string): SizedTitle {
    let result = this.#recent.get(title);
    if (!result) {
      result = this.#previous.get(title) ?? this.#compute(title);
      this.#recent.set(title, result);
    }
    return result;
  }

  #compute(title: string): SizedTitle {
    const lines = wrapText(title, this.#widthOf, TEXT_STYLE);
    const textWidth = Math.max(...lines.map(this.#widthOf));
    return {
      lines,
      size: {
        width: Math.ceil(Math.max(NODE_STYLE.minWidth, textWidth + 2 * NODE_STYLE.paddingX)),
        height: lines.length * TEXT_STYLE.lineHeight + 2 * NODE_STYLE.paddingY,
      },
    };
  }
}

/** Position of each line within the node box: its horizontal center and its baseline. */
export function placeLines({ lines, size }: SizedTitle) {
  const { fontSize, lineHeight } = TEXT_STYLE;
  // Moves the baseline so that the letters are vertically centered in their line.
  const firstBaseline = NODE_STYLE.paddingY + lineHeight / 2 + fontSize * 0.35;
  const x = size.width / 2;
  return lines.map((line, index) => ({ line, x, y: firstBaseline + index * lineHeight }));
}

/** Measures with a canvas, which needs no layout work in the page. */
export function createCanvasMeasure(fontFamily: string): MeasureWidth {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new Error('This browser cannot measure text.');
  // The same setting as in the style of the diagram.
  context.textRendering = 'geometricPrecision';
  return (text) => {
    // Set every time: a font that has loaded since then must be looked up again.
    context.font = `${TEXT_STYLE.fontSize}px ${fontFamily}`;
    return context.measureText(text).width;
  };
}
