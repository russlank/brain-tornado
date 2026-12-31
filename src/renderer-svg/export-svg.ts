import type { NodeId } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';
import { createScene, curve, type DiagramSource, type Place } from './scene.ts';
import { lightBranchColor, lightColor, NODE_STYLE, REFERENCE_STROKE, TEXT_STYLE } from './style.ts';
import { createSvg } from './svg.ts';
import { createCanvasMeasure, placeLines, TitleSizer } from './title-sizer.ts';
import { curvePath, headsPath } from './visible-references.ts';

export interface SvgExport {
  /** Content of the file. */
  readonly text: string;
  /** Number of ideas that are not in the file because their branch is collapsed. */
  readonly hiddenCount: number;
}

const PADDING = 24;

/**
 * Draws the visible ideas as a file of their own. It has fixed colors on a light background and
 * plain attributes instead of a style sheet, because many programs read only those. It contains no
 * controls, scripts, links or anything that is stored elsewhere.
 */
export function exportSvg(source: DiagramSource, fontFamily: string): SvgExport {
  const { document } = source;
  const widthOf = createCanvasMeasure(fontFamily);
  const sizer = new TitleSizer(widthOf);
  const { layout, places, references, bounds } = createScene(source, sizer);

  const [x, y] = [bounds.x - PADDING, bounds.y - PADDING];
  const [width, height] = [bounds.width + 2 * PADDING, bounds.height + 2 * PADDING];
  const svg = createSvg('svg', { width, height, viewBox: `${x} ${y} ${width} ${height}` });
  svg.append(createSvg('rect', { x, y, width, height, fill: lightColor('surface') }));

  const edges = createSvg('g', { fill: 'none', 'stroke-width': 2 });
  for (const { childId, start, end } of layout.edges) {
    const stroke = lightBranchColor(places.get(childId)?.branch);
    edges.append(createSvg('path', { d: curve(start, end), stroke }));
  }

  const color = lightColor('reference');
  const lines = createSvg('g', { fill: 'none', stroke: color, ...REFERENCE_STROKE });
  const heads = createSvg('g', { fill: color });
  for (const reference of references.values()) {
    lines.append(createSvg('path', { d: curvePath(reference.curve) }));
    const d = headsPath(reference);
    if (d) heads.append(createSvg('path', { d }));
  }

  const nodes = createSvg('g', {
    'font-family': fontFamily,
    'font-size': TEXT_STYLE.fontSize,
    'text-anchor': 'middle',
    'text-rendering': 'geometricPrecision',
  });
  const drawNode = (id: NodeId, box: Rect) => {
    const { branch } = places.get(id) as Place;
    const isRoot = id === document.rootId;
    const title = document.get(id)?.title ?? '';
    const group = createSvg('g', { transform: `translate(${box.x} ${box.y})` });
    // The full title, because the drawn one may be shortened.
    const tooltip = createSvg('title');
    tooltip.textContent = xmlText(title);
    const { width, height } = box;
    const frame = createSvg('rect', {
      width,
      height,
      rx: NODE_STYLE.cornerRadius,
      fill: lightColor(isRoot ? 'root' : 'surface'),
      stroke: lightBranchColor(branch),
      'stroke-width': 1.5,
    });
    group.append(tooltip, frame);
    const fill = lightColor(isRoot ? 'root-text' : 'text');
    for (const { line, x, y } of placeLines(sizer.measure(title))) {
      const textLength = widthOf(line);
      // The file may be shown with another font, which must not make the text leave its box. Each
      // line is an element of its own, because Firefox ignores the length of a `tspan`.
      const fit = textLength > 0 ? { textLength, lengthAdjust: 'spacingAndGlyphs' } : {};
      const text = createSvg('text', { x, y, fill, ...fit });
      text.textContent = xmlText(line);
      group.append(text);
    }
    nodes.append(group);
  };
  for (const [id, box] of layout.boxes) drawNode(id, box);

  svg.append(edges, lines, heads, nodes);
  const content = new XMLSerializer().serializeToString(svg);
  return {
    text: `<?xml version="1.0" encoding="UTF-8"?>\n${content}\n`,
    hiddenCount: document.size - layout.boxes.size,
  };
}

/** Replaces the characters that XML does not allow, not even escaped. */
function xmlText(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Surrogate}/gu, '\ufffd');
}
