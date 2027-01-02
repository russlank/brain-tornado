import { tagsOf, type IdeaNode } from '../core/index.ts';
import type { Rect, Size } from '../geometry/index.ts';
import type { MeasureWidth } from '../layout/index.ts';
import { TAG_BOX, TAG_GAP, TITLE_BOX } from './style.ts';
import { createCanvasMeasure, sizeText, type SizedText } from './text-sizer.ts';

/** What an idea shows: its title, and below it the tags that are only in its notes. */
export interface Card {
  /** Its box is the upper part of the card. */
  readonly title: SizedText;
  /** All tags that are only in the notes. */
  readonly noteTags: readonly string[];
  /** As many of them as the card has room for. */
  readonly labels: readonly TagLabel[];
  readonly size: Size;
}

export interface TagLabel {
  /** Missing for the label that tells how many tags are not shown. */
  readonly tag?: string;
  readonly text: SizedText;
  /** From the corner of the card. */
  readonly box: Rect;
}

/** More would make the card larger than what it is about. */
const MAX_TAGS = 6;

/** Sizes cards. They are kept as long as the idea is the same, which a changed one never is. */
export class CardSizer {
  readonly widthOfTitle: MeasureWidth;
  readonly widthOfTag: MeasureWidth;
  readonly #cards = new WeakMap<IdeaNode, Card>();

  constructor(fontFamily: string) {
    this.widthOfTitle = createCanvasMeasure(fontFamily, TITLE_BOX.fontSize);
    this.widthOfTag = createCanvasMeasure(fontFamily, TAG_BOX.fontSize);
  }

  cardOf(node: IdeaNode): Card {
    let card = this.#cards.get(node);
    if (!card) {
      card = this.#create(node);
      this.#cards.set(node, card);
    }
    return card;
  }

  #create({ title, notes }: IdeaNode): Card {
    const sized = sizeText(title, this.widthOfTitle, TITLE_BOX);
    const noteTags = notes ? tagsOf(title, notes).slice(tagsOf(title).length) : [];
    if (noteTags.length === 0) return { title: sized, noteTags, labels: [], size: sized.size };
    const rows = rowsOf(this.#labelsFor(noteTags));
    const width = Math.max(
      sized.size.width,
      ...rows.map((row) => widthOfRow(row) + 2 * TITLE_BOX.paddingX),
    );
    const { height } = sized.size;
    const rowHeight = TAG_BOX.lineHeight + TAG_GAP;
    return {
      title: { ...sized, size: { width, height } },
      noteTags,
      labels: rows.flatMap((row, i) => placeRow(row, width, height - TAG_GAP + i * rowHeight)),
      size: { width, height: height + rows.length * rowHeight },
    };
  }

  #labelsFor(tags: readonly string[]): Omit<TagLabel, 'box'>[] {
    const size = (text: string) => sizeText(text, this.widthOfTag, TAG_BOX);
    const labels = tags.slice(0, MAX_TAGS).map((tag) => ({ tag, text: size(tag) }));
    const more = tags.length - MAX_TAGS;
    return more > 0 ? [...labels, { text: size(`+${more}`) }] : labels;
  }
}

type Row = readonly Omit<TagLabel, 'box'>[];

/** Fills each row as far as a title may be wide. */
function rowsOf(labels: Row): Row[] {
  const rows: Row[] = [];
  for (const label of labels) {
    const extended = [...(rows.at(-1) ?? []), label];
    if (extended.length > 1 && widthOfRow(extended) <= TITLE_BOX.maxWidth) rows.pop();
    else extended.splice(0, extended.length - 1);
    rows.push(extended);
  }
  return rows;
}

function widthOfRow(row: Row): number {
  return row.reduce((sum, { text }) => sum + text.size.width, (row.length - 1) * TAG_GAP);
}

/** In the middle, like the title. */
function placeRow(row: Row, width: number, y: number): TagLabel[] {
  let x = (width - widthOfRow(row)) / 2;
  return row.map((label) => {
    const box = { x, y, ...label.text.size };
    x += box.width + TAG_GAP;
    return { ...label, box };
  });
}
