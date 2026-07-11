import * as Y from 'yjs';
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';

type Msg =
  | { t: 'u'; u: Uint8Array }
  | { t: 's'; u: Uint8Array }
  | { t: 'a'; u: Uint8Array }
  | { t: 'q' };

/**
 * Phase-0 collaboration provider: syncs a Y.Doc + awareness across browser tabs via
 * BroadcastChannel — no server required. Proves the CRDT/collab model locally. In Phase 1
 * (Group F) this is swapped for a real y-websocket provider against the NestJS gateway;
 * the editor above it does not change because the doc model is identical.
 */
export class BroadcastProvider {
  readonly awareness: Awareness;
  readonly #ydoc: Y.Doc;
  readonly #bc: BroadcastChannel;
  #destroyed = false;

  constructor(room: string, ydoc: Y.Doc) {
    this.#ydoc = ydoc;
    this.awareness = new Awareness(ydoc);
    this.#bc = new BroadcastChannel(`graphforge:${room}`);
    this.#bc.onmessage = (ev: MessageEvent<Msg>) => this.#onMessage(ev.data);

    ydoc.on('update', this.#onDocUpdate);
    this.awareness.on('update', this.#onAwarenessUpdate);
    if (typeof window !== 'undefined') window.addEventListener('beforeunload', this.#onUnload);

    // Ask peers for their current state.
    this.#post({ t: 'q' });
  }

  #onDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin !== this) this.#post({ t: 'u', u: update });
  };

  #onAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this) return;
    const changed = [...changes.added, ...changes.updated, ...changes.removed];
    this.#post({ t: 'a', u: encodeAwarenessUpdate(this.awareness, changed) });
  };

  #onUnload = (): void => {
    removeAwarenessStates(this.awareness, [this.#ydoc.clientID], 'unload');
  };

  #post(m: Msg): void {
    if (!this.#destroyed) this.#bc.postMessage(m);
  }

  #onMessage(m: Msg): void {
    if (this.#destroyed) return;
    switch (m.t) {
      case 'u':
        Y.applyUpdate(this.#ydoc, m.u, this);
        break;
      case 's':
        Y.applyUpdate(this.#ydoc, m.u, this);
        break;
      case 'a':
        applyAwarenessUpdate(this.awareness, m.u, this);
        break;
      case 'q':
        this.#post({ t: 's', u: Y.encodeStateAsUpdate(this.#ydoc) });
        this.#post({
          t: 'a',
          u: encodeAwarenessUpdate(this.awareness, [...this.awareness.getStates().keys()]),
        });
        break;
    }
  }

  destroy(): void {
    this.#destroyed = true;
    this.#ydoc.off('update', this.#onDocUpdate);
    this.awareness.off('update', this.#onAwarenessUpdate);
    removeAwarenessStates(this.awareness, [this.#ydoc.clientID], 'destroy');
    this.awareness.destroy();
    this.#bc.close();
    if (typeof window !== 'undefined') window.removeEventListener('beforeunload', this.#onUnload);
  }
}
