import { describe, it, expect } from 'vitest';
import { createEmptyDocument, PluginRegistry, type GraphNode } from '@graphforge/core';
import { flowchartPlugin } from '../index';

function node(id: string, type: string): GraphNode {
  return { id, type, label: id, position: { x: 0, y: 0 }, size: { width: 160, height: 64 } };
}

describe('flowchart plugin', () => {
  it('registers cleanly and exposes 5 node types + 1 edge type', () => {
    const reg = new PluginRegistry();
    reg.register(flowchartPlugin);
    expect(reg.get('flowchart')?.nodeTypes).toHaveLength(5);
    expect(reg.resolveNodeType('flowchart.decision')?.plugin.id).toBe('flowchart');
  });

  it('produces a scene with a node owner for every node type', () => {
    for (const def of flowchartPlugin.nodeTypes) {
      const scene = def.toScene(node('n', def.type), { selected: false });
      const group = scene.primitives[0];
      expect(group?.owner).toEqual({ kind: 'node', id: 'n' });
    }
  });

  it('renders a directed edge with an arrow marker', () => {
    const scene = flowchartPlugin.edgeTypes[0]!.toScene(
      { id: 'e', source: { nodeId: 'a' }, target: { nodeId: 'b' }, directed: true },
      { sourcePoint: { x: 0, y: 0 }, targetPoint: { x: 100, y: 0 } },
      { selected: false },
    );
    const path = scene.primitives[0];
    expect(path?.kind).toBe('path');
    expect(path?.owner).toEqual({ kind: 'edge', id: 'e' });
  });

  it('validates: warns when there is no start node', () => {
    const doc = createEmptyDocument({ id: 'd', pluginId: 'flowchart' });
    doc.nodes.p = node('p', 'flowchart.process');
    const issues = flowchartPlugin.validateDocument!(doc);
    expect(issues.some((i) => i.message === 'flowchart.validate.noStart')).toBe(true);
  });
});
