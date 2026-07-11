import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { GraphDoc } from '../yjs/binding';
import { LayoutBinding } from '../layout-binding';
import { ORIGIN_REMOTE } from '../yjs/constants';
import type { LayoutEngine, LayoutGraph, PositionMap } from '../ports/layout';
import type { GraphNode } from '../schema';

function node(id: string, x = 0, y = 0): GraphNode {
  return { id, type: 'flowchart.process', label: id, position: { x, y } };
}

/** Deterministic fake engine: lays nodes out in a row, counts invocations. */
class FakeEngine implements LayoutEngine {
  readonly id = 'fake';
  calls = 0;
  layout(graph: LayoutGraph): PositionMap {
    this.calls++;
    const out: PositionMap = {};
    graph.nodes.forEach((n, i) => {
      out[n.id] = { x: i * 200, y: 0 };
    });
    return out;
  }
}

const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
};

describe('LayoutBinding — echo-loop safety', () => {
  it('runs layout on a structural change but does NOT loop', async () => {
    const gd = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    const engine = new FakeEngine();
    const binding = new LayoutBinding(gd, { engine, debounceMs: 0 });
    binding.enableAuto();

    gd.addNode(node('a'));
    gd.addNode(node('b'));
    await flush();

    // layout ran (applied positions) but applyPositions must not re-trigger layout
    expect(engine.calls).toBeGreaterThan(0);
    const callsAfterSettle = engine.calls;
    await flush();
    expect(engine.calls).toBe(callsAfterSettle); // no echo loop
    expect(gd.getNode('b')?.position.x).toBe(200);
  });

  it('does NOT re-layout on a manual drag', async () => {
    const gd = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    const engine = new FakeEngine();
    const binding = new LayoutBinding(gd, { engine, debounceMs: 0 });
    gd.addNode(node('a'));
    binding.enableAuto();
    await flush();
    const before = engine.calls;

    gd.setNodePosition('a', { x: 999, y: 999 }); // user drag
    await flush();

    expect(engine.calls).toBe(before); // drags never trigger auto-layout
    expect(gd.getNode('a')?.position).toEqual({ x: 999, y: 999 });
  });

  it('preserves pinned nodes when applying layout', async () => {
    const gd = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    const engine = new FakeEngine();
    const binding = new LayoutBinding(gd, { engine, debounceMs: 0 });
    gd.addNode(node('a', 7, 7));
    gd.setNodePinned('a', true);
    gd.addNode(node('b'));

    await binding.run();

    expect(gd.getNode('a')?.position).toEqual({ x: 7, y: 7 }); // pinned kept
    expect(gd.getNode('b')?.position.x).toBe(200); // unpinned moved
  });

  it('does NOT re-layout on REMOTE changes (only the acting peer lays out)', async () => {
    const a = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    const b = new GraphDoc();
    Y.applyUpdate(b.ydoc, Y.encodeStateAsUpdate(a.ydoc), ORIGIN_REMOTE);
    a.ydoc.on('update', (u: Uint8Array, origin: unknown) => {
      if (origin !== ORIGIN_REMOTE) Y.applyUpdate(b.ydoc, u, ORIGIN_REMOTE);
    });

    const engineB = new FakeEngine();
    const bindingB = new LayoutBinding(b, { engine: engineB, debounceMs: 0 });
    bindingB.enableAuto();

    a.addNode(node('a')); // structural change originates on A, replicated to B
    await flush();

    expect(engineB.calls).toBe(0); // B must not lay out on remote structural changes
    expect(b.getNode('a')).toBeDefined();
  });

  it('coalesces overlapping async runs', async () => {
    const gd = GraphDoc.create({ id: 'd', pluginId: 'flowchart' });
    let resolveCount = 0;
    const engine: LayoutEngine = {
      id: 'slow',
      async layout(graph) {
        await new Promise((r) => setTimeout(r, 5));
        resolveCount++;
        const out: PositionMap = {};
        graph.nodes.forEach((n, i) => (out[n.id] = { x: i, y: 0 }));
        return out;
      },
    };
    const binding = new LayoutBinding(gd, { engine });
    gd.addNode(node('a'));
    const p1 = binding.run();
    const p2 = binding.run(); // should be coalesced while first is running
    await Promise.all([p1, p2]);
    await flush();
    // Overlapping runs coalesce: at most the in-flight run + one queued follow-up.
    expect(resolveCount).toBeLessThanOrEqual(2);
    expect(resolveCount).toBeGreaterThanOrEqual(1);
  });
});
