import { type Point } from '../schema/geometry';
import { type Scene } from '../scene/primitives';

/** Pan/zoom state. `x`/`y` are the world coordinate at the screen origin; `zoom` is scale. */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export const IDENTITY_VIEWPORT: Viewport = { x: 0, y: 0, zoom: 1 };

export interface HitResult {
  kind: 'node' | 'edge' | 'none';
  id?: string;
}

/** Coordinate transforms between screen and world space. */
export interface CoordinateTransform {
  toWorld(screen: Point, viewport: Viewport): Point;
  toScreen(world: Point, viewport: Viewport): Point;
}

/**
 * The Renderer port: the pure, framework-agnostic geometry contract.
 * The actual drawing surface (React/SVG now) is a separate concern implemented
 * in @graphforge/renderer-svg, which also satisfies this contract for hit-testing.
 */
export interface Renderer extends CoordinateTransform {
  /** Hit-test a world-space point against a scene; topmost interactive owner wins. */
  hitTest(scene: Scene, worldPoint: Point): HitResult;
}

/** Default screen<->world transform (shared by concrete renderers). */
export const transform: CoordinateTransform = {
  toWorld(screen, vp) {
    return { x: screen.x / vp.zoom + vp.x, y: screen.y / vp.zoom + vp.y };
  },
  toScreen(world, vp) {
    return { x: (world.x - vp.x) * vp.zoom, y: (world.y - vp.y) * vp.zoom };
  },
};
