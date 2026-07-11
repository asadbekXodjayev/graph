import { type Point } from '../schema/geometry';

export type LayoutDirection = 'TB' | 'BT' | 'LR' | 'RL';

export interface LayoutOptions {
  direction?: LayoutDirection;
  /** Separation between adjacent nodes in the same rank. */
  nodeSep?: number;
  /** Separation between ranks. */
  rankSep?: number;
  /** Separation between distinct edges. */
  edgeSep?: number;
}

export interface LayoutNode {
  id: string;
  width: number;
  height: number;
  /** If pinned, the engine must keep `position` and not move the node. */
  pinned?: boolean;
  position?: Point;
  parentId?: string | null;
}

export interface LayoutEdge {
  id: string;
  source: string;
  target: string;
}

export interface LayoutGraph {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  options?: LayoutOptions;
}

/** Result: node id -> computed top-left position. */
export type PositionMap = Record<string, Point>;

/**
 * A layout engine is a PURE function from topology+sizes to positions.
 * No Yjs, no rendering, no side effects. Implementations live in @graphforge/layout.
 */
export interface LayoutEngine {
  readonly id: string;
  layout(graph: LayoutGraph): PositionMap | Promise<PositionMap>;
}
