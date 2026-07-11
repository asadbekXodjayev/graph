import { z } from 'zod';
import { GraphNodeSchema } from './node';
import { GraphEdgeSchema } from './edge';

export const CURRENT_SCHEMA_VERSION = 1;

export const GraphMetaSchema = z.object({
  title: z.string().default('Untitled'),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type GraphMeta = z.infer<typeof GraphMetaSchema>;

/**
 * The polymorphic graph document — one shape that fits every graph type.
 * Plain (non-CRDT) representation; the Yjs `GraphDoc` binding maps to/from this.
 */
export const GraphDocumentSchema = z.object({
  id: z.string().min(1),
  /** The graph-type plugin this document belongs to. */
  pluginId: z.string().min(1),
  schemaVersion: z.number().int().default(CURRENT_SCHEMA_VERSION),
  meta: GraphMetaSchema,
  nodes: z.record(z.string(), GraphNodeSchema),
  edges: z.record(z.string(), GraphEdgeSchema),
});
export type GraphDocument = z.infer<typeof GraphDocumentSchema>;
