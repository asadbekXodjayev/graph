import { type ReactNode } from 'react';
import { type Viewport } from '@graphforge/core';

export interface DotGridProps {
  viewport: Viewport;
  width: number;
  height: number;
  /** World-space spacing between minor dots. */
  spacing?: number;
  /** Every Nth dot is a "major" dot. */
  majorEvery?: number;
  dotColor?: string;
  majorDotColor?: string;
}

/**
 * A crisp dot-grid that stays aligned to world coordinates while panning/zooming.
 * Rendered in screen space via an SVG pattern so dots stay hairline-sharp.
 */
export function DotGrid({
  viewport,
  width,
  height,
  spacing = 24,
  majorEvery = 5,
  dotColor = 'var(--c-grid-dot, rgba(120,130,150,0.25))',
  majorDotColor = 'var(--c-grid-dot-major, rgba(120,130,150,0.4))',
}: DotGridProps): ReactNode {
  const step = spacing * viewport.zoom;
  const majorStep = step * majorEvery;
  // Offset so the pattern tracks world origin as we pan.
  const offX = -viewport.x * viewport.zoom;
  const offY = -viewport.y * viewport.zoom;
  const minorR = Math.max(0.5, 1 * Math.min(viewport.zoom, 1.5));
  const majorR = minorR * 1.6;

  return (
    <g aria-hidden="true">
      <defs>
        <pattern
          id="gf-grid-minor"
          width={step}
          height={step}
          patternUnits="userSpaceOnUse"
          patternTransform={`translate(${offX % step} ${offY % step})`}
        >
          <circle cx={0} cy={0} r={minorR} fill={dotColor} />
        </pattern>
        <pattern
          id="gf-grid-major"
          width={majorStep}
          height={majorStep}
          patternUnits="userSpaceOnUse"
          patternTransform={`translate(${offX % majorStep} ${offY % majorStep})`}
        >
          <circle cx={0} cy={0} r={majorR} fill={majorDotColor} />
        </pattern>
      </defs>
      <rect x={0} y={0} width={width} height={height} fill="url(#gf-grid-minor)" />
      <rect x={0} y={0} width={width} height={height} fill="url(#gf-grid-major)" />
    </g>
  );
}
