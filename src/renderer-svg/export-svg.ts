import { splitAtTags, type IdeaNode } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';
import type { MeasureWidth } from '../layout/index.ts';
import type { CardSizer, TagLabel } from './card.ts';
import type { DiagramSource } from './diagram-source.ts';
import { curvePath, edgePath, headsPath } from './paths.ts';
import { createScene, type Place, type Scene } from './scene.ts';
import { createSizers } from './sizers.ts';
import {
  LABEL_BOX,
  LABEL_CORNER_RADIUS,
  lightBranchColor,
  lightColor,
  NODE_STYLE,
  ON_THE_WAY,
  REFERENCE_STROKE,
  TAG_BOX,
  TAG_OPACITY,
  TITLE_BOX,
  type TextBoxStyle,
} from './style.ts';
import { createSvg } from './svg.ts';
import { placeLines, type SizedText } from './text-sizer.ts';

export interface SvgExport {
  /** Content of the file. */
  readonly text: string;
  /** Number of ideas that are not in the file because their branch is collapsed or the filter hides them. */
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
  const references = drawReferences(scene, sizers.labels.widthOf, fontFamily);
  const nodes = drawNodes(source, scene, sizers.cards, fontFamily);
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
  widthOf: MeasureWidth,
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
    group.append(...drawText(label.sized, LABEL_BOX, widthOf, { fill: lightColor('text') }));
    labels.append(group);
  }
  return [lines, heads, labels];
}

function drawNodes(
  source: DiagramSource,
  { layout, places }: Scene,
  cards: CardSizer,
  fontFamily: string,
): SVGGElement {
  const { document } = source;
  const nodes = createSvg('g', textAttributes(fontFamily, TITLE_BOX));
  for (const [id, box] of layout.boxes) {
    const { branch } = places.get(id) as Place;
    const isRoot = id === document.rootId;
    const node = document.get(id) as IdeaNode;
    const card = cards.cardOf(node);
    const isPale = !isRoot && source.isOnTheWay(id);
    const group = createBox(node.title, box, {
      rx: NODE_STYLE.cornerRadius,
      fill: lightColor(isRoot ? 'root' : 'surface'),
      stroke: lightBranchColor(branch),
      'stroke-width': 1.5,
      ...(isPale && { 'stroke-opacity': ON_THE_WAY.frame }),
    });
    const textStyle = {
      fill: lightColor(isRoot ? 'root-text' : 'text'),
      ...(isPale && { 'fill-opacity': ON_THE_WAY.text }),
    };
    const tagColor = isRoot ? lightColor('root-text') : lightBranchColor(branch);
    group.append(
      ...drawText(card.title, TITLE_BOX, cards.widthOfTitle, textStyle, tagColor),
      ...card.labels.map((label) => drawTag(label, cards.widthOfTag, tagColor)),
    );
    nodes.append(group);
  }
  return nodes;
}

function drawTag({ text, box }: TagLabel, widthOf: MeasureWidth, color: string): SVGGElement {
  const { x, y, width, height } = box;
  const group = createSvg('g', {
    transform: `translate(${x} ${y})`,
    'font-size': TAG_BOX.fontSize,
  });
  const frame = { rx: height / 2, fill: color, 'fill-opacity': TAG_OPACITY };
  group.append(createSvg('rect', { width, height, ...frame }));
  group.append(...drawText(text, TAG_BOX, widthOf, { fill: color }));
  return group;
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
  widthOf: MeasureWidth,
  attributes: Readonly<Record<string, string | number>>,
  tagColor?: string,
): SVGTextElement[] {
  return placeLines(sized, style).map(({ line, x, y }) => {
    const textLength = widthOf(line);
    const fit = textLength > 0 ? { textLength, lengthAdjust: 'spacingAndGlyphs' } : {};
    const text = createSvg('text', { x, y, ...attributes, ...fit });
    for (const part of splitAtTags(xmlText(line))) {
      const isColored = part.isTag && tagColor !== undefined;
      text.append(isColored ? drawSpan(part.text, tagColor) : part.text);
    }
    return text;
  });
}

function drawSpan(text: string, fill: string): SVGTSpanElement {
  const span = createSvg('tspan', { fill, 'fill-opacity': 1 });
  span.textContent = text;
  return span;
}

/** Replaces the characters that XML does not allow, not even escaped. */
function xmlText(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Surrogate}/gu, '\ufffd');
}
