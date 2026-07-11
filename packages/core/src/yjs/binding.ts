import * as Y from 'yjs';
import { type GraphNode, type Port } from '../schema/node';
import { type GraphEdge, type Endpoint } from '../schema/edge';
import { type GraphDocument, CURRENT_SCHEMA_VERSION } from '../schema/document';
import { type NodeStyle, type EdgeStyle } from '../schema/style';
import { type Point } from '../schema/geometry';
import { type PositionMap } from '../ports/layout';
import {
  ORIGIN_INIT,
  ORIGIN_LAYOUT,
  ORIGIN_USER,
  type TransactionOrigin,
  Y_EDGES,
  Y_META,
  Y_NODES,
} from './constants';

/** Semantic events emitted by LOCAL mutations (never by remote/layout structural echo). */
export type GraphDocEvent = 'structure' | 'position';
type Listener = () => void;

type YMapAny = Y.Map<unknown>;

export interface CreateGraphDocInput {
  id: string;
  pluginId: string;
  title?: string;
  now?: string;
  doc?: Y.Doc;
}

// ── (de)serialization between GraphNode/GraphEdge and flat Y.Map fields ──

function writeNode(ymap: YMapAny, node: GraphNode): void {
  ymap.set('type', node.type);
  ymap.set('label', node.label ?? '');
  ymap.set('x', node.position.x);
  ymap.set('y', node.position.y);
  ymap.set('w', node.size?.width ?? null);
  ymap.set('h', node.size?.height ?? null);
  ymap.set('parentId', node.parentId ?? null);
  ymap.set('pinned', node.pinned ?? false);
  ymap.set('z', node.z ?? null);
  ymap.set('ports', node.ports ?? null);
  ymap.set('style', node.style ?? null);
  ymap.set('data', node.data ?? null);
}

function readNode(id: string, ymap: YMapAny): GraphNode {
  const w = ymap.get('w') as number | null;
  const h = ymap.get('h') as number | null;
  const z = ymap.get('z') as number | null;
  const ports = ymap.get('ports') as Port[] | null;
  const style = ymap.get('style') as NodeStyle | null;
  const data = ymap.get('data') as Record<string, unknown> | null;
  const node: GraphNode = {
    id,
    type: ymap.get('type') as string,
    label: (ymap.get('label') as string | undefined) ?? '',
    position: { x: (ymap.get('x') as number) ?? 0, y: (ymap.get('y') as number) ?? 0 },
    parentId: (ymap.get('parentId') as string | null) ?? null,
    pinned: (ymap.get('pinned') as boolean | undefined) ?? false,
  };
  if (w != null && h != null) node.size = { width: w, height: h };
  if (z != null) node.z = z;
  if (ports) node.ports = ports;
  if (style) node.style = style;
  if (data) node.data = data;
  return node;
}

function writeEdge(ymap: YMapAny, edge: GraphEdge): void {
  ymap.set('source', edge.source);
  ymap.set('target', edge.target);
  ymap.set('type', edge.type ?? null);
  ymap.set('label', edge.label ?? null);
  ymap.set('directed', edge.directed ?? true);
  ymap.set('waypoints', edge.waypoints ?? null);
  ymap.set('style', edge.style ?? null);
  ymap.set('data', edge.data ?? null);
}

function readEdge(id: string, ymap: YMapAny): GraphEdge {
  const type = ymap.get('type') as string | null;
  const label = ymap.get('label') as string | null;
  const waypoints = ymap.get('waypoints') as Point[] | null;
  const style = ymap.get('style') as EdgeStyle | null;
  const data = ymap.get('data') as Record<string, unknown> | null;
  const edge: GraphEdge = {
    id,
    source: ymap.get('source') as Endpoint,
    target: ymap.get('target') as Endpoint,
    directed: (ymap.get('directed') as boolean | undefined) ?? true,
  };
  if (type) edge.type = type;
  if (label != null) edge.label = label;
  if (waypoints) edge.waypoints = waypoints;
  if (style) edge.style = style;
  if (data) edge.data = data;
  return edge;
}

/**
 * `GraphDoc` binds the polymorphic graph document to a Yjs `Y.Doc` for real-time
 * collaboration. It is the ONLY place in the codebase that knows about Yjs.
 *
 * - `nodes`/`edges` are `Y.Map<Y.Map>` so concurrent field edits merge.
 * - Positions live in-doc, so dragging is just a (user-origin) transaction.
 * - Local structural mutations emit a semantic `structure` event that auto-layout
 *   listens to; layout writes back with `ORIGIN_LAYOUT` and emit nothing structural,
 *   so there is no echo loop and no fighting concurrent drags.
 */
export class GraphDoc {
  readonly ydoc: Y.Doc;
  readonly #meta: Y.Map<unknown>;
  readonly #nodes: Y.Map<YMapAny>;
  readonly #edges: Y.Map<YMapAny>;
  readonly #listeners = new Map<GraphDocEvent, Set<Listener>>();

  constructor(doc: Y.Doc = new Y.Doc()) {
    this.ydoc = doc;
    this.#meta = doc.getMap(Y_META);
    this.#nodes = doc.getMap<YMapAny>(Y_NODES);
    this.#edges = doc.getMap<YMapAny>(Y_EDGES);
  }

  /** Create a fresh document with initialized metadata. */
  static create(input: CreateGraphDocInput): GraphDoc {
    const gd = new GraphDoc(input.doc ?? new Y.Doc());
    gd.transact(() => {
      gd.#meta.set('id', input.id);
      gd.#meta.set('pluginId', input.pluginId);
      gd.#meta.set('schemaVersion', CURRENT_SCHEMA_VERSION);
      gd.#meta.set('title', input.title ?? 'Untitled');
      gd.#meta.set('createdAt', input.now ?? '');
      gd.#meta.set('updatedAt', input.now ?? '');
    }, ORIGIN_INIT);
    return gd;
  }

  /** Load from an encoded Yjs state update (a persisted snapshot). */
  static fromSnapshot(bytes: Uint8Array, doc: Y.Doc = new Y.Doc()): GraphDoc {
    Y.applyUpdate(doc, bytes);
    return new GraphDoc(doc);
  }

  // ── metadata ──
  get id(): string {
    return (this.#meta.get('id') as string | undefined) ?? '';
  }
  get pluginId(): string {
    return (this.#meta.get('pluginId') as string | undefined) ?? '';
  }
  get title(): string {
    return (this.#meta.get('title') as string | undefined) ?? 'Untitled';
  }
  setTitle(title: string, origin: TransactionOrigin = ORIGIN_USER): void {
    this.transact(() => this.#meta.set('title', title), origin);
  }

  // ── reads ──
  getNode(id: string): GraphNode | undefined {
    const ym = this.#nodes.get(id);
    return ym ? readNode(id, ym) : undefined;
  }
  getNodes(): GraphNode[] {
    const out: GraphNode[] = [];
    this.#nodes.forEach((ym, id) => out.push(readNode(id, ym)));
    return out;
  }
  getEdge(id: string): GraphEdge | undefined {
    const ym = this.#edges.get(id);
    return ym ? readEdge(id, ym) : undefined;
  }
  getEdges(): GraphEdge[] {
    const out: GraphEdge[] = [];
    this.#edges.forEach((ym, id) => out.push(readEdge(id, ym)));
    return out;
  }
  get nodeCount(): number {
    return this.#nodes.size;
  }
  get edgeCount(): number {
    return this.#edges.size;
  }

  // ── structural mutations (emit `structure`) ──
  addNode(node: GraphNode, origin: TransactionOrigin = ORIGIN_USER): void {
    this.transact(() => {
      const ym = new Y.Map();
      writeNode(ym as YMapAny, node);
      this.#nodes.set(node.id, ym as YMapAny);
    }, origin);
    this.#emit('structure');
  }

  removeNode(id: string, origin: TransactionOrigin = ORIGIN_USER): void {
    this.transact(() => {
      this.#nodes.delete(id);
      // cascade: drop incident edges
      const toDelete: string[] = [];
      this.#edges.forEach((ym, edgeId) => {
        const src = ym.get('source') as Endpoint;
        const tgt = ym.get('target') as Endpoint;
        if (src?.nodeId === id || tgt?.nodeId === id) toDelete.push(edgeId);
      });
      for (const edgeId of toDelete) this.#edges.delete(edgeId);
    }, origin);
    this.#emit('structure');
  }

  setNodeParent(
    id: string,
    parentId: string | null,
    origin: TransactionOrigin = ORIGIN_USER,
  ): void {
    const ym = this.#nodes.get(id);
    if (!ym) return;
    this.transact(() => ym.set('parentId', parentId), origin);
    this.#emit('structure');
  }

  addEdge(edge: GraphEdge, origin: TransactionOrigin = ORIGIN_USER): void {
    this.transact(() => {
      const ym = new Y.Map();
      writeEdge(ym as YMapAny, edge);
      this.#edges.set(edge.id, ym as YMapAny);
    }, origin);
    this.#emit('structure');
  }

  removeEdge(id: string, origin: TransactionOrigin = ORIGIN_USER): void {
    this.transact(() => this.#edges.delete(id), origin);
    this.#emit('structure');
  }

  // ── non-structural mutations (emit `position` where relevant) ──
  setNodePosition(id: string, point: Point, origin: TransactionOrigin = ORIGIN_USER): void {
    const ym = this.#nodes.get(id);
    if (!ym) return;
    this.transact(() => {
      ym.set('x', point.x);
      ym.set('y', point.y);
    }, origin);
    this.#emit('position');
  }

  setNodePinned(id: string, pinned: boolean, origin: TransactionOrigin = ORIGIN_USER): void {
    const ym = this.#nodes.get(id);
    if (!ym) return;
    this.transact(() => ym.set('pinned', pinned), origin);
  }

  setNodeLabel(id: string, label: string, origin: TransactionOrigin = ORIGIN_USER): void {
    const ym = this.#nodes.get(id);
    if (!ym) return;
    this.transact(() => ym.set('label', label), origin);
  }

  updateNodeData(
    id: string,
    data: Record<string, unknown>,
    origin: TransactionOrigin = ORIGIN_USER,
  ): void {
    const ym = this.#nodes.get(id);
    if (!ym) return;
    this.transact(() => ym.set('data', data), origin);
  }

  setNodeStyle(id: string, style: NodeStyle | null, origin: TransactionOrigin = ORIGIN_USER): void {
    const ym = this.#nodes.get(id);
    if (!ym) return;
    this.transact(() => ym.set('style', style), origin);
  }

  setEdgeLabel(id: string, label: string, origin: TransactionOrigin = ORIGIN_USER): void {
    const ym = this.#edges.get(id);
    if (!ym) return;
    this.transact(() => ym.set('label', label), origin);
  }

  /**
   * Apply engine-computed positions. Wrapped in a single `ORIGIN_LAYOUT` transaction
   * and SKIPPING pinned nodes — the echo-loop fix. Emits `position` (not `structure`),
   * so auto-layout does not re-trigger itself.
   */
  applyPositions(positions: PositionMap, origin: TransactionOrigin = ORIGIN_LAYOUT): void {
    this.transact(() => {
      for (const [id, point] of Object.entries(positions)) {
        const ym = this.#nodes.get(id);
        if (!ym) continue;
        if (ym.get('pinned') === true) continue;
        ym.set('x', point.x);
        ym.set('y', point.y);
      }
    }, origin);
    this.#emit('position');
  }

  // ── transactions / updates ──
  transact(fn: () => void, origin: TransactionOrigin = ORIGIN_USER): void {
    this.ydoc.transact(fn, origin);
  }

  /** Encode full state for persistence. */
  snapshot(): Uint8Array {
    return Y.encodeStateAsUpdate(this.ydoc);
  }

  /** Apply an incoming update (from a provider / peer). */
  applyUpdate(update: Uint8Array, origin: TransactionOrigin): void {
    Y.applyUpdate(this.ydoc, update, origin);
  }

  // ── plain-document projection ──
  toDocument(): GraphDocument {
    const nodes: GraphDocument['nodes'] = {};
    const edges: GraphDocument['edges'] = {};
    this.#nodes.forEach((ym, id) => (nodes[id] = readNode(id, ym)));
    this.#edges.forEach((ym, id) => (edges[id] = readEdge(id, ym)));
    return {
      id: this.id,
      pluginId: this.pluginId,
      schemaVersion:
        (this.#meta.get('schemaVersion') as number | undefined) ?? CURRENT_SCHEMA_VERSION,
      meta: {
        title: this.title,
        createdAt: (this.#meta.get('createdAt') as string | undefined) || undefined,
        updatedAt: (this.#meta.get('updatedAt') as string | undefined) || undefined,
      },
      nodes,
      edges,
    };
  }

  // ── observation ──
  /** Fires on ANY change (local, remote, or layout). Use for rendering. Returns an unsubscribe. */
  observeChange(cb: () => void): () => void {
    const handler = () => cb();
    this.#nodes.observeDeep(handler);
    this.#edges.observeDeep(handler);
    this.#meta.observe(handler);
    return () => {
      this.#nodes.unobserveDeep(handler);
      this.#edges.unobserveDeep(handler);
      this.#meta.unobserve(handler);
    };
  }

  /** Subscribe to a semantic local-mutation event. Returns an unsubscribe. */
  on(event: GraphDocEvent, cb: Listener): () => void {
    let set = this.#listeners.get(event);
    if (!set) {
      set = new Set();
      this.#listeners.set(event, set);
    }
    set.add(cb);
    return () => set!.delete(cb);
  }

  /** A Y.UndoManager scoped to user-origin edits over nodes + edges. */
  createUndoManager(): Y.UndoManager {
    return new Y.UndoManager([this.#nodes, this.#edges], {
      trackedOrigins: new Set([ORIGIN_USER]),
    });
  }

  destroy(): void {
    this.#listeners.clear();
    this.ydoc.destroy();
  }

  #emit(event: GraphDocEvent): void {
    const set = this.#listeners.get(event);
    if (!set) return;
    for (const cb of set) cb();
  }
}
