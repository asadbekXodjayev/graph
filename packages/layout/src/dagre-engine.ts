import Dagre from '@dagrejs/dagre';
import { type LayoutEngine, type LayoutGraph, type PositionMap } from '@graphforge/core';

const DEFAULTS = {
  direction: 'TB' as const,
  nodeSep: 60,
  rankSep: 80,
  edgeSep: 20,
};

/**
 * Hierarchical (Sugiyama) layout via dagre. Pure: topology + sizes -> positions.
 * dagre positions are node CENTERS; we convert to top-left. Pinned nodes keep their
 * given position (and are also skipped by GraphDoc.applyPositions).
 */
export class DagreLayoutEngine implements LayoutEngine {
  readonly id = 'dagre';

  layout(graph: LayoutGraph): PositionMap {
    const opts = { ...DEFAULTS, ...graph.options };
    const g = new Dagre.graphlib.Graph({ compound: true });
    g.setGraph({
      rankdir: opts.direction,
      nodesep: opts.nodeSep,
      ranksep: opts.rankSep,
      edgesep: opts.edgeSep,
    });
    g.setDefaultEdgeLabel(() => ({}));

    const ids = new Set(graph.nodes.map((n) => n.id));
    for (const n of graph.nodes) {
      g.setNode(n.id, { width: n.width, height: n.height });
    }
    // Containment (compound graph) — used by network/cloud plugins later.
    for (const n of graph.nodes) {
      if (n.parentId && ids.has(n.parentId)) g.setParent(n.id, n.parentId);
    }
    for (const e of graph.edges) {
      if (ids.has(e.source) && ids.has(e.target)) g.setEdge(e.source, e.target);
    }

    Dagre.layout(g);

    const out: PositionMap = {};
    for (const n of graph.nodes) {
      if (n.pinned && n.position) {
        out[n.id] = n.position;
        continue;
      }
      const dn = g.node(n.id) as { x: number; y: number } | undefined;
      if (!dn) continue;
      out[n.id] = { x: dn.x - n.width / 2, y: dn.y - n.height / 2 };
    }
    return out;
  }
}

export function createDagreEngine(): DagreLayoutEngine {
  return new DagreLayoutEngine();
}
