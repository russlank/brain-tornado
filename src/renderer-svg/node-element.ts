import { displayTitle, type NodeId } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';
import type { Card, TagLabel } from './card.ts';
import { NODE_STYLE, TAG_BOX, TITLE_BOX } from './style.ts';
import { createSvg, setAttributes } from './svg.ts';
import { createLines, placeLines } from './text-sizer.ts';

export interface NodeAppearance {
  readonly box: Rect;
  readonly title: string;
  readonly card: Card;
  readonly hasNotes: boolean;
  /** What a screen reader tells besides the title; may be empty. */
  readonly description: string;
  /** Color class of the main branch; undefined for the root. */
  readonly branchClass: string | undefined;
  /** Shown only because of others, and therefore paler. */
  readonly isOnTheWay: boolean;
  /** Undefined when the node has no children. */
  readonly collapsed: boolean | undefined;
  readonly hiddenCount: number;
  readonly level: number;
  readonly position: number;
  readonly siblingCount: number;
}

/** The SVG elements of one node. Titles are written as text and never as markup. */
export class NodeElement {
  readonly group: SVGGElement;
  readonly #tooltip = createSvg('title');
  readonly #box = createSvg('rect', { class: 'bt-box', rx: NODE_STYLE.cornerRadius });
  readonly #text = createSvg('text', { class: 'bt-text' });
  readonly #tags = createSvg('g', { 'aria-hidden': 'true' });
  #notesMark: SVGGElement | undefined;
  #toggle: { group: SVGGElement; label: SVGTextElement } | undefined;
  #card: Card | undefined;
  #classes = '';
  #isActive = false;
  #isDragged = false;

  constructor(nodeId: NodeId, elementId: string) {
    this.group = createSvg('g', {
      id: elementId,
      role: 'treeitem',
      'aria-selected': 'false',
      'data-node-id': nodeId,
    });
    this.group.append(this.#tooltip, this.#box, this.#text, this.#tags);
  }

  update(appearance: NodeAppearance): void {
    const { box, title, branchClass, collapsed } = appearance;
    const way = appearance.isOnTheWay ? ' bt-on-the-way' : '';
    this.#classes = `bt-node ${branchClass ?? 'bt-root'}${way}`;
    this.#updateClasses();
    setAttributes(this.group, {
      transform: `translate(${box.x} ${box.y})`,
      'aria-label': displayTitle(title),
      'aria-level': appearance.level,
      'aria-posinset': appearance.position,
      'aria-setsize': appearance.siblingCount,
    });
    if (!appearance.description) this.group.removeAttribute('aria-description');
    else setAttributes(this.group, { 'aria-description': appearance.description });
    if (collapsed === undefined) this.group.removeAttribute('aria-expanded');
    else setAttributes(this.group, { 'aria-expanded': String(!collapsed) });

    setAttributes(this.#box, { width: box.width, height: box.height });
    if (this.#tooltip.textContent !== title) this.#tooltip.textContent = title;
    this.#updateCard(appearance.card);
    this.#updateNotesMark(appearance);
    this.#updateToggle(appearance);
  }

  setSelected(selected: boolean, active: boolean): void {
    setAttributes(this.group, { 'aria-selected': String(selected) });
    this.#isActive = active;
    this.#updateClasses();
  }

  setDragged(dragged: boolean): void {
    this.#isDragged = dragged;
    this.#updateClasses();
  }

  #updateClasses(): void {
    const active = this.#isActive ? ' bt-active' : '';
    const dragged = this.#isDragged ? ' bt-dragged' : '';
    setAttributes(this.group, { class: this.#classes + active + dragged });
  }

  #updateCard(card: Card): void {
    if (card === this.#card) return;
    this.#card = card;
    this.#text.replaceChildren(...createLines(card.title, TITLE_BOX));
    this.#tags.replaceChildren(...card.labels.map(createTagLabel));
  }

  #updateNotesMark({ box, hasNotes }: NodeAppearance): void {
    if (!hasNotes) {
      this.#notesMark?.remove();
      this.#notesMark = undefined;
      return;
    }
    if (!this.#notesMark) {
      this.#notesMark = createNotesMark();
      this.group.append(this.#notesMark);
    }
    setAttributes(this.#notesMark, { transform: `translate(${box.width - 8} 0)` });
  }

  #updateToggle({ box, collapsed, hiddenCount }: NodeAppearance): void {
    if (collapsed === undefined) {
      this.#toggle?.group.remove();
      this.#toggle = undefined;
      return;
    }
    if (!this.#toggle) {
      const group = createSvg('g', { class: 'bt-toggle', 'aria-hidden': 'true' });
      const label = createSvg('text', { y: 3.5 });
      group.append(createTarget(NODE_STYLE.toggleRadius));
      group.append(createSvg('circle', { r: NODE_STYLE.toggleRadius }), label);
      // Below the box, so that its target never takes taps from a short title.
      this.#box.before(group);
      this.#toggle = { group, label };
    }
    setAttributes(this.#toggle.group, {
      transform: `translate(${box.width + NODE_STYLE.toggleOffset} ${box.height / 2})`,
    });
    this.#toggle.label.textContent = !collapsed ? '−' : hiddenCount > 99 ? '99+' : `${hiddenCount}`;
  }
}

function createTagLabel({ tag, text, box }: TagLabel): SVGGElement {
  const { x, y, width, height } = box;
  const label = createSvg('g', { class: 'bt-tag-label', transform: `translate(${x} ${y})` });
  if (tag !== undefined) setAttributes(label, { 'data-tag': tag });
  const letters = createSvg('text');
  for (const { line, ...place } of placeLines(text, TAG_BOX)) {
    setAttributes(letters, place);
    letters.textContent = line;
  }
  label.append(createSvg('rect', { width, height, rx: height / 2 }), letters);
  return label;
}

/** A small sheet with lines of text on a disk in the color of the branch. */
function createNotesMark(): SVGGElement {
  const mark = createSvg('g', { class: 'bt-notes', 'aria-hidden': 'true' });
  const lines = createSvg('path', { d: 'M-3.5 -3h7M-3.5 0h7M-3.5 3h4' });
  mark.append(createTarget(NODE_STYLE.notesRadius));
  mark.append(createSvg('circle', { r: NODE_STYLE.notesRadius }), lines);
  return mark;
}

/** Receives taps. Nobody sees it, and on touch screens it is larger than what it belongs to. */
function createTarget(radius: number): SVGCircleElement {
  return createSvg('circle', { class: 'bt-target', r: radius });
}
