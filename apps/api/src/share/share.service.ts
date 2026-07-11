import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { type CreateShareLinkDto, type ShareLinkDto, type ShareScope } from '@graphforge/api-contracts';
import { PrismaService } from '../prisma/prisma.service';
import { AppException } from '../common/app-exception';
import { TokensService } from '../auth/tokens.service';
import { ProjectsService } from '../projects/projects.service';

const DEFAULT_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const MAX_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export interface ResolvedGuest {
  projectId: string;
  scope: ShareScope;
  shareLinkId: string;
}

@Injectable()
export class ShareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
    private readonly projects: ProjectsService,
  ) {}

  /** Owner mints a scoped share link. Returns the token (shown once) + metadata. */
  async create(userId: string, projectId: string, dto: CreateShareLinkDto): Promise<ShareLinkDto> {
    await this.projects.getOwnedOrThrow(userId, projectId);
    const ttl = Math.min(dto.expiresInSec ?? DEFAULT_TTL_SEC, MAX_TTL_SEC);
    const shareLinkId = randomUUID();
    const token = this.tokens.signGuest(shareLinkId, projectId, dto.scope, ttl);
    const expiresAt = new Date(Date.now() + ttl * 1000);
    await this.prisma.shareLink.create({
      data: { id: shareLinkId, projectId, tokenHash: sha256(token), scope: dto.scope, expiresAt },
    });
    return { token, scope: dto.scope, projectId, expiresAt: expiresAt.toISOString() };
  }

  /**
   * Resolve a guest token to a scoped grant. Verifies the JWT signature AND that the
   * share-link row still exists (not revoked) and has not expired. Used by the WS gate.
   */
  async resolveGuest(token: string): Promise<ResolvedGuest> {
    const claims = this.tokens.verifyGuest(token);
    const link = await this.prisma.shareLink.findUnique({ where: { id: claims.sub } });
    if (!link) throw AppException.unauthorized('This share link has been revoked.');
    if (link.tokenHash !== sha256(token)) throw AppException.unauthorized('Invalid share link.');
    if (link.expiresAt && link.expiresAt.getTime() < Date.now()) {
      throw AppException.unauthorized('This share link has expired.');
    }
    return { projectId: claims.projectId, scope: claims.scope, shareLinkId: claims.sub };
  }
}
