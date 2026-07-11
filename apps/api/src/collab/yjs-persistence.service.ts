import { Injectable, Logger } from '@nestjs/common';
import * as Y from 'yjs';
import { PrismaService } from '../prisma/prisma.service';

/** Durable Yjs state: append-only update log + periodic compacted snapshots. */
@Injectable()
export class YjsPersistenceService {
  private readonly logger = new Logger('YjsPersistence');

  constructor(private readonly prisma: PrismaService) {}

  /** Hydrate a doc from the latest snapshot + newer updates. */
  async load(projectId: string, doc: Y.Doc): Promise<void> {
    const snapshot = await this.prisma.yjsSnapshot.findFirst({
      where: { projectId },
      orderBy: { version: 'desc' },
    });
    if (snapshot) Y.applyUpdate(doc, snapshot.state);
    const updates = await this.prisma.yjsUpdate.findMany({
      where: { projectId },
      orderBy: { id: 'asc' },
    });
    for (const u of updates) Y.applyUpdate(doc, u.update);
  }

  async appendUpdate(projectId: string, update: Uint8Array): Promise<void> {
    try {
      await this.prisma.yjsUpdate.create({
        data: { projectId, update: Buffer.from(update) },
      });
    } catch (err) {
      this.logger.error(`appendUpdate failed for ${projectId}`, err as Error);
    }
  }

  /** Snapshot current state and compact the update log. */
  async snapshot(projectId: string, doc: Y.Doc): Promise<void> {
    try {
      const state = Buffer.from(Y.encodeStateAsUpdate(doc));
      const last = await this.prisma.yjsSnapshot.findFirst({
        where: { projectId },
        orderBy: { version: 'desc' },
      });
      const version = (last?.version ?? 0) + 1;
      await this.prisma.$transaction([
        this.prisma.yjsSnapshot.create({ data: { projectId, state, version } }),
        this.prisma.yjsUpdate.deleteMany({ where: { projectId } }),
      ]);
    } catch (err) {
      this.logger.error(`snapshot failed for ${projectId}`, err as Error);
    }
  }
}
