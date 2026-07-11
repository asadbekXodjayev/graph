import { z } from 'zod';

/** Stable machine-readable error codes shared by both apps. */
export const ErrorCode = {
  Validation: 'VALIDATION',
  Unauthorized: 'UNAUTHORIZED',
  Forbidden: 'FORBIDDEN',
  NotFound: 'NOT_FOUND',
  Conflict: 'CONFLICT',
  RateLimited: 'RATE_LIMITED',
  Internal: 'INTERNAL',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * The ONE error shape every API response uses. `message` is always safe to show a user;
 * server-side detail/stack never leaks here (it goes to logs, keyed by `requestId`).
 */
export const ErrorEnvelopeSchema = z.object({
  code: z.nativeEnum(ErrorCode),
  message: z.string(),
  requestId: z.string(),
  details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
