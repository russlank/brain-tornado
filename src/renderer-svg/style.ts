/** Values that measuring and drawing must agree on. */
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
  toggleRadius: 9,
  /** Distance of the toggle's center from the right edge of the node. */
  toggleOffset: 13,
} as const;

export const DEFAULT_FONT_FAMILY = 'system-ui, sans-serif';

/** Each color for a light and a dark page. The names are those of the CSS variables. */
const COLORS = {
  text: ['#1d2430', '#e8ecf3'],
  surface: ['#ffffff', '#232a36'],
  root: ['#26324a', '#dfe6f5'],
  'root-text': ['#ffffff', '#1a2130'],
  focus: ['#1f5fd6', '#8ab4ff'],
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

/**
 * The style is part of the SVG, so a diagram needs no style sheet from its host. `light-dark()`
 * follows the `color-scheme` of the host page.
 */
export const DIAGRAM_CSS = `
.bt-diagram {
${colorVariables}
  /* Not only a height of 100 %, which WebKit does not resolve in some nested layouts. */
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: none;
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
.bt-edge { fill: none; stroke: var(--bt-color); stroke-width: 2; }
.bt-node[aria-selected="true"] .bt-box { stroke: var(--bt-focus); stroke-width: 2.5; }
.bt-node.bt-active .bt-box { stroke-width: 4; }
.bt-notes { fill: var(--bt-color); stroke: var(--bt-surface); stroke-width: 1.5; }
.bt-node.bt-dragged { opacity: 0.4; }
.bt-diagram.bt-dragging, .bt-diagram.bt-dragging .bt-node { cursor: grabbing; }
.bt-diagram.bt-drop-invalid, .bt-diagram.bt-drop-invalid .bt-node { cursor: not-allowed; }
.bt-drop { pointer-events: none; }
.bt-drop-parent { fill: none; stroke: var(--bt-focus); stroke-width: 2; stroke-dasharray: 5 4; }
.bt-drop-marker { fill: var(--bt-focus); }
.bt-drop-edge { fill: none; stroke: var(--bt-focus); stroke-width: 2; stroke-dasharray: 5 4; }
.bt-drop-forbidden { fill: none; stroke: var(--bt-error); stroke-width: 2.5; stroke-dasharray: 5 4; }
.bt-toggle { cursor: pointer; }
.bt-toggle circle { fill: var(--bt-surface); stroke: var(--bt-color); stroke-width: 1.5; }
.bt-toggle text { fill: var(--bt-text); font-size: 10px; text-anchor: middle; }
.bt-toggle:hover circle { stroke-width: 2.5; }
`;
