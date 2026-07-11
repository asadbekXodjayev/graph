/** Transaction origins — the mechanism that keeps auto-layout from fighting edits. */
export const ORIGIN_USER = 'user';
export const ORIGIN_LAYOUT = 'layout';
export const ORIGIN_INIT = 'init';
/** Providers apply remote updates with this origin. */
export const ORIGIN_REMOTE = 'remote';

export type TransactionOrigin =
  | typeof ORIGIN_USER
  | typeof ORIGIN_LAYOUT
  | typeof ORIGIN_INIT
  | typeof ORIGIN_REMOTE
  | string;

/** Top-level Y.Doc shared-type keys. */
export const Y_META = 'meta';
export const Y_NODES = 'nodes';
export const Y_EDGES = 'edges';
