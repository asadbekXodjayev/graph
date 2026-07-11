import {
  type HitResult,
  type Point,
  type Renderer,
  type Scene,
  type Viewport,
  transform,
} from '@graphforge/core';
import { hitTestScene } from './hit-test';

/**
 * The concrete SVG `Renderer`. It owns the pure geometry contract (coordinate
 * transforms + hit-testing). Actual drawing is done by the React components
 * (`GraphSvg` / `SceneLayer`), which is a separate, swappable concern.
 */
export class SvgRenderer implements Renderer {
  toWorld(screen: Point, viewport: Viewport): Point {
    return transform.toWorld(screen, viewport);
  }
  toScreen(world: Point, viewport: Viewport): Point {
    return transform.toScreen(world, viewport);
  }
  hitTest(scene: Scene, worldPoint: Point): HitResult {
    return hitTestScene(scene, worldPoint);
  }
}

export const svgRenderer = new SvgRenderer();
