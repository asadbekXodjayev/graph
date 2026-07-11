import { z } from 'zod';
import { PointSchema, SizeSchema } from './geometry';
import { NodeStyleSchema } from './style';

/** Connection anchor on a node. Reserved seam — used by circuit/gate plugins later. */
export const PortSchema = z.object({
  id: z.string().min(1),
  side: z.enum(['top', 'right', 'bottom', 'left']).optional(),
  /** Position along the side, 0..1. */
  offset: z.number().min(0).max(1).optional(),
  label: z.string().optional(),
});
export type Port = z.infer<typeof PortSchema>;

export const GraphNodeSchema = z.object({
  id: z.string().min(1),
  /** Plugin-defined node type, e.g. "flowchart.process". */
  type: z.string().min(1),
  label: z.string().default(''),
  position: PointSchema,
  size: SizeSchema.optional(),
  /** Containment: id of the node that contains this one (subnets / groups). */
  parentId: z.string().nullable().optional(),
  /** User pinned this node — auto-layout must not move it. */
  pinned: z.boolean().optional(),
  ports: z.array(PortSchema).optional(),
  style: NodeStyleSchema.optional(),
  /** z-order for overlap; higher renders on top. */
  z: z.number().optional(),
  /** Typed-per-plugin payload; validated by the plugin's node dataSchema. */
  data: z.record(z.string(), z.unknown()).optional(),
});
export type GraphNode = z.infer<typeof GraphNodeSchema>;
