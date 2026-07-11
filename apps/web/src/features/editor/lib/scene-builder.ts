import {
  type GraphDoc,
  type GraphNode,
  type PluginRegistry,
  type Point,
  type Scene,
  emptyScene,
  mergeScenes,
} from '@graphforge/core';

export interface BuildSceneOptions {
  selectedId?: string | null;
}

function rectOf(n: GraphNode) {
  const w = n.size?.width ?? 168;
  const h = n.size?.height ?? 68;
  return { x: n.position.x, y: n.position.y, w, h, cx: n.position.x + w / 2, cy: n.position.y + h / 2 };
}

/** Point where the segment (node center → toward) crosses the node's rectangle border. */
function boundaryPoint(n: GraphNode, toward: Point): Point {
  const r = rectOf(n);
  const dx = toward.x - r.cx;
  const dy = toward.y - r.cy;
  if (dx === 0 && dy === 0) return { x: r.cx, y: r.cy };
  const tx = dx !== 0 ? r.w / 2 / Math.abs(dx) : Infinity;
  const ty = dy !== 0 ? r.h / 2 / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return { x: r.cx + dx * t, y: r.cy + dy * t };
}

/** Project the whole document into a renderer-agnostic Scene (edges under nodes). */
export function buildScene(
  doc: GraphDoc,
  registry: PluginRegistry,
  opts: BuildSceneOptions = {},
): Scene {
  const nodes = doc.getNodes();
  const edges = doc.getEdges();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const plugin = registry.get(doc.pluginId);
  const fallbackEdgeDef = plugin?.edgeTypes[0];

  const edgeScenes = edges.map((e) => {
    const s = byId.get(e.source.nodeId);
    const t = byId.get(e.target.nodeId);
    const def = e.type ? (registry.resolveEdgeType(doc.pluginId, e.type) ?? fallbackEdgeDef) : fallbackEdgeDef;
    if (!s || !t || !def) return emptyScene();
    const sc = rectOf(s);
    const tc = rectOf(t);
    return def.toScene(
      e,
      {
        sourcePoint: boundaryPoint(s, { x: tc.cx, y: tc.cy }),
        targetPoint: boundaryPoint(t, { x: sc.cx, y: sc.cy }),
        waypoints: e.waypoints,
      },
      { selected: opts.selectedId === e.id },
    );
  });

  const nodeScenes = nodes.map((n) => {
    const resolved = registry.resolveNodeType(n.type);
    if (!resolved) return emptyScene();
    return resolved.def.toScene(n, { selected: opts.selectedId === n.id });
  });

  return mergeScenes(...edgeScenes, ...nodeScenes);
}
