import { type Key, type ReactNode } from 'react';
import {
  type Scene,
  type ScenePrimitive,
  type TextAnchor,
  type TextBaseline,
} from '@graphforge/core';

const DASH = '6 4';

function anchorToSvg(a: TextAnchor | undefined): 'start' | 'middle' | 'end' {
  return a ?? 'start';
}

type SvgBaseline = 'text-before-edge' | 'central' | 'text-after-edge' | 'alphabetic';

function baselineToSvg(b: TextBaseline | undefined): SvgBaseline {
  switch (b) {
    case 'top':
      return 'text-before-edge';
    case 'middle':
      return 'central';
    case 'bottom':
      return 'text-after-edge';
    default:
      return 'alphabetic';
  }
}

/** Map a single scene primitive to an SVG React node. */
export function renderPrimitive(p: ScenePrimitive, key: Key): ReactNode {
  switch (p.kind) {
    case 'rect':
      return (
        <rect
          key={key}
          x={p.x}
          y={p.y}
          width={p.width}
          height={p.height}
          rx={p.rx}
          ry={p.rx}
          fill={p.fill ?? 'none'}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeDasharray={p.dashed ? DASH : undefined}
          opacity={p.opacity}
        />
      );
    case 'ellipse':
      return (
        <ellipse
          key={key}
          cx={p.cx}
          cy={p.cy}
          rx={p.rx}
          ry={p.ry}
          fill={p.fill ?? 'none'}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          opacity={p.opacity}
        />
      );
    case 'polygon':
      return (
        <polygon
          key={key}
          points={p.points.map((pt) => `${pt.x},${pt.y}`).join(' ')}
          fill={p.fill ?? 'none'}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          opacity={p.opacity}
        />
      );
    case 'path':
      return (
        <path
          key={key}
          d={p.d}
          fill={p.fill ?? 'none'}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeDasharray={p.dashed ? DASH : undefined}
          markerEnd={p.markerEnd === 'arrow' ? 'url(#gf-arrow)' : undefined}
          markerStart={p.markerStart === 'arrow' ? 'url(#gf-arrow)' : undefined}
          opacity={p.opacity}
        />
      );
    case 'text':
      return (
        <text
          key={key}
          x={p.x}
          y={p.y}
          fill={p.fill}
          fontSize={p.fontSize}
          fontFamily={p.fontFamily}
          fontWeight={p.fontWeight}
          textAnchor={anchorToSvg(p.anchor)}
          dominantBaseline={baselineToSvg(p.baseline)}
          opacity={p.opacity}
          style={{ userSelect: 'none' }}
        >
          {p.text}
        </text>
      );
    case 'group':
      return (
        <g
          key={key}
          transform={p.transform ? `translate(${p.transform.x} ${p.transform.y})` : undefined}
          opacity={p.opacity}
        >
          {p.children.map((c, i) => renderPrimitive(c, i))}
        </g>
      );
    default:
      return null;
  }
}

/** Render a whole scene's primitives (paint order = array order). */
export function SceneLayer({ scene }: { scene: Scene }): ReactNode {
  return <>{scene.primitives.map((p, i) => renderPrimitive(p, i))}</>;
}
