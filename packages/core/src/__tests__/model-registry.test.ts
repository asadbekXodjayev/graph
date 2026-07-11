import { describe, it, expect } from 'vitest';
import {
  createEmptyDocument,
  childrenOf,
  ancestorsOf,
  wouldCreateContainmentCycle,
} from '../model/graph';
import { PluginRegistry } from '../plugin/registry';
import type { GraphTypePlugin } from '../plugin/types';
import type { GraphDocument } from '../schema';
import { emptyScene } from '../scene/primitives';

function docWithContainment(): GraphDocument {
  const doc = createEmptyDocument({ id: 'd', pluginId: 'network' });
  doc.nodes = {
    vpc: { id: 'vpc', type: 'network.vpc', label: 'VPC', position: { x: 0, y: 0 }, parentId: null },
    subnet: {
      id: 'subnet',
      type: 'network.subnet',
      label: 'Subnet',
      position: { x: 0, y: 0 },
      parentId: 'vpc',
    },
    host: {
      id: 'host',
      type: 'network.host',
      label: 'Host',
      position: { x: 0, y: 0 },
      parentId: 'subnet',
    },
  };
  return doc;
}

describe('graph model — containment', () => {
  it('finds children and ancestors', () => {
    const doc = docWithContainment();
    expect(childrenOf(doc, 'vpc').map((n) => n.id)).toEqual(['subnet']);
    expect(ancestorsOf(doc, 'host').map((n) => n.id)).toEqual(['subnet', 'vpc']);
  });

  it('detects containment cycles', () => {
    const doc = docWithContainment();
    expect(wouldCreateContainmentCycle(doc, 'vpc', 'host')).toBe(true); // vpc under its descendant
    expect(wouldCreateContainmentCycle(doc, 'host', 'host')).toBe(true); // self
    expect(wouldCreateContainmentCycle(doc, 'host', null)).toBe(false);
    expect(wouldCreateContainmentCycle(doc, 'subnet', 'vpc')).toBe(false); // already valid
  });
});

function makePlugin(id: string, nodeType: string): GraphTypePlugin {
  return {
    id,
    meta: { label: `${id}.label`, category: 'software' },
    nodeTypes: [
      {
        type: nodeType,
        label: `${nodeType}.label`,
        defaultSize: { width: 100, height: 40 },
        toScene: () => emptyScene(),
      },
    ],
    edgeTypes: [],
    defaultLayout: 'dagre',
  };
}

describe('PluginRegistry — the firewall', () => {
  it('registers and resolves plugins + node types', () => {
    const reg = new PluginRegistry();
    reg.register(makePlugin('flowchart', 'flowchart.process'));
    expect(reg.has('flowchart')).toBe(true);
    expect(reg.get('flowchart')?.id).toBe('flowchart');
    expect(reg.resolveNodeType('flowchart.process')?.plugin.id).toBe('flowchart');
    expect(reg.byCategory('software')).toHaveLength(1);
  });

  it('rejects duplicate plugin ids', () => {
    const reg = new PluginRegistry();
    reg.register(makePlugin('flowchart', 'flowchart.process'));
    expect(() => reg.register(makePlugin('flowchart', 'flowchart.other'))).toThrow(/already/);
  });

  it('rejects colliding node types across plugins', () => {
    const reg = new PluginRegistry();
    reg.register(makePlugin('a', 'shared.type'));
    expect(() => reg.register(makePlugin('b', 'shared.type'))).toThrow(/collides/);
  });
});
