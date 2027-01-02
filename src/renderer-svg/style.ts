/** Values of a text in its box that measuring and drawing must agree on. */
export interface TextBoxStyle {
  readonly fontSize: number;
  readonly lineHeight: number;
  /** Of the text, without the space around it. */
  readonly maxWidth: number;
  readonly maxLines: number;
  readonly paddingX: number;
  readonly paddingY: number;
  /** Of the whole box. */
  readonly minWidth: number;
}

export const TEXT_STYLE = {
  fontSize: 14,
  lineHeight: 20,
  maxWidth: 260,
  maxLines: 6,
} as const;

export const NODE_STYLE = {
  paddingX: 14,
  paddingY: 8,
  minWidth: 48,
  cornerRadius: 10,
  notesRadius: 8,
  toggleRadius: 9,
  /** Distance of the toggle's center from the right edge of the node. */
  toggleOffset: 13,
} as const;

export const TITLE_BOX: TextBoxStyle = { ...TEXT_STYLE, ...NODE_STYLE };

/** The label of a reference. */
export const LABEL_BOX: TextBoxStyle = {
  fontSize: 12,
  lineHeight: 16,
  maxWidth: 150,
  maxLines: 3,
  paddingX: 5,
  paddingY: 1,
  minWidth: 0,
};
export const LABEL_CORNER_RADIUS = 5;

/** A tag from the notes, on one line. */
export const TAG_BOX: TextBoxStyle = {
  fontSize: 12,
  lineHeight: 18,
  maxWidth: 200,
  maxLines: 1,
  paddingX: 7,
  paddingY: 0,
  minWidth: 0,
};
/** Between two tags, and between the title and the tags. */
export const TAG_GAP = 4;
/** The label of a tag has the color of the branch, but so little that its text stays readable. */
export const TAG_OPACITY = 0.09;

/** Ideas that are only on the way to those that the filter has chosen are paler. */
export const ON_THE_WAY = { frame: 0.45, text: 0.7 } as const;

/** Dashes without length, whose round ends are dots. */
export const REFERENCE_STROKE = {
  'stroke-width': 2.5,
  'stroke-linecap': 'round',
  'stroke-dasharray': '0 6',
} as const;

export const DEFAULT_FONT_FAMILY = 'system-ui, sans-serif';

/** Each color for a light and a dark page. The names are those of the CSS variables. */
const COLORS = {
  text: ['#1d2430', '#e8ecf3'],
  surface: ['#ffffff', '#232a36'],
  root: ['#26324a', '#dfe6f5'],
  'root-text': ['#ffffff', '#1a2130'],
  focus: ['#1f5fd6', '#8ab4ff'],
  reference: ['#5f6b80', '#9aa7bd'],
  error: ['#c2261d', '#ff8a80'],
} as const;

const BRANCH_PALETTE = [
  ['#0b7a75', '#4fc9c1'],
  ['#b4491f', '#f29a73'],
  ['#6a4bbf', '#b7a0f5'],
  ['#2f7d32', '#7fcf83'],
  ['#b0306a', '#f08fb9'],
  ['#8a6500', '#e0b94e'],
] as const;

/** Number of colors for the main branches. */
export const BRANCH_COLORS = BRANCH_PALETTE.length;

/** The color that a name has on a light page. */
export const lightColor = (name: keyof typeof COLORS): string => COLORS[name][0];

/** The color of a main branch on a light page; the root has its own. */
export const lightBranchColor = (branch: number | undefined): string =>
  branch === undefined ? lightColor('root') : (BRANCH_PALETTE[branch]?.[0] ?? lightColor('root'));

const colorVariables = [
  ...Object.entries(COLORS),
  ...BRANCH_PALETTE.map((pair, index) => [`branch-${index}`, pair] as const),
]
  .map(([name, [light, dark]]) => `  --bt-${name}: light-dark(${light}, ${dark});`)
  .join('\n');

const declarations = (style: Readonly<Record<string, string | number>>) =>
  Object.entries(style)
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');

/**
 * The style is part of the SVG, so a diagram needs no style sheet from its host. `light-dark()`
 * follows the `color-scheme` of the host page.
 */
export const DIAGRAM_CSS = `
/* Everything that the editor draws shares the colors. */
.bt-diagram, .bt-map, .bt-notes-preview, .bt-hint {
${colorVariables}
}
.bt-diagram {
  /* Not only a height of 100 %, which WebKit does not resolve in some nested layouts. */
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: none;
  /* These have no standard names; the first two are for Safari. */
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  /* Keeps text widths the same at every zoom level, so that they match the measured ones. */
  text-rendering: geometricPrecision;
}
.bt-diagram:focus { outline: none; }
.bt-diagram:focus-visible { outline: 2px solid var(--bt-focus); outline-offset: -2px; }
.bt-diagram.bt-panning { cursor: grabbing; }
.bt-node { cursor: default; }
.bt-node { --bt-color: var(--bt-root); }
${Array.from(
  { length: BRANCH_COLORS },
  (_, i) => `.bt-branch-${i} { --bt-color: var(--bt-branch-${i}); }`,
).join('\n')}
.bt-box { fill: var(--bt-surface); stroke: var(--bt-color); stroke-width: 1.5; }
.bt-text { fill: var(--bt-text); text-anchor: middle; }
.bt-root .bt-box { fill: var(--bt-root); }
.bt-root .bt-text { fill: var(--bt-root-text); }
/* In a title, a tag has the color of the branch; the root has that color itself. */
.bt-node:not(.bt-root) .bt-tag { fill: var(--bt-color); fill-opacity: 1; }
.bt-tag-label rect { fill: var(--bt-color); fill-opacity: ${TAG_OPACITY}; }
.bt-tag-label text { fill: var(--bt-color); font-size: ${TAG_BOX.fontSize}px; text-anchor: middle; }
.bt-root .bt-tag-label rect, .bt-root .bt-tag-label text { fill: var(--bt-root-text); }
.bt-can-choose-tags .bt-tag-label[data-tag] { cursor: pointer; }
.bt-can-choose-tags .bt-tag-label[data-tag]:hover rect { stroke: var(--bt-color); }
.bt-on-the-way:not(.bt-root) .bt-box { stroke-opacity: ${ON_THE_WAY.frame}; }
.bt-on-the-way:not(.bt-root) .bt-text { fill-opacity: ${ON_THE_WAY.text}; }
.bt-edge { fill: none; stroke: var(--bt-color); stroke-width: 2; }
.bt-reference { --bt-color: var(--bt-reference); cursor: pointer; }
.bt-reference:hover, .bt-reference.bt-related { --bt-color: var(--bt-text); }
.bt-reference.bt-selected { --bt-color: var(--bt-focus); }
.bt-reference path { fill: none; stroke: var(--bt-color); }
.bt-reference .bt-reference-line { ${declarations(REFERENCE_STROKE)} }
.bt-reference.bt-selected .bt-reference-line { stroke-width: 4; }
.bt-reference .bt-reference-heads { fill: var(--bt-color); stroke-linejoin: round; }
.bt-reference .bt-reference-target { stroke: transparent; stroke-width: 14; }
.bt-reference rect { fill: var(--bt-surface); }
.bt-reference.bt-selected rect { stroke: var(--bt-color); stroke-width: 1.5; }
.bt-reference text { fill: var(--bt-text); font-size: ${LABEL_BOX.fontSize}px; text-anchor: middle; }
.bt-diagram.bt-referring, .bt-diagram.bt-referring .bt-node { cursor: crosshair; }
.bt-hint {
  position: absolute;
  z-index: 1;
  bottom: 12px;
  left: 12px;
  box-sizing: border-box;
  max-width: calc(100% - 24px);
  padding: 0.5rem 0.8rem;
  font-size: 0.85rem;
  color: var(--bt-text);
  pointer-events: none;
  background: var(--bt-surface);
  border: 1px solid var(--bt-focus);
  border-radius: 8px;
  box-shadow: 0 2px 10px rgb(0 0 0 / 15%);
}
/* Not hidden, because screen readers announce only changes of an element that is already there. */
.bt-hint:empty { clip-path: inset(50%); }
.bt-node[aria-selected="true"] .bt-box { stroke: var(--bt-focus); stroke-width: 2.5; }
.bt-node.bt-active .bt-box { stroke-width: 4; }
.bt-notes { cursor: pointer; }
.bt-notes circle { fill: var(--bt-color); stroke: var(--bt-surface); stroke-width: 1.5; }
.bt-notes path { fill: none; stroke: var(--bt-surface); stroke-width: 1.5; stroke-linecap: round; }
.bt-notes:hover circle { stroke: var(--bt-focus); }
.bt-notes-preview {
  position: absolute;
  z-index: 1;
  box-sizing: border-box;
  width: max-content;
  max-width: min(20rem, 90%);
  max-height: 14rem;
  overflow: auto;
  padding: 0.6rem 0.75rem;
  font-size: 0.85rem;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--bt-text);
  background: var(--bt-surface);
  border: 1px solid color-mix(in srgb, var(--bt-text) 25%, transparent);
  border-radius: 8px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 22%);
}
.bt-map {
  position: absolute;
  right: 12px;
  bottom: 12px;
  width: 200px;
  height: 130px;
  overflow: hidden;
  cursor: pointer;
  touch-action: none;
  background: var(--bt-surface);
  border: 1px solid color-mix(in srgb, var(--bt-text) 25%, transparent);
  border-radius: 8px;
  box-shadow: 0 2px 10px rgb(0 0 0 / 15%);
}
.bt-map[hidden] { display: none; }
.bt-map svg { position: absolute; width: 100%; height: 100%; }
.bt-map path { fill: var(--bt-color, var(--bt-root)); }
.bt-map path { stroke: var(--bt-color, var(--bt-root)); vector-effect: non-scaling-stroke; }
.bt-map-frame {
  position: absolute;
  top: 0;
  left: 0;
  box-sizing: border-box;
  background: color-mix(in srgb, var(--bt-focus) 14%, transparent);
  border: 1.5px solid var(--bt-focus);
  border-radius: 3px;
  will-change: transform;
}
.bt-node.bt-dragged { opacity: 0.4; }
.bt-diagram.bt-dragging, .bt-diagram.bt-dragging .bt-node { cursor: grabbing; }
.bt-diagram.bt-drop-invalid, .bt-diagram.bt-drop-invalid .bt-node { cursor: not-allowed; }
.bt-drop { pointer-events: none; }
.bt-drop-parent { fill: none; stroke: var(--bt-focus); stroke-width: 2; stroke-dasharray: 5 4; }
.bt-drop-marker { fill: var(--bt-focus); }
.bt-drop-edge, .bt-drop-reference { fill: none; stroke: var(--bt-focus); stroke-width: 2; stroke-dasharray: 5 4; }
.bt-drop-forbidden { fill: none; stroke: var(--bt-error); stroke-width: 2.5; stroke-dasharray: 5 4; }
.bt-toggle { cursor: pointer; }
.bt-toggle circle { fill: var(--bt-surface); stroke: var(--bt-color); stroke-width: 1.5; }
.bt-diagram .bt-node .bt-target { fill: transparent; stroke: none; }
.bt-toggle text { fill: var(--bt-text); font-size: 10px; text-anchor: middle; }
.bt-toggle:hover circle { stroke-width: 2.5; }
/* A finger needs more room than a mouse. */
@media (pointer: coarse) {
  .bt-toggle .bt-target { r: ${NODE_STYLE.toggleRadius + 8}px; }
  .bt-notes .bt-target { r: ${NODE_STYLE.notesRadius + 5}px; }
  .bt-reference .bt-reference-target { stroke-width: 26; }
  .bt-can-choose-tags .bt-tag-label[data-tag] rect,
  .bt-can-choose-tags .bt-tag-label[data-tag]:hover rect { stroke: transparent; stroke-width: 8; }
}
`;
