/** Deterministic, non-slop guest identity from a Yjs clientID. */
const NAMES = ['Fox', 'Heron', 'Otter', 'Lynx', 'Wren', 'Ibis', 'Marten', 'Vireo'];
const COLORS = ['#0a6c74', '#b23a32', '#9a5b0b', '#2c5a8a', '#2f7a4d', '#7a3b6b', '#0e838c', '#8a5a2c'];

export interface Identity {
  name: string;
  color: string;
}

export function guestIdentity(clientId: number): Identity {
  const name = NAMES[clientId % NAMES.length] ?? 'Guest';
  const color = COLORS[clientId % COLORS.length] ?? '#0a6c74';
  return { name, color };
}
