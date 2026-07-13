'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  ORIGIN_USER,
  type GraphNode,
  type Point,
  type Viewport,
} from '@graphforge/core';
import { GraphSvg, type GraphPointerEvent, svgRenderer } from '@graphforge/renderer-svg';
import { registry } from '@/plugins/registry';
import { useGraphSession, type SessionConfig } from '../model/use-graph-session';
import { buildScene } from '../lib/scene-builder';
import { fitView, panBy, viewportCenter, zoomAt } from '../lib/viewport';
import { guestIdentity } from '../lib/identity';
import styles from './GraphCanvas.module.css';

type Interaction =
  | { mode: 'none' }
  | { mode: 'pan'; lastScreen: Point }
  | { mode: 'drag'; nodeId: string; offset: Point }
  | { mode: 'link'; sourceId: string };

type Theme = 'light' | 'dark';

/** World-space size of a node (with the same fallbacks the scene builder uses). */
function nodeSize(n: GraphNode): { w: number; h: number } {
  return { w: n.size?.width ?? 168, h: n.size?.height ?? 68 };
}

/** The four connection anchors (N/E/S/W midpoints of the node's bounding box). */
function nodePorts(n: GraphNode): Point[] {
  const { w, h } = nodeSize(n);
  const { x, y } = n.position;
  return [
    { x: x + w / 2, y }, // top
    { x: x + w, y: y + h / 2 }, // right
    { x: x + w / 2, y: y + h }, // bottom
    { x, y: y + h / 2 }, // left
  ];
}

/** Topmost node whose bounding box (expanded by `margin`) contains the point. */
function nodeAtPoint(nodes: GraphNode[], p: Point, margin: number): string | null {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]!;
    const { w, h } = nodeSize(n);
    if (
      p.x >= n.position.x - margin &&
      p.x <= n.position.x + w + margin &&
      p.y >= n.position.y - margin &&
      p.y <= n.position.y + h + margin
    ) {
      return n.id;
    }
  }
  return null;
}

function defaultLabel(pluginId: string, type: string): string {
  const plugin = registry.get(pluginId);
  const def = plugin?.nodeTypes.find((n) => n.type === type);
  const key = def?.label ?? '';
  return plugin?.i18n?.['en']?.[key] ?? type.split('.')[1] ?? type;
}

/** True when a keystroke targets an editable field — never hijack shortcuts there. */
function isTextTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
}

/** True when a keystroke targets any interactive control — Space must still activate those. */
function isInteractive(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A' ||
    el.isContentEditable ||
    el.getAttribute('role') === 'button'
  );
}

export function GraphCanvas({ config }: { config: SessionConfig }) {
  const { doc, version, provider, binding, undo } = useGraphSession(config);
  const pluginId = config.pluginId;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [viewport, setViewport] = useState<Viewport>({ x: -400, y: -200, zoom: 1 });
  const [tool, setTool] = useState<'select' | 'connect'>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connectSource, setConnectSource] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>('light');
  const [panReady, setPanReady] = useState(false); // Space held → pan cursor
  const [hoveredId, setHoveredId] = useState<string | null>(null); // node whose ports show
  const [linkPreview, setLinkPreview] = useState<{ sourceId: string; from: Point; to: Point } | null>(null);
  const interaction = useRef<Interaction>({ mode: 'none' });

  // Latest values readable from stable window listeners without re-subscribing.
  const spaceHeld = useRef(false);
  const clipboard = useRef<GraphNode | null>(null);
  const pasteOffset = useRef(0);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  // Measure canvas.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Resolve the initial theme (stored preference → OS preference) after mount to avoid SSR mismatch.
  useEffect(() => {
    const stored = localStorage.getItem('gf-theme');
    if (stored === 'light' || stored === 'dark') {
      setTheme(stored);
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark');
    }
  }, []);

  // Pin the theme explicitly on <html> so the design-system [data-theme] tokens apply.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('gf-theme', theme);
  }, [theme]);

  // Announce identity once the provider exists.
  useEffect(() => {
    if (!provider) return;
    provider.awareness.setLocalStateField('user', guestIdentity(doc.ydoc.clientID));
  }, [provider, doc]);

  const scene = useMemo(
    () => buildScene(doc, registry, { selectedId }),
    [doc, selectedId, version],
  );

  const addNode = useCallback(
    (type: string) => {
      const def = registry.resolveNodeType(type)?.def;
      if (!def) return;
      const { width, height } = def.defaultSize;
      const center = viewportCenter(viewport, size.w, size.h);
      const id = crypto.randomUUID();
      const node: GraphNode = {
        id,
        type,
        label: defaultLabel(pluginId, type),
        position: { x: center.x - width / 2, y: center.y - height / 2 },
        size: { width, height },
      };
      doc.addNode(node, ORIGIN_USER);
      setSelectedId(id);
    },
    [doc, viewport, size, pluginId],
  );

  /** Insert a copy of `template` (fresh id) at a diagonal offset, then select it. */
  const spawnFrom = useCallback(
    (template: GraphNode, offset: number) => {
      const id = crypto.randomUUID();
      doc.addNode(
        {
          ...template,
          id,
          position: { x: template.position.x + offset, y: template.position.y + offset },
        },
        ORIGIN_USER,
      );
      setSelectedId(id);
    },
    [doc],
  );

  const connect = useCallback(
    (source: string, target: string) => {
      if (source === target) return;
      doc.addEdge(
        {
          id: crypto.randomUUID(),
          source: { nodeId: source },
          target: { nodeId: target },
          directed: true,
          type: 'flowchart.flow',
        },
        ORIGIN_USER,
      );
    },
    [doc],
  );

  // ── Space (hold) → pan mode, like Figma. Middle-mouse also pans (handled in onPointerDown). ──
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isInteractive(e.target)) {
        e.preventDefault(); // suppress page scroll
        if (!spaceHeld.current) {
          spaceHeld.current = true;
          setPanReady(true);
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceHeld.current = false;
        setPanReady(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // ── Keyboard shortcuts: undo/redo, cut/copy/paste, duplicate, delete, fit, tool + escape. ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const sel = selectedRef.current;
      const selNode = sel ? doc.getNode(sel) : undefined;

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) undo.redo();
        else undo.undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        undo.redo();
        return;
      }
      if (mod && key === 'c') {
        if (selNode) clipboard.current = { ...selNode };
        return;
      }
      if (mod && key === 'x') {
        if (selNode) {
          clipboard.current = { ...selNode };
          doc.removeNode(selNode.id);
          setSelectedId(null);
        }
        return;
      }
      if (mod && key === 'v') {
        if (clipboard.current) {
          e.preventDefault();
          pasteOffset.current += 24;
          spawnFrom(clipboard.current, pasteOffset.current);
        }
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        if (selNode) spawnFrom(selNode, 24);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!sel) return;
        e.preventDefault();
        if (doc.getNode(sel)) doc.removeNode(sel);
        else if (doc.getEdge(sel)) doc.removeEdge(sel);
        setSelectedId(null);
        return;
      }
      if (e.key === 'Escape') {
        setConnectSource(null);
        setTool('select');
        setSelectedId(null);
        return;
      }
      // Unmodified tool / view keys.
      if (!mod && key === 'f') {
        setViewport(fitView(doc.getNodes(), sizeRef.current.w, sizeRef.current.h));
      } else if (!mod && key === 'v') {
        setTool('select');
        setConnectSource(null);
      } else if (!mod && key === 'c') {
        setTool('connect');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, undo, spawnFrom]);

  const onPointerDown = useCallback(
    ({ world, screen, event }: GraphPointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId);

      // Space-held or middle-mouse → pan from anywhere, regardless of what's under the cursor.
      // NB: do NOT preventDefault() on this pointerdown — it suppresses subsequent pointer
      // delivery to the captured element, which kills the drag. Page scroll is suppressed by
      // the Space keydown handler; middle-mouse autoscroll is blocked by onMouseDown on <main>.
      if (spaceHeld.current || event.button === 1) {
        interaction.current = { mode: 'pan', lastScreen: screen };
        return;
      }

      // Connection anchors: if the press lands on a visible port dot, start dragging an edge.
      // Ports show for the hovered and selected nodes; the hit radius is constant on screen.
      const hitR = 11 / viewport.zoom;
      for (const nid of new Set([hoveredId, selectedId].filter(Boolean) as string[])) {
        const n = doc.getNode(nid);
        if (!n) continue;
        const port = nodePorts(n).find((pt) => Math.hypot(world.x - pt.x, world.y - pt.y) <= hitR);
        if (port) {
          interaction.current = { mode: 'link', sourceId: nid };
          setLinkPreview({ sourceId: nid, from: port, to: world });
          return;
        }
      }

      const hit = svgRenderer.hitTest(scene, world);

      if (tool === 'connect') {
        if (hit.kind === 'node' && hit.id) {
          if (!connectSource) setConnectSource(hit.id);
          else {
            connect(connectSource, hit.id);
            setConnectSource(null);
            setTool('select');
          }
        }
        return;
      }

      if (hit.kind === 'node' && hit.id) {
        const n = doc.getNode(hit.id);
        setSelectedId(hit.id);
        if (n) interaction.current = { mode: 'drag', nodeId: hit.id, offset: { x: world.x - n.position.x, y: world.y - n.position.y } };
      } else if (hit.kind === 'edge' && hit.id) {
        setSelectedId(hit.id);
        interaction.current = { mode: 'none' };
      } else {
        setSelectedId(null);
        interaction.current = { mode: 'pan', lastScreen: screen };
      }
    },
    [scene, tool, connectSource, connect, doc, hoveredId, selectedId, viewport.zoom],
  );

  const onPointerMove = useCallback(
    ({ world, screen }: GraphPointerEvent) => {
      provider?.awareness.setLocalStateField('cursor', { x: world.x, y: world.y });
      const it = interaction.current;
      if (it.mode === 'link') {
        setLinkPreview((p) => (p ? { ...p, to: world } : p));
      } else if (it.mode === 'drag') {
        doc.setNodePosition(it.nodeId, { x: world.x - it.offset.x, y: world.y - it.offset.y }, ORIGIN_USER);
      } else if (it.mode === 'pan') {
        // Capture the delta BEFORE mutating lastScreen: setViewport's updater is deferred, so
        // if it read it.lastScreen it would see the just-assigned `screen` and pan by zero.
        const dx = screen.x - it.lastScreen.x;
        const dy = screen.y - it.lastScreen.y;
        it.lastScreen = screen;
        setViewport((vp) => panBy(vp, dx, dy));
      } else {
        // Idle hover: reveal the connection ports of the node under the cursor. A small margin
        // keeps them reachable when the pointer sits right on a border dot.
        const id = nodeAtPoint(doc.getNodes(), world, 12 / viewport.zoom);
        setHoveredId((cur) => (cur === id ? cur : id));
      }
    },
    [doc, provider, viewport.zoom],
  );

  const onPointerUp = useCallback(
    ({ world }: GraphPointerEvent) => {
      const it = interaction.current;
      if (it.mode === 'link') {
        const target = nodeAtPoint(doc.getNodes(), world, 0);
        if (target && target !== it.sourceId) connect(it.sourceId, target);
        setLinkPreview(null);
      }
      interaction.current = { mode: 'none' };
    },
    [doc, connect],
  );

  const onWheel = useCallback((event: ReactWheelEvent<SVGSVGElement>, world: Point) => {
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    setViewport((vp) => zoomAt(vp, world, factor));
  }, []);

  const selectedNode = selectedId ? doc.getNode(selectedId) : undefined;
  const selectedEdge = selectedId && !selectedNode ? doc.getEdge(selectedId) : undefined;

  const remoteCursors = useMemo(() => {
    if (!provider) return [];
    const localId = doc.ydoc.clientID;
    const out: Array<{ id: number; x: number; y: number; name: string; color: string }> = [];
    provider.awareness.getStates().forEach((state, clientId) => {
      if (clientId === localId) return;
      const cursor = state.cursor as Point | undefined;
      const user = state.user as { name: string; color: string } | undefined;
      if (cursor) out.push({ id: clientId, x: cursor.x, y: cursor.y, name: user?.name ?? 'Guest', color: user?.color ?? '#0a6c74' });
    });
    return out;
  }, [provider, doc, version]);

  const palette = registry.get(pluginId)?.palette?.[0]?.nodeTypes ?? [];

  // After a button in the chrome is clicked, return focus to the canvas so Space pans
  // immediately (keyboard users still activate via Space, since focus is on the button
  // at keydown time — the blur only happens once the click resolves).
  const blurButton = useCallback((e: ReactMouseEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (t.tagName === 'BUTTON') t.blur();
  }, []);

  return (
    <div className={styles.shell}>
      <header className={styles.topbar} onClick={blurButton}>
        <div className={styles.brand}>
          <span className={styles.logo}>GraphForge</span>
          <span className={styles.crumb}>{config.title}</span>
        </div>
        <div className={styles.tools}>
          <button className={styles.toolBtn} onClick={() => void binding.run()}>Auto-layout</button>
          <button className={styles.toolBtn} title="Undo (Ctrl+Z)" onClick={() => undo.undo()}>Undo</button>
          <button className={styles.toolBtn} title="Redo (Ctrl+Shift+Z)" onClick={() => undo.redo()}>Redo</button>
          <button
            className={`${styles.toolBtn} ${tool === 'connect' ? styles.toolBtnActive : ''}`}
            title="Connect (C)"
            onClick={() => { setTool((t) => (t === 'connect' ? 'select' : 'connect')); setConnectSource(null); }}
          >
            {tool === 'connect' ? 'Connecting…' : 'Connect'}
          </button>
          <button className={styles.toolBtn} title="Fit to view (F)" onClick={() => setViewport(fitView(doc.getNodes(), size.w, size.h))}>Fit</button>
          <button className={styles.toolBtn} title="Zoom in" onClick={() => setViewport((vp) => zoomAt(vp, viewportCenter(vp, size.w, size.h), 1.2))}>+</button>
          <button className={styles.toolBtn} title="Zoom out" onClick={() => setViewport((vp) => zoomAt(vp, viewportCenter(vp, size.w, size.h), 1 / 1.2))}>−</button>
          <button
            className={styles.toolBtn}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>
        </div>
        <div className={styles.presence}>
          {provider &&
            [...provider.awareness.getStates().entries()].map(([id, s]) => {
              const u = (s.user as { name: string; color: string } | undefined) ?? { name: 'Guest', color: '#0a6c74' };
              return (
                <span key={id} className={styles.avatar} style={{ background: u.color }} title={u.name}>
                  {u.name.slice(0, 1)}
                </span>
              );
            })}
        </div>
      </header>

      <aside className={styles.palette} onClick={blurButton}>
        <div className={styles.panelTitle}>Nodes</div>
        {palette.map((type) => (
          <button key={type} className={styles.nodeBtn} onClick={() => addNode(type)}>
            {defaultLabel(pluginId, type)}
          </button>
        ))}
        <p className={styles.hint}>
          Hover a node and drag from one of its <strong>dots</strong> onto another node to connect
          them. Hold <kbd>Space</kbd> and drag (or middle-mouse drag) to pan, scroll to zoom. Shortcuts:
          <kbd>Ctrl</kbd>+<kbd>Z</kbd>/<kbd>Y</kbd> undo·redo, <kbd>Ctrl</kbd>+<kbd>C</kbd>/<kbd>X</kbd>/<kbd>V</kbd>
          copy·cut·paste, <kbd>Ctrl</kbd>+<kbd>D</kbd> duplicate, <kbd>Del</kbd> delete, <kbd>F</kbd> fit.
          Open this URL in a second tab to collaborate live.
        </p>
      </aside>

      <main
        ref={wrapRef}
        className={`${styles.canvasWrap} ${panReady ? styles.panReady : ''} ${linkPreview ? styles.linking : ''}`}
        onMouseDown={(e) => {
          if (e.button === 1) e.preventDefault(); // suppress middle-click autoscroll
        }}
      >
        <GraphSvg
          scene={scene}
          viewport={viewport}
          width={size.w}
          height={size.h}
          background="var(--c-canvas-bg)"
          onGraphPointerDown={onPointerDown}
          onGraphPointerMove={onPointerMove}
          onGraphPointerUp={onPointerUp}
          onGraphWheel={onWheel}
        >
          {/* Live edge preview while dragging out of a connection port. */}
          {linkPreview && (
            <line
              x1={linkPreview.from.x}
              y1={linkPreview.from.y}
              x2={linkPreview.to.x}
              y2={linkPreview.to.y}
              stroke="var(--s-accent)"
              strokeWidth={1.75 / viewport.zoom}
              strokeDasharray={`${6 / viewport.zoom} ${4 / viewport.zoom}`}
              markerEnd="url(#gf-arrow)"
              pointerEvents="none"
            />
          )}

          {/* Connection anchor dots on the hovered / selected / link-source node. */}
          {[...new Set([hoveredId, selectedId, linkPreview?.sourceId].filter(Boolean) as string[])].map(
            (nid) => {
              const n = doc.getNode(nid);
              if (!n) return null;
              return nodePorts(n).map((pt, i) => (
                <circle
                  key={`${nid}:${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={5 / viewport.zoom}
                  fill="var(--s-surface)"
                  stroke="var(--s-accent)"
                  strokeWidth={1.5 / viewport.zoom}
                  pointerEvents="none"
                />
              ));
            },
          )}

          {remoteCursors.map((c) => (
            <g key={c.id} transform={`translate(${c.x} ${c.y})`}>
              <path d="M0,0 L0,16 L5,12 L9,19 L11,18 L7,11 L13,11 Z" fill={c.color} stroke="#fff" strokeWidth={0.6} />
              <rect x={12} y={10} rx={4} width={c.name.length * 7 + 12} height={18} fill={c.color} />
              <text x={18} y={22} fontSize={11} fill="#fff" fontFamily="var(--c-font-family-ui)">{c.name}</text>
            </g>
          ))}
        </GraphSvg>
      </main>

      <aside className={styles.inspector}>
        <div className={styles.panelTitle}>Inspector</div>
        {!selectedNode && !selectedEdge && <p className={styles.hint}>Select a node or edge.</p>}
        {selectedNode && (
          <div className={styles.fields}>
            <label className={styles.field}>
              <span>Label</span>
              <input
                className={styles.input}
                value={selectedNode.label}
                onChange={(e) => doc.setNodeLabel(selectedNode.id, e.target.value, ORIGIN_USER)}
              />
            </label>
            <div className={styles.metaRow}>
              <span className={styles.mono}>{selectedNode.type}</span>
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={selectedNode.pinned ?? false}
                  onChange={(e) => doc.setNodePinned(selectedNode.id, e.target.checked, ORIGIN_USER)}
                />
                Pinned
              </label>
            </div>
            <button className={styles.danger} onClick={() => { doc.removeNode(selectedNode.id); setSelectedId(null); }}>
              Delete node
            </button>
          </div>
        )}
        {selectedEdge && (
          <div className={styles.fields}>
            <label className={styles.field}>
              <span>Label</span>
              <input
                className={styles.input}
                value={selectedEdge.label ?? ''}
                onChange={(e) => doc.setEdgeLabel(selectedEdge.id, e.target.value, ORIGIN_USER)}
              />
            </label>
            <button className={styles.danger} onClick={() => { doc.removeEdge(selectedEdge.id); setSelectedId(null); }}>
              Delete edge
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
