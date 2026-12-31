import { createSvg, setAttributes } from './svg.ts';
import { curvePath, headsPath, type VisibleReference } from './visible-references.ts';

/** The SVG elements of one reference. */
export class ReferenceElement {
  readonly group: SVGGElement;
  /** Invisible and wide, because a dotted line is hard to hit. */
  readonly #target = createSvg('path', { class: 'bt-reference-target' });
  readonly #line = createSvg('path', { class: 'bt-reference-line' });
  readonly #heads = createSvg('path', { class: 'bt-reference-heads' });

  constructor(key: string) {
    this.group = createSvg('g', { class: 'bt-reference', 'data-reference': key });
    this.group.append(this.#target, this.#line, this.#heads);
  }

  update(reference: VisibleReference): void {
    const d = curvePath(reference.curve);
    setAttributes(this.#target, { d });
    setAttributes(this.#line, { d });
    setAttributes(this.#heads, { d: headsPath(reference) });
  }

  /** `isRelated` when one of the ideas is selected. */
  setSelected(isSelected: boolean, isRelated: boolean): void {
    this.group.classList.toggle('bt-selected', isSelected);
    this.group.classList.toggle('bt-related', isRelated);
  }
}
