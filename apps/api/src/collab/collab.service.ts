import { Injectable, Logger } from '@nestjs/common';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import * as Y from 'yjs';
import { TokensService } from '../auth/tokens.service';
import { ProjectsService } from '../projects/projects.service';
import { ShareService } from '../share/share.service';
import { DocRoomService } from './doc-room.service';
import { fromB64, toB64, type CollabMessage } from './codec';

interface ConnAuth {
  canWrite: boolean;
}

/**
 * The realtime collaboration gateway. Authenticates the WS upgrade (user JWT OR guest
 * share-token), authorizes the specific project, then speaks a compact Yjs sync protocol.
 * View-scope connections are strictly read-only (their updates are dropped).
 */
@Injectable()
export class CollabService {
  private readonly logger = new Logger('Collab');
  private readonly wss = new WebSocketServer({ noServer: true });

  constructor(
    private readonly tokens: TokensService,
    private readonly projects: ProjectsService,
    private readonly share: ShareService,
    private readonly rooms: DocRoomService,
  ) {}

  attachTo(server: HttpServer): void {
    server.on('upgrade', (req, socket, head) => {
      void this.handleUpgrade(req, socket as Duplex, head);
    });
  }

  private async handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    try {
      const url = new URL(req.url ?? '', 'http://localhost');
      if (url.pathname !== '/collab') {
        socket.destroy();
        return;
      }
      const token = url.searchParams.get('token');
      const projectId = url.searchParams.get('project');
      if (!token || !projectId) {
        this.reject(socket, 401, 'Unauthorized');
        return;
      }
      const auth = await this.authorize(token, projectId);
      this.wss.handleUpgrade(req, socket, head, (ws) => {
        void this.onConnection(ws, projectId, auth);
      });
    } catch {
      this.reject(socket, 403, 'Forbidden');
    }
  }

  private reject(socket: Duplex, code: number, message: string): void {
    socket.write(`HTTP/1.1 ${code} ${message}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
  }

  /** JWT (owner) OR guest token; determines project access + write scope. */
  private async authorize(token: string, projectId: string): Promise<ConnAuth> {
    const user = this.safeVerifyUser(token);
    if (user) {
      const owner = await this.projects.isOwner(user.sub, projectId);
      if (!owner) throw new Error('forbidden');
      return { canWrite: true };
    }
    const guest = await this.safeResolveGuest(token);
    if (guest) {
      if (guest.projectId !== projectId) throw new Error('forbidden');
      return { canWrite: guest.scope === 'edit' };
    }
    throw new Error('unauthorized');
  }

  private safeVerifyUser(token: string): { sub: string } | null {
    try {
      return this.tokens.verifyAccess(token);
    } catch {
      return null;
    }
  }

  private async safeResolveGuest(token: string) {
    try {
      return await this.share.resolveGuest(token);
    } catch {
      return null;
    }
  }

  private async onConnection(ws: WebSocket, projectId: string, auth: ConnAuth): Promise<void> {
    const room = await this.rooms.acquire(projectId);
    this.rooms.addClient(room, ws);
    // Kick off sync: send the server's state vector.
    ws.send(JSON.stringify({ t: 'sync1', sv: toB64(Y.encodeStateVector(room.doc)) }));

    ws.on('message', (data: RawData) => this.onMessage(ws, room, auth, data.toString()));
    ws.on('close', () => {
      void this.rooms.removeClient(projectId, ws);
    });
    ws.on('error', () => {
      try {
        ws.close();
      } catch {
        /* already closed */
      }
    });
  }

  private onMessage(
    ws: WebSocket,
    room: Awaited<ReturnType<DocRoomService['acquire']>>,
    auth: ConnAuth,
    raw: string,
  ): void {
    let msg: CollabMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    switch (msg.t) {
      case 'sync1':
        ws.send(
          JSON.stringify({ t: 'sync2', u: toB64(Y.encodeStateAsUpdate(room.doc, fromB64(msg.sv))) }),
        );
        break;
      case 'sync2':
      case 'update':
        if (!auth.canWrite) return; // read-only connections cannot push
        this.rooms.applyClientUpdate(room, fromB64(msg.u), ws);
        break;
      case 'awareness':
        this.rooms.broadcastRaw(room, raw, ws);
        break;
      default:
        break;
    }
  }
}
