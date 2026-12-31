import type { DocumentSnapshot } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';
import { curvePath, edgePath, headsPath } from './paths.ts';
import { createScene, type DiagramSource, type Place, type Scene } from './scene.ts';
import {
  LABEL_BOX,
  LABEL_CORNER_RADIUS,
  lightBranchColor,
  lightColor,
  NODE_STYLE,
  REFERENCE_STROKE,
  TITLE_BOX,
  type TextBoxStyle,
} from './style.ts';
import { createSvg } from './svg.ts';
import { createSizers, placeLines, type SizedText, type TextSizer } from './text-sizer.ts';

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
  const sizers = createSizers(fontFamily);
  const scene = createScene(source, sizers);
  const { layout, bounds } = scene;

  const [x, y] = [bounds.x - PADDING, bounds.y - PADDING];
  const [width, height] = [bounds.width + 2 * PADDING, bounds.height + 2 * PADDING];
  const svg = createSvg('svg', { width, height, viewBox: `${x} ${y} ${width} ${height}` });
  svg.append(createSvg('rect', { x, y, width, height, fill: lightColor('surface') }));

  const edges = drawEdges(scene);
  const references = drawReferences(scene, sizers.labels, fontFamily);
  const nodes = drawNodes(document, scene, sizers.titles, fontFamily);
  svg.append(edges, ...references, nodes);
  const content = new XMLSerializer().serializeToString(svg);
  return {
    text: `<?xml version="1.0" encoding="UTF-8"?>\n${content}\n`,
    hiddenCount: document.size - layout.boxes.size,
  };
}

function drawEdges({ layout, places }: Scene): SVGGElement {
  const edges = createSvg('g', { fill: 'none', 'stroke-width': 2 });
  for (const { childId, start, end } of layout.edges) {
    const stroke = lightBranchColor(places.get(childId)?.branch);
    edges.append(createSvg('path', { d: edgePath(start, end), stroke }));
  }
  return edges;
}

/** Labels come last, so that no line crosses them. */
function drawReferences(
  { references }: Scene,
  sizer: TextSizer,
  fontFamily: string,
): SVGGElement[] {
  const color = lightColor('reference');
  const lines = createSvg('g', { fill: 'none', stroke: color, ...REFERENCE_STROKE });
  const heads = createSvg('g', { fill: color });
  const labels = createSvg('g', textAttributes(fontFamily, LABEL_BOX));
  for (const reference of references.values()) {
    lines.append(createSvg('path', { d: curvePath(reference.curve) }));
    const d = headsPath(reference);
    if (d) heads.append(createSvg('path', { d }));
    const { label } = reference;
    if (!label) continue;
    const group = createBox(label.text, label.box, {
      rx: LABEL_CORNER_RADIUS,
      fill: lightColor('surface'),
    });
    group.append(...drawText(label.sized, LABEL_BOX, sizer, lightColor('text')));
    labels.append(group);
  }
  return [lines, heads, labels];
}

function drawNodes(
  document: DocumentSnapshot,
  { layout, places }: Scene,
  sizer: TextSizer,
  fontFamily: string,
): SVGGElement {
  const nodes = createSvg('g', textAttributes(fontFamily, TITLE_BOX));
  for (const [id, box] of layout.boxes) {
    const { branch } = places.get(id) as Place;
    const isRoot = id === document.rootId;
    const title = document.get(id)?.title ?? '';
    const group = createBox(title, box, {
      rx: NODE_STYLE.cornerRadius,
      fill: lightColor(isRoot ? 'root' : 'surface'),
      stroke: lightBranchColor(branch),
      'stroke-width': 1.5,
    });
    const fill = lightColor(isRoot ? 'root-text' : 'text');
    group.append(...drawText(sizer.measure(title), TITLE_BOX, sizer, fill));
    nodes.append(group);
  }
  return nodes;
}

/** A frame with the full text as its tooltip, because the drawn text may be shortened. */
function createBox(
  text: string,
  { x, y, width, height }: Rect,
  frame: Readonly<Record<string, string | number>>,
): SVGGElement {
  const group = createSvg('g', { transform: `translate(${x} ${y})` });
  const tooltip = createSvg('title');
  tooltip.textContent = xmlText(text);
  group.append(tooltip, createSvg('rect', { width, height, ...frame }));
  return group;
}

function textAttributes(fontFamily: string, { fontSize }: TextBoxStyle) {
  return {
    'font-family': fontFamily,
    'font-size': fontSize,
    'text-anchor': 'middle',
    'text-rendering': 'geometricPrecision',
  };
}

/**
 * Each line is an element of its own, because Firefox ignores the length of a `tspan`. The file may
 * be shown with another font, which must not make the text leave its box.
 */
function drawText(
  sized: SizedText,
  style: TextBoxStyle,
  sizer: TextSizer,
  fill: string,
): SVGTextElement[] {
  return placeLines(sized, style).map(({ line, x, y }) => {
    const textLength = sizer.widthOf(line);
    const fit = textLength > 0 ? { textLength, lengthAdjust: 'spacingAndGlyphs' } : {};
    const text = createSvg('text', { x, y, fill, ...fit });
    text.textContent = xmlText(line);
    return text;
  });
}

/** Replaces the characters that XML does not allow, not even escaped. */
function xmlText(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Surrogate}/gu, '\ufffd');
}
