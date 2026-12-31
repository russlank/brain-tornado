import type { Size } from '../geometry/index.ts';
import { wrapText, type MeasureWidth } from '../layout/index.ts';
import { LABEL_BOX, TITLE_BOX, type TextBoxStyle } from './style.ts';
import { createSvg } from './svg.ts';

export interface SizedText {
  readonly lines: readonly string[];
  /** Size of the whole box. */
  readonly size: Size;
}

/** Wraps texts and computes the sizes of their boxes. Results are kept while texts stay in use. */
export class TextSizer {
  readonly #widthOf: MeasureWidth;
  readonly #style: TextBoxStyle;
  #recent = new Map<string, SizedText>();
  #previous = new Map<string, SizedText>();

  constructor(widthOf: MeasureWidth, style: TextBoxStyle) {
    this.#widthOf = widthOf;
    this.#style = style;
  }

  /** Starts a layout pass. Texts that the pass before did not use are forgotten. */
  startPass(): void {
    this.#previous = this.#recent;
    this.#recent = new Map();
  }

  measure(text: string): SizedText {
    let result = this.#recent.get(text);
    if (!result) {
      result = this.#previous.get(text) ?? this.#compute(text);
      this.#recent.set(text, result);
    }
    return result;
  }

  widthOf(line: string): number {
    return this.#widthOf(line);
  }

  #compute(text: string): SizedText {
    const { lineHeight, paddingX, paddingY, minWidth } = this.#style;
    const lines = wrapText(text, this.#widthOf, this.#style);
    const textWidth = Math.max(...lines.map(this.#widthOf));
    return {
      lines,
      size: {
        width: Math.ceil(Math.max(minWidth, textWidth + 2 * paddingX)),
        height: lines.length * lineHeight + 2 * paddingY,
      },
    };
  }
}

/** Measures all texts of a diagram. */
export interface TextSizers {
  readonly titles: TextSizer;
  readonly labels: TextSizer;
}

/** Create new ones when a font has loaded; see `createCanvasMeasure`. */
export function createSizers(fontFamily: string): TextSizers {
  const create = (style: TextBoxStyle) =>
    new TextSizer(createCanvasMeasure(fontFamily, style.fontSize), style);
  return { titles: create(TITLE_BOX), labels: create(LABEL_BOX) };
}

/** Position of each line within its box: its horizontal center and its baseline. */
export function placeLines({ lines, size }: SizedText, style: TextBoxStyle) {
  const { fontSize, lineHeight, paddingY } = style;
  // Moves the baseline so that the letters are vertically centered in their line.
  const firstBaseline = paddingY + lineHeight / 2 + fontSize * 0.35;
  const x = size.width / 2;
  return lines.map((line, index) => ({ line, x, y: firstBaseline + index * lineHeight }));
}

/** The lines as parts of one text element. */
export function createLines(sized: SizedText, style: TextBoxStyle): SVGTSpanElement[] {
  return placeLines(sized, style).map(({ line, x, y }) => {
    const span = createSvg('tspan', { x, y });
    span.textContent = line;
    return span;
  });
}

/**
 * Measures with a canvas, which needs no layout work in the page. Create a new one when fonts have
 * loaded, because WebKit does not look for a font again in an existing canvas.
 */
function createCanvasMeasure(fontFamily: string, fontSize: number): MeasureWidth {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new Error('This browser cannot measure text.');
  // The same setting as in the style of the diagram.
  context.textRendering = 'geometricPrecision';
  context.font = `${fontSize}px ${fontFamily}`;
  return (text) => context.measureText(text).width;
}
