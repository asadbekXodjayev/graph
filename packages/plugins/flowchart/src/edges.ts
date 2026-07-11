import {
  type EdgeGeometry,
  type EdgeTypeDef,
  type GraphEdge,
  type RenderCtx,
  type Scene,
  type ScenePrimitive,
} from '@graphforge/core';
import { COLORS, FONT } from './theme';

/** Build an orthogonal-ish path through any waypoints, else a straight segment. */
function pathData(geo: EdgeGeometry): string {
  const pts = [geo.sourcePoint, ...(geo.waypoints ?? []), geo.targetPoint];
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function midpoint(geo: EdgeGeometry): { x: number; y: number } {
  const pts = [geo.sourcePoint, ...(geo.waypoints ?? []), geo.targetPoint];
  const mid = pts[Math.floor(pts.length / 2)]!;
  return mid;
}

export const flowEdge: EdgeTypeDef = {
  type: 'flowchart.flow',
  label: 'flowchart.edge.flow',
  toScene(edge: GraphEdge, geo: EdgeGeometry, ctx: RenderCtx): Scene {
    const stroke = ctx.selected ? COLORS.accent : (edge.style?.stroke ?? COLORS.edge);
    const primitives: ScenePrimitive[] = [
      {
        kind: 'path',
        owner: { kind: 'edge', id: edge.id },
        d: pathData(geo),
        stroke,
        strokeWidth: ctx.selected ? 2.5 : (edge.style?.strokeWidth ?? 1.5),
        markerEnd: edge.directed === false ? 'none' : 'arrow',
        dashed: edge.style?.dashed,
      },
    ];
    if (edge.label) {
      const m = midpoint(geo);
      primitives.push({
        kind: 'text',
        x: m.x,
        y: m.y - 6,
        text: edge.label,
        anchor: 'middle',
        baseline: 'bottom',
        fill: COLORS.ink,
        fontSize: 12,
        fontFamily: FONT,
        interactive: false,
      });
    }
    return { primitives };
  },
};
