import { type GraphNode, type Point, type Viewport } from '@graphforge/core';

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 4;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Pan the viewport by a screen-space delta. */
export function panBy(vp: Viewport, dxScreen: number, dyScreen: number): Viewport {
  return { ...vp, x: vp.x - dxScreen / vp.zoom, y: vp.y - dyScreen / vp.zoom };
}

/** Zoom keeping a world point anchored under the cursor. */
export function zoomAt(vp: Viewport, world: Point, factor: number): Viewport {
  const zoom = clamp(vp.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  if (zoom === vp.zoom) return vp;
  const x = world.x - ((world.x - vp.x) * vp.zoom) / zoom;
  const y = world.y - ((world.y - vp.y) * vp.zoom) / zoom;
  return { x, y, zoom };
}

/** Fit all nodes into the viewport. */
export function fitView(
  nodes: GraphNode[],
  width: number,
  height: number,
  padding = 80,
): Viewport {
  if (nodes.length === 0 || width === 0 || height === 0) return { x: 0, y: 0, zoom: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    const w = n.size?.width ?? 168;
    const h = n.size?.height ?? 68;
    minX = Math.min(minX, n.position.x);
    minY = Math.min(minY, n.position.y);
    maxX = Math.max(maxX, n.position.x + w);
    maxY = Math.max(maxY, n.position.y + h);
  }
  const bw = maxX - minX || 1;
  const bh = maxY - minY || 1;
  const zoom = clamp(
    Math.min((width - padding * 2) / bw, (height - padding * 2) / bh),
    MIN_ZOOM,
    MAX_ZOOM,
  );
  // center the bbox
  const x = minX - (width / zoom - bw) / 2;
  const y = minY - (height / zoom - bh) / 2;
  return { x, y, zoom };
}

/** World coordinate at the center of the current viewport. */
export function viewportCenter(vp: Viewport, width: number, height: number): Point {
  return { x: vp.x + width / 2 / vp.zoom, y: vp.y + height / 2 / vp.zoom };
}
