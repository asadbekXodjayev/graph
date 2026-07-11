import { type GraphDocument, CURRENT_SCHEMA_VERSION } from '../schema/document';
import { type GraphNode } from '../schema/node';
import { type GraphEdge } from '../schema/edge';

export interface CreateDocumentInput {
  id: string;
  pluginId: string;
  title?: string;
  now?: string;
}

/** Build an empty, valid document for a given plugin. */
export function createEmptyDocument(input: CreateDocumentInput): GraphDocument {
  const now = input.now ?? '';
  return {
    id: input.id,
    pluginId: input.pluginId,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    meta: {
      title: input.title ?? 'Untitled',
      createdAt: now || undefined,
      updatedAt: now || undefined,
    },
    nodes: {},
    edges: {},
  };
}

export function getNode(doc: GraphDocument, id: string): GraphNode | undefined {
  return doc.nodes[id];
}

export function getEdge(doc: GraphDocument, id: string): GraphEdge | undefined {
  return doc.edges[id];
}

export function listNodes(doc: GraphDocument): GraphNode[] {
  return Object.values(doc.nodes);
}

export function listEdges(doc: GraphDocument): GraphEdge[] {
  return Object.values(doc.edges);
}

/** Direct children of a container node (containment / subnets). */
export function childrenOf(doc: GraphDocument, parentId: string | null): GraphNode[] {
  return listNodes(doc).filter((n) => (n.parentId ?? null) === parentId);
}

/** Walk up the containment chain from a node (excluding the node itself). */
export function ancestorsOf(doc: GraphDocument, nodeId: string): GraphNode[] {
  const out: GraphNode[] = [];
  const seen = new Set<string>([nodeId]);
  let current = doc.nodes[nodeId]?.parentId ?? null;
  while (current && !seen.has(current)) {
    seen.add(current);
    const parent = doc.nodes[current];
    if (!parent) break;
    out.push(parent);
    current = parent.parentId ?? null;
  }
  return out;
}

/** Edges incident to a node (either endpoint). */
export function edgesOfNode(doc: GraphDocument, nodeId: string): GraphEdge[] {
  return listEdges(doc).filter(
    (e) => e.source.nodeId === nodeId || e.target.nodeId === nodeId,
  );
}

/**
 * Would setting `nodeId`'s parent to `newParentId` create a containment cycle?
 * (Also true if a node is made its own ancestor.)
 */
export function wouldCreateContainmentCycle(
  doc: GraphDocument,
  nodeId: string,
  newParentId: string | null,
): boolean {
  if (newParentId === null) return false;
  if (newParentId === nodeId) return true;
  let current: string | null = newParentId;
  const seen = new Set<string>();
  while (current) {
    if (current === nodeId) return true;
    if (seen.has(current)) return false; // pre-existing cycle elsewhere; not ours to judge
    seen.add(current);
    current = doc.nodes[current]?.parentId ?? null;
  }
  return false;
}

/** Adjacency for directed traversal (source -> targets), ignoring undirected direction. */
export function outgoing(doc: GraphDocument, nodeId: string): GraphEdge[] {
  return listEdges(doc).filter((e) => e.source.nodeId === nodeId);
}

export function incoming(doc: GraphDocument, nodeId: string): GraphEdge[] {
  return listEdges(doc).filter((e) => e.target.nodeId === nodeId);
}
