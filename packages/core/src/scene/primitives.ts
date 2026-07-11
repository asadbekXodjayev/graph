/**
 * Renderer-AGNOSTIC scene primitives. Plugins produce these from nodes/edges via `toScene`.
 * A concrete Renderer (SVG now, Canvas/WebGL later) consumes them. Plugins never touch the DOM.
 *
 * Colors are strings: either a design-token reference (e.g. "var(--c-node-fill)") or a raw color.
 */

export type SceneColor = string;
export type TextAnchor = 'start' | 'middle' | 'end';
export type TextBaseline = 'top' | 'middle' | 'bottom' | 'alphabetic';
export type MarkerKind = 'arrow' | 'none';

interface SceneBase {
  /** Optional stable id for hit-testing / keying. */
  id?: string;
  opacity?: number;
  /** Domain link: which node/edge this primitive belongs to (for hit-testing). */
  owner?: { kind: 'node' | 'edge'; id: string };
  /** Non-interactive decoration (grid, halos) is not hit-tested. */
  interactive?: boolean;
}

export interface RectPrimitive extends SceneBase {
  kind: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  fill?: SceneColor;
  stroke?: SceneColor;
  strokeWidth?: number;
  dashed?: boolean;
}

export interface EllipsePrimitive extends SceneBase {
  kind: 'ellipse';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  fill?: SceneColor;
  stroke?: SceneColor;
  strokeWidth?: number;
}

export interface PolygonPrimitive extends SceneBase {
  kind: 'polygon';
  points: Array<{ x: number; y: number }>;
  fill?: SceneColor;
  stroke?: SceneColor;
  strokeWidth?: number;
}

export interface PathPrimitive extends SceneBase {
  kind: 'path';
  /** SVG-style path data. Renderers may parse it; it is a portable geometry description. */
  d: string;
  fill?: SceneColor;
  stroke?: SceneColor;
  strokeWidth?: number;
  dashed?: boolean;
  markerEnd?: MarkerKind;
  markerStart?: MarkerKind;
}

export interface TextPrimitive extends SceneBase {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  fill?: SceneColor;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number | string;
  anchor?: TextAnchor;
  baseline?: TextBaseline;
  /** Optional max width for wrapping/truncation hints. */
  maxWidth?: number;
}

export interface GroupPrimitive extends SceneBase {
  kind: 'group';
  transform?: { x: number; y: number };
  children: ScenePrimitive[];
}

export type ScenePrimitive =
  | RectPrimitive
  | EllipsePrimitive
  | PolygonPrimitive
  | PathPrimitive
  | TextPrimitive
  | GroupPrimitive;

export interface Scene {
  primitives: ScenePrimitive[];
}

export function emptyScene(): Scene {
  return { primitives: [] };
}

/** Merge several scenes into one (order preserved = paint order). */
export function mergeScenes(...scenes: Scene[]): Scene {
  return { primitives: scenes.flatMap((s) => s.primitives) };
}
