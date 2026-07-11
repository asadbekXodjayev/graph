import * as Y from 'yjs';
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';

function toB64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}
function fromB64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

type Msg =
  | { t: 'sync1'; sv: string }
  | { t: 'sync2'; u: string }
  | { t: 'update'; u: string }
  | { t: 'awareness'; u: string };

/**
 * Real-time provider against the NestJS collaboration gateway. Speaks the same compact
 * Yjs protocol the server uses, with awareness + auto-reconnect. Drop-in replacement for
 * the Phase-0 BroadcastProvider (same `awareness` + `destroy` surface).
 */
export class WebSocketProvider {
  readonly awareness: Awareness;
  readonly #url: string;
  readonly #doc: Y.Doc;
  #ws: WebSocket | null = null;
  #destroyed = false;
  #reconnectTimer?: ReturnType<typeof setTimeout>;
  #retries = 0;

  constructor(url: string, doc: Y.Doc) {
    this.#url = url;
    this.#doc = doc;
    this.awareness = new Awareness(doc);
    doc.on('update', this.#onDocUpdate);
    this.awareness.on('update', this.#onAwarenessUpdate);
    if (typeof window !== 'undefined') window.addEventListener('beforeunload', this.#onUnload);
    this.#connect();
  }

  #connect(): void {
    if (this.#destroyed) return;
    const ws = new WebSocket(this.#url);
    this.#ws = ws;
    ws.onopen = () => {
      this.#retries = 0;
    };
    ws.onmessage = (ev) => this.#onMessage(ev.data as string);
    ws.onclose = () => {
      if (this.#destroyed) return;
      this.#retries += 1;
      const delay = Math.min(1000 * 2 ** this.#retries, 15000);
      this.#reconnectTimer = setTimeout(() => this.#connect(), delay);
    };
    ws.onerror = () => ws.close();
  }

  #send(msg: Msg): void {
    if (this.#ws && this.#ws.readyState === WebSocket.OPEN) this.#ws.send(JSON.stringify(msg));
  }

  #onDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin !== this) this.#send({ t: 'update', u: toB64(update) });
  };

  #onAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this) return;
    const changed = [...changes.added, ...changes.updated, ...changes.removed];
    this.#send({ t: 'awareness', u: toB64(encodeAwarenessUpdate(this.awareness, changed)) });
  };

  #onUnload = (): void => {
    removeAwarenessStates(this.awareness, [this.#doc.clientID], 'unload');
  };

  #onMessage(raw: string): void {
    let msg: Msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    switch (msg.t) {
      case 'sync1':
        this.#send({ t: 'sync2', u: toB64(Y.encodeStateAsUpdate(this.#doc, fromB64(msg.sv))) });
        this.#send({ t: 'sync1', sv: toB64(Y.encodeStateVector(this.#doc)) });
        break;
      case 'sync2':
      case 'update':
        Y.applyUpdate(this.#doc, fromB64(msg.u), this);
        break;
      case 'awareness':
        applyAwarenessUpdate(this.awareness, fromB64(msg.u), this);
        break;
    }
  }

  destroy(): void {
    this.#destroyed = true;
    if (this.#reconnectTimer) clearTimeout(this.#reconnectTimer);
    this.#doc.off('update', this.#onDocUpdate);
    this.awareness.off('update', this.#onAwarenessUpdate);
    removeAwarenessStates(this.awareness, [this.#doc.clientID], 'destroy');
    this.awareness.destroy();
    this.#ws?.close();
    if (typeof window !== 'undefined') window.removeEventListener('beforeunload', this.#onUnload);
  }
}
