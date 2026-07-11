import { type GraphDoc } from './yjs/binding';
import { ORIGIN_LAYOUT } from './yjs/constants';
import {
  type LayoutEngine,
  type LayoutGraph,
  type LayoutOptions,
  type PositionMap,
} from './ports/layout';
import { type Size } from './schema/geometry';

const DEFAULT_SIZE: Size = { width: 160, height: 64 };
const DEFAULT_DEBOUNCE_MS = 120;

export interface LayoutBindingOptions {
  engine: LayoutEngine;
  options?: LayoutOptions;
  defaultSize?: Size;
  debounceMs?: number;
}

/**
 * Connects a `GraphDoc` to a `LayoutEngine`. Auto mode re-runs layout ONLY on local
 * structural changes (add/remove/parent) — never on drags, remote edits, or its own
 * position writes. Layout results are applied with `ORIGIN_LAYOUT`, skipping pinned
 * nodes. This is the echo-loop / drag-fighting fix (TZ §3, Risk #1).
 */
export class LayoutBinding {
  readonly #doc: GraphDoc;
  readonly #engine: LayoutEngine;
  readonly #options?: LayoutOptions;
  readonly #defaultSize: Size;
  readonly #debounceMs: number;

  #unsub?: () => void;
  #timer?: ReturnType<typeof setTimeout>;
  #running = false;
  #pending = false;

  constructor(doc: GraphDoc, opts: LayoutBindingOptions) {
    this.#doc = doc;
    this.#engine = opts.engine;
    this.#options = opts.options;
    this.#defaultSize = opts.defaultSize ?? DEFAULT_SIZE;
    this.#debounceMs = opts.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  }

  /** Project the current doc into an engine-ready layout graph. */
  buildGraph(): LayoutGraph {
    const nodes = this.#doc.getNodes().map((n) => ({
      id: n.id,
      width: n.size?.width ?? this.#defaultSize.width,
      height: n.size?.height ?? this.#defaultSize.height,
      pinned: n.pinned ?? false,
      position: n.position,
      parentId: n.parentId ?? null,
    }));
    const edges = this.#doc.getEdges().map((e) => ({
      id: e.id,
      source: e.source.nodeId,
      target: e.target.nodeId,
    }));
    return { nodes, edges, options: this.#options };
  }

  /** Run layout once and write positions back into the doc. Coalesces concurrent runs. */
  async run(): Promise<PositionMap> {
    if (this.#running) {
      this.#pending = true;
      return {};
    }
    this.#running = true;
    try {
      const positions = await this.#engine.layout(this.buildGraph());
      this.#doc.applyPositions(positions, ORIGIN_LAYOUT);
      return positions;
    } finally {
      this.#running = false;
      if (this.#pending) {
        this.#pending = false;
        void this.run();
      }
    }
  }

  /** Re-layout automatically on local structural changes. Returns a disable function. */
  enableAuto(): () => void {
    this.disableAuto();
    this.#unsub = this.#doc.on('structure', () => this.#schedule());
    return () => this.disableAuto();
  }

  disableAuto(): void {
    this.#unsub?.();
    this.#unsub = undefined;
    if (this.#timer) {
      clearTimeout(this.#timer);
      this.#timer = undefined;
    }
  }

  #schedule(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.run(), this.#debounceMs);
  }
}
