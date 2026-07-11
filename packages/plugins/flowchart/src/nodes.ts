import {
  type GraphNode,
  type NodeTypeDef,
  type RenderCtx,
  type Scene,
  type ScenePrimitive,
} from '@graphforge/core';
import { COLORS, DECISION_SIZE, DEFAULT_NODE_SIZE, FONT } from './theme';

interface ShapeStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
}

function baseStyle(node: GraphNode, ctx: RenderCtx, fill: string): ShapeStyle {
  return {
    fill: node.style?.fill ?? fill,
    stroke: ctx.selected ? COLORS.accent : (node.style?.stroke ?? COLORS.stroke),
    strokeWidth: ctx.selected ? 2.5 : (node.style?.strokeWidth ?? 1.5),
  };
}

function dims(node: GraphNode, fallbackW: number, fallbackH: number) {
  const w = node.size?.width ?? fallbackW;
  const h = node.size?.height ?? fallbackH;
  return { x: node.position.x, y: node.position.y, w, h, cx: node.position.x + w / 2, cy: node.position.y + h / 2 };
}

function labelPrimitive(node: GraphNode, cx: number, cy: number): ScenePrimitive {
  return {
    kind: 'text',
    x: cx,
    y: cy,
    text: node.label ?? '',
    anchor: 'middle',
    baseline: 'middle',
    fill: node.style?.textColor ?? COLORS.ink,
    fontSize: 14,
    fontFamily: FONT,
    fontWeight: 500,
    interactive: false,
  };
}

function group(node: GraphNode, cx: number, cy: number, shapes: ScenePrimitive[]): Scene {
  return {
    primitives: [
      {
        kind: 'group',
        owner: { kind: 'node', id: node.id },
        children: [...shapes, labelPrimitive(node, cx, cy)],
      },
    ],
  };
}

/** Rectangle-family (process). */
function rectShape(node: GraphNode, st: ShapeStyle, rx: number): ScenePrimitive {
  const { x, y, w, h } = dims(node, DEFAULT_NODE_SIZE.width, DEFAULT_NODE_SIZE.height);
  return { kind: 'rect', x, y, width: w, height: h, rx, fill: st.fill, stroke: st.stroke, strokeWidth: st.strokeWidth };
}

/** Stadium / terminal (start, end). */
function terminalToScene(node: GraphNode, ctx: RenderCtx): Scene {
  const { h, cx, cy } = dims(node, DEFAULT_NODE_SIZE.width, DEFAULT_NODE_SIZE.height);
  const st = baseStyle(node, ctx, COLORS.terminalFill);
  return group(node, cx, cy, [rectShape(node, st, h / 2)]);
}

function processToScene(node: GraphNode, ctx: RenderCtx): Scene {
  const { cx, cy } = dims(node, DEFAULT_NODE_SIZE.width, DEFAULT_NODE_SIZE.height);
  const st = baseStyle(node, ctx, COLORS.fill);
  return group(node, cx, cy, [rectShape(node, st, 10)]);
}

function decisionToScene(node: GraphNode, ctx: RenderCtx): Scene {
  const { x, y, w, h, cx, cy } = dims(node, DECISION_SIZE.width, DECISION_SIZE.height);
  const st = baseStyle(node, ctx, COLORS.decisionFill);
  const diamond: ScenePrimitive = {
    kind: 'polygon',
    points: [
      { x: x + w / 2, y },
      { x: x + w, y: y + h / 2 },
      { x: x + w / 2, y: y + h },
      { x, y: y + h / 2 },
    ],
    fill: st.fill,
    stroke: st.stroke,
    strokeWidth: st.strokeWidth,
  };
  return group(node, cx, cy, [diamond]);
}

function ioToScene(node: GraphNode, ctx: RenderCtx): Scene {
  const { x, y, w, h, cx, cy } = dims(node, DEFAULT_NODE_SIZE.width, DEFAULT_NODE_SIZE.height);
  const st = baseStyle(node, ctx, COLORS.fill);
  const skew = w * 0.18;
  const para: ScenePrimitive = {
    kind: 'polygon',
    points: [
      { x: x + skew, y },
      { x: x + w, y },
      { x: x + w - skew, y: y + h },
      { x, y: y + h },
    ],
    fill: st.fill,
    stroke: st.stroke,
    strokeWidth: st.strokeWidth,
  };
  return group(node, cx, cy, [para]);
}

export const nodeTypes: NodeTypeDef[] = [
  {
    type: 'flowchart.start',
    label: 'flowchart.node.start',
    icon: 'nodeStart',
    defaultSize: { width: 140, height: 56 },
    toScene: terminalToScene,
  },
  {
    type: 'flowchart.process',
    label: 'flowchart.node.process',
    icon: 'nodeProcess',
    defaultSize: DEFAULT_NODE_SIZE,
    toScene: processToScene,
  },
  {
    type: 'flowchart.decision',
    label: 'flowchart.node.decision',
    icon: 'nodeDecision',
    defaultSize: DECISION_SIZE,
    toScene: decisionToScene,
  },
  {
    type: 'flowchart.io',
    label: 'flowchart.node.io',
    icon: 'nodeData',
    defaultSize: DEFAULT_NODE_SIZE,
    toScene: ioToScene,
  },
  {
    type: 'flowchart.end',
    label: 'flowchart.node.end',
    icon: 'nodeStart',
    defaultSize: { width: 140, height: 56 },
    toScene: terminalToScene,
  },
];
