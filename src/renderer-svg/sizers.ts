import { CardSizer } from './card.ts';
import { LABEL_BOX } from './style.ts';
import { createCanvasMeasure, TextSizer } from './text-sizer.ts';

/** Measures all texts of a diagram. */
export interface Sizers {
  readonly cards: CardSizer;
  readonly labels: TextSizer;
}

/** Create new ones when a font has loaded; see `createCanvasMeasure`. */
export function createSizers(fontFamily: string): Sizers {
  return {
    cards: new CardSizer(fontFamily),
    labels: new TextSizer(createCanvasMeasure(fontFamily, LABEL_BOX.fontSize), LABEL_BOX),
  };
}
