import { type ZodType } from 'zod';
import { type GraphNode, type Port } from '../schema/node';
import { type GraphEdge } from '../schema/edge';
import { type GraphDocument } from '../schema/document';
import { type Point, type Size } from '../schema/geometry';
import { type Scene } from '../scene/primitives';
import { type LayoutOptions } from '../ports/layout';

export type GraphCategory = 'network' | 'software' | 'cs-theory' | 'hardware' | 'business';

export type LayoutStrategyId = 'dagre' | 'elk-layered' | 'elk-orthogonal' | 'd3-force' | 'tree';

/** Context passed to `toScene`. Kept minimal + serializable-friendly. */
export interface RenderCtx {
  locale?: string;
  selected?: boolean;
  hovered?: boolean;
}

/** Geometry resolved by the engine and handed to an edge's `toScene`. */
export interface EdgeGeometry {
  sourcePoint: Point;
  targetPoint: Point;
  waypoints?: Point[];
}

/** Declarative inspector fields — auto-rendered by the app (react-hook-form + Zod). */
export interface InspectorField {
  key: string;
  label: string; // i18n key
  kind: 'text' | 'number' | 'color' | 'select' | 'checkbox' | 'textarea';
  options?: Array<{ label: string; value: string }>;
}
export interface InspectorSchema {
  fields: InspectorField[];
}

export interface NodeTypeDef<D = Record<string, unknown>> {
  /** Fully-qualified, e.g. "flowchart.process". */
  type: string;
  label: string; // i18n key
  icon?: string; // icon-registry name
  defaultSize: Size;
  defaultData?: D;
  /** Validates `node.data`. */
  dataSchema?: ZodType<D>;
  /** Produce renderer-agnostic primitives for this node. */
  toScene(node: GraphNode, ctx: RenderCtx): Scene;
  /** Connection anchors (reserved seam). */
  ports?(node: GraphNode): Port[];
  /** Whether this node type can contain other nodes (containment). */
  allowChildren?: boolean;
  inspector?: InspectorSchema;
}

export interface EdgeTypeDef<D = Record<string, unknown>> {
  type: string;
  label: string; // i18n key
  defaultData?: D;
  dataSchema?: ZodType<D>;
  /** Graph-type connection rule (e.g. FSM: only state->state). */
  canConnect?(source: GraphNode, target: GraphNode): boolean;
  toScene(edge: GraphEdge, geometry: EdgeGeometry, ctx: RenderCtx): Scene;
  inspector?: InspectorSchema;
}

export interface ValidationIssue {
  level: 'error' | 'warning';
  message: string; // i18n key or human text
  nodeId?: string;
  edgeId?: string;
}

export interface PaletteGroup {
  label: string; // i18n key
  nodeTypes: string[];
}

/**
 * The one interface a graph type implements. Implementing this — and registering it —
 * is the ONLY way to add a graph type. Core never imports a plugin.
 */
export interface GraphTypePlugin {
  /** Unique, stable id, e.g. "flowchart". */
  id: string;
  meta: {
    label: string; // i18n key
    category: GraphCategory;
    icon?: string;
    description?: string; // i18n key
  };
  nodeTypes: NodeTypeDef[];
  edgeTypes: EdgeTypeDef[];
  defaultLayout: LayoutStrategyId;
  defaultLayoutOptions?: LayoutOptions;
  /** Graph-type-wide invariants (e.g. FSM has exactly one start state). */
  validateDocument?(doc: GraphDocument): ValidationIssue[];
  palette?: PaletteGroup[];
  /** locale -> flat key/value bundle, merged under i18n namespace `plugin:<id>`. */
  i18n?: Record<string, Record<string, string>>;
}
