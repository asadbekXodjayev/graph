import { EditorClient } from './editor-client';
import type { SessionConfig } from '@/features/editor/model/use-graph-session';

// The no-auth demo canvas: collaborates cross-tab via BroadcastChannel (no server needed).
const demoConfig: SessionConfig = {
  docId: 'demo',
  pluginId: 'flowchart',
  title: 'Demo · Flowchart',
  provider: { kind: 'broadcast', room: 'demo' },
};

export default function EditorPage() {
  return <EditorClient config={demoConfig} />;
}
