import { z } from 'zod';
import { PointSchema } from './geometry';
import { EdgeStyleSchema } from './style';

export const EndpointSchema = z.object({
  nodeId: z.string().min(1),
  /** Optional port anchor on the node (reserved seam). */
  portId: z.string().optional(),
});
export type Endpoint = z.infer<typeof EndpointSchema>;

export const GraphEdgeSchema = z.object({
  id: z.string().min(1),
  source: EndpointSchema,
  target: EndpointSchema,
  /** Plugin-defined edge type, e.g. "flowchart.flow". */
  type: z.string().optional(),
  label: z.string().optional(),
  directed: z.boolean().default(true),
  /** Explicit routing waypoints (reserved seam for orthogonal routing). */
  waypoints: z.array(PointSchema).optional(),
  style: EdgeStyleSchema.optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;
