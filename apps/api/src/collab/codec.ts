/** Compact base64 framing for Yjs binary payloads carried inside JSON WS messages. */
export function toB64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

export function fromB64(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

export type CollabMessage =
  | { t: 'sync1'; sv: string }
  | { t: 'sync2'; u: string }
  | { t: 'update'; u: string }
  | { t: 'awareness'; u: string }
  | { t: 'error'; message: string };
