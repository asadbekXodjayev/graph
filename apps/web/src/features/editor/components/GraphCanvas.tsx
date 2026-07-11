'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type WheelEvent as ReactWheelEvent } from 'react';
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
  | { mode: 'drag'; nodeId: string; offset: Point };

function defaultLabel(pluginId: string, type: string): string {
  const plugin = registry.get(pluginId);
  const def = plugin?.nodeTypes.find((n) => n.type === type);
  const key = def?.label ?? '';
  return plugin?.i18n?.['en']?.[key] ?? type.split('.')[1] ?? type;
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
  const interaction = useRef<Interaction>({ mode: 'none' });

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

  const onPointerDown = useCallback(
    ({ world, screen, event }: GraphPointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId);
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
    [scene, tool, connectSource, connect, doc],
  );

  const onPointerMove = useCallback(
    ({ world, screen }: GraphPointerEvent) => {
      provider?.awareness.setLocalStateField('cursor', { x: world.x, y: world.y });
      const it = interaction.current;
      if (it.mode === 'drag') {
        doc.setNodePosition(it.nodeId, { x: world.x - it.offset.x, y: world.y - it.offset.y }, ORIGIN_USER);
      } else if (it.mode === 'pan') {
        setViewport((vp) => panBy(vp, screen.x - it.lastScreen.x, screen.y - it.lastScreen.y));
        it.lastScreen = screen;
      }
    },
    [doc, provider],
  );

  const onPointerUp = useCallback(() => {
    interaction.current = { mode: 'none' };
  }, []);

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

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <span className={styles.logo}>GraphForge</span>
          <span className={styles.crumb}>{config.title}</span>
        </div>
        <div className={styles.tools}>
          <button className={styles.toolBtn} onClick={() => void binding.run()}>Auto-layout</button>
          <button className={styles.toolBtn} onClick={() => undo.undo()}>Undo</button>
          <button className={styles.toolBtn} onClick={() => undo.redo()}>Redo</button>
          <button
            className={`${styles.toolBtn} ${tool === 'connect' ? styles.toolBtnActive : ''}`}
            onClick={() => { setTool((t) => (t === 'connect' ? 'select' : 'connect')); setConnectSource(null); }}
          >
            {tool === 'connect' ? 'Connecting…' : 'Connect'}
          </button>
          <button className={styles.toolBtn} onClick={() => setViewport(fitView(doc.getNodes(), size.w, size.h))}>Fit</button>
          <button className={styles.toolBtn} onClick={() => setViewport((vp) => zoomAt(vp, viewportCenter(vp, size.w, size.h), 1.2))}>+</button>
          <button className={styles.toolBtn} onClick={() => setViewport((vp) => zoomAt(vp, viewportCenter(vp, size.w, size.h), 1 / 1.2))}>−</button>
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

      <aside className={styles.palette}>
        <div className={styles.panelTitle}>Nodes</div>
        {palette.map((type) => (
          <button key={type} className={styles.nodeBtn} onClick={() => addNode(type)}>
            {defaultLabel(pluginId, type)}
          </button>
        ))}
        <p className={styles.hint}>
          Open this URL in a second tab to collaborate live. Drag on empty space to pan, scroll to
          zoom.
        </p>
      </aside>

      <main ref={wrapRef} className={styles.canvasWrap}>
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
