import type { NodeId } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';
import { NODE_STYLE, TEXT_STYLE } from './style.ts';
import { createSvg, setAttributes } from './svg.ts';
import type { SizedTitle } from './title-sizer.ts';

export interface NodeAppearance {
  readonly box: Rect;
  readonly title: string;
  readonly sizedTitle: SizedTitle;
  readonly hasNotes: boolean;
  /** Color class of the main branch; undefined for the root. */
  readonly branchClass: string | undefined;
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
  readonly #notesMark = createSvg('circle', { class: 'bt-notes', r: 4.5 });
  #toggle: { group: SVGGElement; label: SVGTextElement } | undefined;
  #sizedTitle: SizedTitle | undefined;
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
    this.group.append(this.#tooltip, this.#box, this.#text);
  }

  update(appearance: NodeAppearance): void {
    const { box, title, branchClass, collapsed } = appearance;
    this.#classes = `bt-node ${branchClass ?? 'bt-root'}`;
    this.#updateClasses();
    setAttributes(this.group, {
      transform: `translate(${box.x} ${box.y})`,
      'aria-label': title,
      'aria-level': appearance.level,
      'aria-posinset': appearance.position,
      'aria-setsize': appearance.siblingCount,
    });
    if (collapsed === undefined) this.group.removeAttribute('aria-expanded');
    else setAttributes(this.group, { 'aria-expanded': String(!collapsed) });

    setAttributes(this.#box, { width: box.width, height: box.height });
    if (this.#tooltip.textContent !== title) this.#tooltip.textContent = title;
    this.#updateText(appearance.sizedTitle);
    setAttributes(this.#notesMark, { cx: box.width - 6, cy: 1 });
    if (!appearance.hasNotes) this.#notesMark.remove();
    else if (!this.#notesMark.parentNode) this.#box.after(this.#notesMark);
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

  #updateText(sizedTitle: SizedTitle): void {
    if (sizedTitle === this.#sizedTitle) return;
    this.#sizedTitle = sizedTitle;
    const { fontSize, lineHeight } = TEXT_STYLE;
    // Moves the baseline so that the letters are vertically centered in their line.
    const firstBaseline = NODE_STYLE.paddingY + lineHeight / 2 + fontSize * 0.35;
    this.#text.replaceChildren(
      ...sizedTitle.lines.map((line, index) => {
        const x = sizedTitle.size.width / 2;
        const span = createSvg('tspan', { x, y: firstBaseline + index * lineHeight });
        span.textContent = line;
        return span;
      }),
    );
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
      group.append(createSvg('circle', { r: NODE_STYLE.toggleRadius }), label);
      this.group.append(group);
      this.#toggle = { group, label };
    }
    setAttributes(this.#toggle.group, {
      transform: `translate(${box.width + NODE_STYLE.toggleOffset} ${box.height / 2})`,
    });
    this.#toggle.label.textContent = !collapsed ? '−' : hiddenCount > 99 ? '99+' : `${hiddenCount}`;
  }
}
