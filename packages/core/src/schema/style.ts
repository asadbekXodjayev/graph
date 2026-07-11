import { z } from 'zod';

/**
 * Per-element style OVERRIDES (limited by design — plugins own the base look).
 * Values are design-token names (e.g. "accent") or raw colors; renderers resolve them.
 */
export const NodeStyleSchema = z
  .object({
    fill: z.string(),
    stroke: z.string(),
    strokeWidth: z.number().nonnegative(),
    textColor: z.string(),
    radius: z.number().nonnegative(),
  })
  .partial();
export type NodeStyle = z.infer<typeof NodeStyleSchema>;

export const EdgeStyleSchema = z
  .object({
    stroke: z.string(),
    strokeWidth: z.number().nonnegative(),
    textColor: z.string(),
    dashed: z.boolean(),
  })
  .partial();
export type EdgeStyle = z.infer<typeof EdgeStyleSchema>;
