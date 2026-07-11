import { describe, it, expect } from 'vitest';
import { createDagreEngine } from '../dagre-engine';
import type { LayoutGraph } from '@graphforge/core';

function graph(): LayoutGraph {
  return {
    nodes: [
      { id: 'a', width: 160, height: 64 },
      { id: 'b', width: 160, height: 64 },
      { id: 'c', width: 160, height: 64 },
    ],
    edges: [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
    ],
    options: { direction: 'TB' },
  };
}

describe('DagreLayoutEngine', () => {
  it('lays a chain out top-to-bottom without overlap', () => {
    const pos = createDagreEngine().layout(graph());
    expect(pos.a).toBeDefined();
    expect(pos.b!.y).toBeGreaterThan(pos.a!.y);
    expect(pos.c!.y).toBeGreaterThan(pos.b!.y);
  });

  it('respects LR direction', () => {
    const g = graph();
    g.options = { direction: 'LR' };
    const pos = createDagreEngine().layout(g);
    expect(pos.b!.x).toBeGreaterThan(pos.a!.x);
  });

  it('keeps pinned nodes fixed', () => {
    const g = graph();
    g.nodes[0] = { id: 'a', width: 160, height: 64, pinned: true, position: { x: 42, y: 42 } };
    const pos = createDagreEngine().layout(g);
    expect(pos.a).toEqual({ x: 42, y: 42 });
  });
});
