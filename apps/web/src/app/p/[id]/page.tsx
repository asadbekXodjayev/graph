'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { EditorClient } from '@/app/editor/editor-client';
import { useAuth } from '@/lib/auth-store';
import { api, WS_BASE } from '@/lib/api';
import type { SessionConfig } from '@/features/editor/model/use-graph-session';

function wsUrl(projectId: string, token: string): string {
  return `${WS_BASE}/collab?project=${projectId}&token=${encodeURIComponent(token)}`;
}

export default function ProjectEditorPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const tokens = useAuth((s) => s.tokens);
  const [mounted, setMounted] = useState(false);
  const [config, setConfig] = useState<SessionConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted || !id) return;
    const guestToken =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('token')
        : null;

    // Guest via share link — no account required (anonymous collaboration).
    if (guestToken) {
      setConfig({
        docId: id,
        pluginId: 'flowchart',
        title: 'Shared project',
        provider: { kind: 'websocket', url: wsUrl(id, guestToken) },
      });
      return;
    }

    if (!tokens) {
      router.replace(`/login?next=${encodeURIComponent(`/p/${id}`)}`);
      return;
    }

    api
      .getProject(tokens.accessToken, id)
      .then((project) =>
        setConfig({
          docId: id,
          pluginId: project.pluginId,
          title: project.title,
          provider: { kind: 'websocket', url: wsUrl(id, tokens.accessToken) },
        }),
      )
      .catch(() => setError('Could not open this project.'));
  }, [mounted, id, tokens, router]);

  if (error) return <div style={{ padding: 24 }}>{error}</div>;
  if (!config) return <div style={{ padding: 24 }}>Loading project…</div>;
  return <EditorClient config={config} />;
}
