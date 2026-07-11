import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
  useCallback,
  useRef,
} from 'react';
import { type Point, type Scene, type Viewport, transform } from '@graphforge/core';
import { SceneLayer } from './scene-render';
import { DotGrid } from './dot-grid';

export interface GraphPointerEvent {
  world: Point;
  screen: Point;
  event: ReactPointerEvent<SVGSVGElement>;
}

export interface GraphSvgProps {
  scene: Scene;
  viewport: Viewport;
  width: number;
  height: number;
  showGrid?: boolean;
  className?: string;
  background?: string;
  onGraphPointerDown?: (e: GraphPointerEvent) => void;
  onGraphPointerMove?: (e: GraphPointerEvent) => void;
  onGraphPointerUp?: (e: GraphPointerEvent) => void;
  onGraphWheel?: (event: ReactWheelEvent<SVGSVGElement>, world: Point) => void;
  /** Overlay content rendered in WORLD space (selection outlines, remote cursors). */
  children?: ReactNode;
}

/**
 * The SVG drawing surface: dot-grid + a world-space transform group containing the
 * scene and any overlays. Interaction is delegated up via world-space pointer events;
 * the editor (apps/web) owns selection/drag/pan logic and hit-testing via `SvgRenderer`.
 */
export function GraphSvg({
  scene,
  viewport,
  width,
  height,
  showGrid = true,
  className,
  background = 'transparent',
  onGraphPointerDown,
  onGraphPointerMove,
  onGraphPointerUp,
  onGraphWheel,
  children,
}: GraphSvgProps): ReactNode {
  const ref = useRef<SVGSVGElement | null>(null);

  const project = useCallback(
    (clientX: number, clientY: number): { world: Point; screen: Point } => {
      const rect = ref.current?.getBoundingClientRect();
      const screen = { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
      return { screen, world: transform.toWorld(screen, viewport) };
    },
    [viewport],
  );

  const makeHandler = useCallback(
    (cb?: (e: GraphPointerEvent) => void) => (event: ReactPointerEvent<SVGSVGElement>) => {
      if (!cb) return;
      const { world, screen } = project(event.clientX, event.clientY);
      cb({ world, screen, event });
    },
    [project],
  );

  const handleWheel = useCallback(
    (event: ReactWheelEvent<SVGSVGElement>) => {
      if (!onGraphWheel) return;
      const { world } = project(event.clientX, event.clientY);
      onGraphWheel(event, world);
    },
    [onGraphWheel, project],
  );

  const tx = -viewport.x * viewport.zoom;
  const ty = -viewport.y * viewport.zoom;

  return (
    <svg
      ref={ref}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      style={{ background, display: 'block', touchAction: 'none' }}
      onPointerDown={makeHandler(onGraphPointerDown)}
      onPointerMove={makeHandler(onGraphPointerMove)}
      onPointerUp={makeHandler(onGraphPointerUp)}
      onWheel={handleWheel}
    >
      <defs>
        <marker
          id="gf-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
        </marker>
      </defs>
      {showGrid && <DotGrid viewport={viewport} width={width} height={height} />}
      <g transform={`translate(${tx} ${ty}) scale(${viewport.zoom})`}>
        <SceneLayer scene={scene} />
        {children}
      </g>
    </svg>
  );
}
