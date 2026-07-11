'use client';

import dynamic from 'next/dynamic';
import type { SessionConfig } from '@/features/editor/model/use-graph-session';

// The editor is a heavily-stateful client island (Yjs, SVG, pointer interaction).
// Disable SSR so no Yjs/DOM code runs on the server (RSC/island boundary — TZ Risk #3).
const GraphCanvas = dynamic(
  () => import('@/features/editor/components/GraphCanvas').then((m) => m.GraphCanvas),
  {
    ssr: false,
    loading: () => <div style={{ padding: 24 }}>Loading canvas…</div>,
  },
);

export function EditorClient({ config }: { config: SessionConfig }) {
  return <GraphCanvas config={config} />;
}
