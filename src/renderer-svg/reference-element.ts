import { LABEL_BOX, LABEL_CORNER_RADIUS } from './style.ts';
import { createSvg, setAttributes } from './svg.ts';
import { placeLines } from './text-sizer.ts';
import { curvePath, headsPath, type VisibleReference } from './visible-references.ts';

/** The SVG elements of one reference. */
export class ReferenceElement {
  readonly group: SVGGElement;
  /** Invisible and wide, because a dotted line is hard to hit. */
  readonly #target = createSvg('path', { class: 'bt-reference-target' });
  readonly #line = createSvg('path', { class: 'bt-reference-line' });
  readonly #heads = createSvg('path', { class: 'bt-reference-heads' });
  readonly #label = createSvg('g');

  constructor(key: string) {
    this.group = createSvg('g', { class: 'bt-reference', 'data-reference': key });
    this.group.append(this.#target, this.#line, this.#heads, this.#label);
  }

  update(reference: VisibleReference): void {
    const d = curvePath(reference.curve);
    setAttributes(this.#target, { d });
    setAttributes(this.#line, { d });
    setAttributes(this.#heads, { d: headsPath(reference) });
    this.#updateLabel(reference.label);
  }

  /** `isRelated` when one of the ideas is selected. */
  setSelected(isSelected: boolean, isRelated: boolean): void {
    this.group.classList.toggle('bt-selected', isSelected);
    this.group.classList.toggle('bt-related', isRelated);
  }

  #updateLabel(label: VisibleReference['label']): void {
    if (!label) return this.#label.replaceChildren();
    const { x, y, width, height } = label.box;
    setAttributes(this.#label, { transform: `translate(${x} ${y})` });
    // The full text, because the drawn one may be shortened.
    const tooltip = createSvg('title');
    tooltip.textContent = label.text;
    const text = createSvg('text');
    for (const { line, x, y } of placeLines(label.sized, LABEL_BOX)) {
      const span = createSvg('tspan', { x, y });
      span.textContent = line;
      text.append(span);
    }
    const frame = createSvg('rect', { width, height, rx: LABEL_CORNER_RADIUS });
    this.#label.replaceChildren(tooltip, frame, text);
  }
}
