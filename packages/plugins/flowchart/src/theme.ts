/**
 * Color references for flowchart primitives. Each is a CSS variable with a baked-in
 * fallback, so the plugin renders correctly even before the design-system CSS loads
 * (e.g. in the Phase-0 skeleton or in tests).
 */
export const COLORS = {
  fill: 'var(--c-node-fill, #EDF0F6)',
  stroke: 'var(--c-node-stroke, #A9B0C0)',
  ink: 'var(--c-node-ink, #171A21)',
  accent: 'var(--s-accent, #0A6C74)',
  terminalFill: 'var(--c-node-terminal-fill, #D6ECEE)',
  decisionFill: 'var(--c-node-decision-fill, #F5F1E3)',
  edge: 'var(--c-edge-line, #444B58)',
} as const;

export const FONT = 'var(--c-font-family-ui, system-ui, -apple-system, sans-serif)';

export const DEFAULT_NODE_SIZE = { width: 168, height: 68 } as const;
export const DECISION_SIZE = { width: 168, height: 96 } as const;
