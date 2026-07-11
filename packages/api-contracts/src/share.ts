import { z } from 'zod';

export const ShareScope = {
  View: 'view',
  Edit: 'edit',
} as const;
export type ShareScope = (typeof ShareScope)[keyof typeof ShareScope];

export const ShareScopeSchema = z.nativeEnum(ShareScope);

export const CreateShareLinkDtoSchema = z.object({
  scope: ShareScopeSchema,
  /** Optional expiry; server clamps to a max. */
  expiresInSec: z.number().int().positive().max(60 * 60 * 24 * 30).optional(),
});
export type CreateShareLinkDto = z.infer<typeof CreateShareLinkDtoSchema>;

export const ShareLinkDtoSchema = z.object({
  token: z.string(),
  scope: ShareScopeSchema,
  projectId: z.string(),
  expiresAt: z.string().nullable(),
});
export type ShareLinkDto = z.infer<typeof ShareLinkDtoSchema>;

/**
 * JWT claims carried by an anonymous guest share-link token. Authorizes a scoped WS join
 * to exactly one project — never broader.
 */
export interface GuestTokenClaims {
  sub: string; // share-link id
  projectId: string;
  scope: ShareScope;
  typ: 'guest';
}
