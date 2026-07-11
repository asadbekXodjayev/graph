import {
  type HitResult,
  type Point,
  type Rect,
  type Scene,
  type ScenePrimitive,
} from '@graphforge/core';

type Owner = NonNullable<ScenePrimitive['owner']>;

interface Leaf {
  owner: Owner;
  bounds: Rect;
  order: number;
}

function primitiveBounds(p: ScenePrimitive, dx: number, dy: number): Rect | null {
  switch (p.kind) {
    case 'rect':
      return { x: p.x + dx, y: p.y + dy, width: p.width, height: p.height };
    case 'ellipse':
      return { x: p.cx - p.rx + dx, y: p.cy - p.ry + dy, width: p.rx * 2, height: p.ry * 2 };
    case 'polygon': {
      if (p.points.length === 0) return null;
      const xs = p.points.map((pt) => pt.x);
      const ys = p.points.map((pt) => pt.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      return { x: minX + dx, y: minY + dy, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
    }
    case 'path': {
      const nums = p.d.match(/-?\d+(?:\.\d+)?/g);
      if (!nums || nums.length < 2) return null;
      const pad = (p.strokeWidth ?? 1) + 4;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const x = Number(nums[i]);
        const y = Number(nums[i + 1]);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      return { x: minX - pad + dx, y: minY - pad + dy, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 };
    }
    default:
      return null; // text/group handled separately
  }
}

function flatten(
  primitives: ScenePrimitive[],
  dx: number,
  dy: number,
  inherited: Owner | undefined,
  out: Leaf[],
  counter: { n: number },
): void {
  for (const p of primitives) {
    const owner = p.owner ?? inherited;
    if (p.kind === 'group') {
      flatten(p.children, dx + (p.transform?.x ?? 0), dy + (p.transform?.y ?? 0), owner, out, counter);
      continue;
    }
    if (p.interactive === false || !owner) continue;
    const bounds = primitiveBounds(p, dx, dy);
    if (bounds) out.push({ owner, bounds, order: counter.n++ });
  }
}

function contains(r: Rect, pt: Point): boolean {
  return pt.x >= r.x && pt.x <= r.x + r.width && pt.y >= r.y && pt.y <= r.y + r.height;
}

/** Hit-test a world-space point; the topmost (latest-painted) owning primitive wins. */
export function hitTestScene(scene: Scene, worldPoint: Point): HitResult {
  const leaves: Leaf[] = [];
  flatten(scene.primitives, 0, 0, undefined, leaves, { n: 0 });
  for (let i = leaves.length - 1; i >= 0; i--) {
    const leaf = leaves[i]!;
    if (contains(leaf.bounds, worldPoint)) {
      return { kind: leaf.owner.kind, id: leaf.owner.id };
    }
  }
  return { kind: 'none' };
}
