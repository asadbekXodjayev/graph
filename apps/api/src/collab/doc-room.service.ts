import { Injectable } from '@nestjs/common';
import * as Y from 'yjs';
import type { WebSocket } from 'ws';
import { toB64 } from './codec';
import { YjsPersistenceService } from './yjs-persistence.service';

const SNAPSHOT_EVERY = 200;

interface Room {
  doc: Y.Doc;
  clients: Set<WebSocket>;
  updatesSinceSnapshot: number;
}

/**
 * One in-memory Y.Doc per project room, hydrated from persistence on first join. Applies
 * client updates (persisting + broadcasting to peers) and snapshots/evicts on empty.
 */
@Injectable()
export class DocRoomService {
  private readonly rooms = new Map<string, Room>();
  // In-flight creations, so concurrent joins share ONE room (avoids a hydrate race).
  private readonly pending = new Map<string, Promise<Room>>();

  constructor(private readonly persistence: YjsPersistenceService) {}

  async acquire(projectId: string): Promise<Room> {
    const existing = this.rooms.get(projectId);
    if (existing) return existing;
    let creation = this.pending.get(projectId);
    if (!creation) {
      creation = this.createRoom(projectId);
      this.pending.set(projectId, creation);
    }
    try {
      return await creation;
    } finally {
      this.pending.delete(projectId);
    }
  }

  private async createRoom(projectId: string): Promise<Room> {
    const doc = new Y.Doc();
    await this.persistence.load(projectId, doc); // BEFORE attaching the update handler
    const room: Room = { doc, clients: new Set(), updatesSinceSnapshot: 0 };

    doc.on('update', (update: Uint8Array, origin: unknown) => {
      void this.persistence.appendUpdate(projectId, update);
      room.updatesSinceSnapshot++;
      // Broadcast to every peer except the originating socket.
      const message = JSON.stringify({ t: 'update', u: toB64(update) });
      for (const client of room.clients) {
        if (client !== origin && client.readyState === client.OPEN) client.send(message);
      }
      if (room.updatesSinceSnapshot >= SNAPSHOT_EVERY) {
        room.updatesSinceSnapshot = 0;
        void this.persistence.snapshot(projectId, doc);
      }
    });

    this.rooms.set(projectId, room);
    return room;
  }

  addClient(room: Room, ws: WebSocket): void {
    room.clients.add(ws);
  }

  async removeClient(projectId: string, ws: WebSocket): Promise<void> {
    const room = this.rooms.get(projectId);
    if (!room) return;
    room.clients.delete(ws);
    if (room.clients.size === 0) {
      await this.persistence.snapshot(projectId, room.doc);
      room.doc.destroy();
      this.rooms.delete(projectId);
    }
  }

  /** Apply a client's Yjs update (origin = the socket, so it isn't echoed back to it). */
  applyClientUpdate(room: Room, update: Uint8Array, ws: WebSocket): void {
    Y.applyUpdate(room.doc, update, ws);
  }

  /** Relay an opaque message (e.g. awareness) to every peer except the sender. */
  broadcastRaw(room: Room, data: string, except: WebSocket): void {
    for (const client of room.clients) {
      if (client !== except && client.readyState === client.OPEN) client.send(data);
    }
  }
}
