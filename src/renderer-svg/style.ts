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

/** Number of colors for the main branches; see `--bt-branch-*` below. */
export const BRANCH_COLORS = 6;

/**
 * The style is part of the SVG, so a diagram needs no style sheet from its host. `light-dark()`
 * follows the `color-scheme` of the host page.
 */
export const DIAGRAM_CSS = `
.bt-diagram {
  --bt-text: light-dark(#1d2430, #e8ecf3);
  --bt-surface: light-dark(#ffffff, #232a36);
  --bt-root: light-dark(#26324a, #dfe6f5);
  --bt-root-text: light-dark(#ffffff, #1a2130);
  --bt-focus: light-dark(#1f5fd6, #8ab4ff);
  --bt-branch-0: light-dark(#0b7a75, #4fc9c1);
  --bt-branch-1: light-dark(#b4491f, #f29a73);
  --bt-branch-2: light-dark(#6a4bbf, #b7a0f5);
  --bt-branch-3: light-dark(#2f7d32, #7fcf83);
  --bt-branch-4: light-dark(#b0306a, #f08fb9);
  --bt-branch-5: light-dark(#8a6500, #e0b94e);
  display: block;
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
.bt-node[aria-selected="true"] .bt-box { stroke: var(--bt-focus); stroke-width: 3.5; }
.bt-toggle { cursor: pointer; }
.bt-toggle circle { fill: var(--bt-surface); stroke: var(--bt-color); stroke-width: 1.5; }
.bt-toggle text { fill: var(--bt-text); font-size: 10px; text-anchor: middle; }
.bt-toggle:hover circle { stroke-width: 2.5; }
`;
