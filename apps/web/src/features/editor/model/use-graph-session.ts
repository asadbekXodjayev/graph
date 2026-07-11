'use client';

import { useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import { GraphDoc, LayoutBinding } from '@graphforge/core';
import { createDagreEngine } from '@graphforge/layout';
import { registry } from '@/plugins/registry';
import { BroadcastProvider } from '../collab/broadcast-provider';
import { WebSocketProvider } from '../collab/websocket-provider';

export interface CollabProvider {
  awareness: Awareness;
  destroy: () => void;
}

export type ProviderConfig =
  | { kind: 'broadcast'; room: string }
  | { kind: 'websocket'; url: string };

export interface SessionConfig {
  docId: string;
  pluginId: string;
  title: string;
  provider: ProviderConfig;
}

export interface GraphSession {
  doc: GraphDoc;
  version: number;
  provider: CollabProvider | null;
  binding: LayoutBinding;
  undo: Y.UndoManager;
}

function providerKey(p: ProviderConfig): string {
  return p.kind === 'websocket' ? `ws:${p.url}` : `bc:${p.room}`;
}

export function useGraphSession(config: SessionConfig): GraphSession {
  const docRef = useRef<GraphDoc | null>(null);
  if (!docRef.current) {
    docRef.current = GraphDoc.create({
      id: config.docId,
      pluginId: config.pluginId,
      title: config.title,
    });
  }
  const doc = docRef.current;

  const bindingRef = useRef<LayoutBinding | null>(null);
  if (!bindingRef.current) {
    const plugin = registry.get(config.pluginId);
    bindingRef.current = new LayoutBinding(doc, {
      engine: createDagreEngine(),
      options: plugin?.defaultLayoutOptions,
      defaultSize: { width: 168, height: 68 },
    });
  }

  const undoRef = useRef<Y.UndoManager | null>(null);
  if (!undoRef.current) undoRef.current = doc.createUndoManager();

  const [provider, setProvider] = useState<CollabProvider | null>(null);
  const [version, setVersion] = useState(0);
  const key = providerKey(config.provider);

  useEffect(() => {
    const p: CollabProvider =
      config.provider.kind === 'websocket'
        ? new WebSocketProvider(config.provider.url, doc.ydoc)
        : new BroadcastProvider(config.provider.room, doc.ydoc);
    setProvider(p);
    const bump = () => setVersion((v) => v + 1);
    const unobserve = doc.observeChange(bump);
    p.awareness.on('change', bump);
    const disableAuto = bindingRef.current!.enableAuto();
    return () => {
      unobserve();
      p.awareness.off('change', bump);
      disableAuto();
      p.destroy();
      setProvider(null);
    };
    // Reconnect only when the provider target changes.
  }, [doc, key]);

  return { doc, version, provider, binding: bindingRef.current, undo: undoRef.current };
}
