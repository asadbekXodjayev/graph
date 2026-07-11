import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { GraphDoc } from '../yjs/binding';
import { ORIGIN_REMOTE } from '../yjs/constants';
import type { GraphEdge, GraphNode } from '../schema';

function node(id: string, x = 0, y = 0): GraphNode {
  return { id, type: 'flowchart.process', label: id, position: { x, y } };
}
function edge(id: string, source: string, target: string): GraphEdge {
  return { id, source: { nodeId: source }, target: { nodeId: target }, directed: true };
}

/** Two-way relay between two docs, mimicking a network provider. */
function connect(a: GraphDoc, b: GraphDoc): void {
  Y.applyUpdate(b.ydoc, Y.encodeStateAsUpdate(a.ydoc), ORIGIN_REMOTE);
  Y.applyUpdate(a.ydoc, Y.encodeStateAsUpdate(b.ydoc), ORIGIN_REMOTE);
  a.ydoc.on('update', (u: Uint8Array, origin: unknown) => {
    if (origin !== ORIGIN_REMOTE) Y.applyUpdate(b.ydoc, u, ORIGIN_REMOTE);
  });
  b.ydoc.on('update', (u: Uint8Array, origin: unknown) => {
    if (origin !== ORIGIN_REMOTE) Y.applyUpdate(a.ydoc, u, ORIGIN_REMOTE);
  });
}

describe('GraphDoc', () => {
  it('creates a document with metadata', () => {
    const gd = GraphDoc.create({ id: 'doc1', pluginId: 'flowchart', title: 'My Chart' });
    expect(gd.id).toBe('doc1');
    expect(gd.pluginId).toBe('flowchart');
    expect(gd.title).toBe('My Chart');
    expect(gd.nodeCount).toBe(0);
  });

  it('adds, reads, updates and removes nodes/edges', () => {
    const gd = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    gd.addNode(node('a', 10, 20));
    gd.addNode(node('b', 100, 20));
    gd.addEdge(edge('e1', 'a', 'b'));
    expect(gd.nodeCount).toBe(2);
    expect(gd.edgeCount).toBe(1);
    expect(gd.getNode('a')?.position).toEqual({ x: 10, y: 20 });

    gd.setNodeLabel('a', 'renamed');
    expect(gd.getNode('a')?.label).toBe('renamed');

    // removing a node cascades to its incident edges
    gd.removeNode('a');
    expect(gd.getNode('a')).toBeUndefined();
    expect(gd.edgeCount).toBe(0);
  });

  it('round-trips through a snapshot', () => {
    const gd = GraphDoc.create({ id: 'd', pluginId: 'flowchart', title: 'T' });
    gd.addNode(node('a', 5, 5));
    gd.addNode(node('b', 50, 5));
    gd.addEdge(edge('e', 'a', 'b'));
    const bytes = gd.snapshot();

    const restored = GraphDoc.fromSnapshot(bytes);
    expect(restored.toDocument()).toEqual(gd.toDocument());
  });

  it('converges across two peers (CRDT)', () => {
    const a = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    const b = new GraphDoc();
    connect(a, b);

    a.addNode(node('a', 0, 0));
    b.addNode(node('b', 100, 0));
    a.addEdge(edge('e', 'a', 'b'));

    expect(b.getNode('a')).toBeDefined();
    expect(a.getNode('b')).toBeDefined();
    expect(a.toDocument()).toEqual(b.toDocument());
  });

  it('undoes only user-origin edits', () => {
    const gd = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    const um = gd.createUndoManager();
    gd.addNode(node('a'));
    expect(gd.nodeCount).toBe(1);
    um.undo();
    expect(gd.nodeCount).toBe(0);
    um.redo();
    expect(gd.nodeCount).toBe(1);
  });
});
