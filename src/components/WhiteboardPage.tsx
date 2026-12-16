import React, { useState, useRef } from 'react';
import {
  StickyNote,
  Square,
  Database as DbIcon,
  ArrowRight,
  Trash2,
  ZoomIn,
  ZoomOut,
  Star,
  Sparkles,
  ExternalLink,
  Columns2,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import { WhiteboardNode } from '../types/workspace';
import { uid } from '../utils/id';

const STICKY_COLORS = ['#FEF3C7', '#DBEAFE', '#D1FAE5', '#FCE7F3', '#EDE9FE', '#FEE2E2'];

export const WhiteboardPage: React.FC<{ whiteboardId: string; isSecondary?: boolean }> = ({
  whiteboardId,
  isSecondary,
}) => {
  const {
    state,
    setRoute,
    openInSplit,
    updateWhiteboard,
    deleteWhiteboard,
    createEntity,
    isFavorite,
    toggleFavorite,
  } = useWorkspace();
  const { showConfirm } = useDialog();

  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [entityPickerOpen, setEntityPickerOpen] = useState(false);

  const dragRef = useRef<{
    nodeId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  if (!state) return null;
  const wb = state.whiteboards.find((w) => w.id === whiteboardId);
  if (!wb) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        Whiteboard não encontrado.
      </div>
    );
  }

  const fav = isFavorite({ kind: 'whiteboard', id: wb.id });
  const selectedNode = wb.nodes.find((n) => n.id === selectedNodeId) ?? null;

  const addNode = (type: 'sticky' | 'card', color = '#FEF3C7') => {
    const offset = wb.nodes.length * 24;
    const node: WhiteboardNode = {
      id: uid('wn'),
      type,
      x: 120 + (offset % 300),
      y: 100 + (offset % 220),
      width: 220,
      height: 120,
      text: type === 'sticky' ? 'Nova nota...' : 'Novo cartão...',
      color,
    };
    updateWhiteboard(wb.id, { nodes: [...wb.nodes, node] });
    setSelectedNodeId(node.id);
  };

  const addEntityNode = (entityId: string) => {
    const ent = state.entities.find((e) => e.id === entityId);
    if (!ent) return;
    const node: WhiteboardNode = {
      id: uid('wn'),
      type: 'entity',
      x: 160 + (wb.nodes.length * 30) % 280,
      y: 120 + (wb.nodes.length * 25) % 200,
      width: 240,
      height: 110,
      text: ent.name,
      color: '#DBEAFE',
      entityId: ent.id,
    };
    updateWhiteboard(wb.id, { nodes: [...wb.nodes, node] });
    setSelectedNodeId(node.id);
    setEntityPickerOpen(false);
  };

  const updateNode = (nodeId: string, patch: Partial<WhiteboardNode>) => {
    updateWhiteboard(wb.id, {
      nodes: wb.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
    });
  };

  const deleteNode = (nodeId: string) => {
    updateWhiteboard(wb.id, {
      nodes: wb.nodes.filter((n) => n.id !== nodeId),
      edges: wb.edges.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId),
    });
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  };

  const convertNodeToEntity = (node: WhiteboardNode) => {
    const targetDb = state.databases[0];
    if (!targetDb) return;
    const cleanName = node.text.replace(/^[^\wÀ-ÿ]+/, '').slice(0, 80) || 'Nova Entidade';
    const created = createEntity(targetDb.id, cleanName);
    updateNode(node.id, { type: 'entity', entityId: created.id, text: created.name });
  };

  const handleNodeMouseDown = (e: React.MouseEvent, node: WhiteboardNode) => {
    e.stopPropagation();
    if (connectMode) {
      if (!connectFromId) {
        setConnectFromId(node.id);
      } else if (connectFromId !== node.id) {
        const exists = wb.edges.some(
          (ed) => ed.fromNodeId === connectFromId && ed.toNodeId === node.id
        );
        if (!exists) {
          updateWhiteboard(wb.id, {
            edges: [...wb.edges, { id: uid('we'), fromNodeId: connectFromId, toNodeId: node.id }],
          });
        }
        setConnectFromId(null);
        setConnectMode(false);
      }
      return;
    }

    setSelectedNodeId(node.id);
    dragRef.current = {
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / zoom;
    const dy = (e.clientY - d.startY) / zoom;
    updateWhiteboard(wb.id, {
      nodes: wb.nodes.map((n) =>
        n.id === d.nodeId ? { ...n, x: Math.max(10, Math.round(d.origX + dx)), y: Math.max(10, Math.round(d.origY + dy)) } : n
      ),
    });
  };

  const handleCanvasMouseUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)]">
      {/* Header Toolbar */}
      <header
        className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <span className="text-lg">{wb.icon}</span>
          <input
            type="text"
            value={wb.name}
            onChange={(e) => updateWhiteboard(wb.id, { name: e.target.value })}
            className="font-semibold text-[15px] bg-transparent outline-none text-[var(--text-primary)] w-44"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => addNode('sticky', '#FEF3C7')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <StickyNote size={13} className="text-amber-500" />
            Sticky
          </button>
          <button
            onClick={() => addNode('card', '#D1FAE5')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Square size={13} className="text-emerald-500" />
            Card
          </button>

          <div className="relative">
            <button
              onClick={() => setEntityPickerOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <DbIcon size={13} className="text-indigo-500" />
              Inserir Entidade
            </button>
            {entityPickerOpen && (
              <div
                className="absolute right-0 top-9 z-30 w-64 max-h-64 overflow-y-auto p-1.5 rounded-xl border shadow-lg space-y-0.5"
                style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--toolbar-border)' }}
              >
                {state.entities
                  .filter((e) => !e.deletedAt)
                  .map((ent) => {
                    const db = state.databases.find((d) => d.id === ent.databaseId);
                    return (
                      <button
                        key={ent.id}
                        onClick={() => addEntityNode(ent.id)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                      >
                        <span className="truncate">{ent.name}</span>
                        <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                          {db?.name}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          <button
            onClick={() => {
              setConnectMode((c) => !c);
              setConnectFromId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium cursor-pointer ${
              connectMode
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
            }`}
            style={connectMode ? undefined : { borderColor: 'var(--border-subtle)' }}
          >
            <ArrowRight size={13} />
            {connectMode
              ? connectFromId
                ? 'Clique no destino...'
                : 'Clique na origem...'
              : 'Conectar'}
          </button>

          <div className="w-px h-5 bg-[var(--border-subtle)] mx-1" />

          <button
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(1))))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-[11.5px] text-[var(--text-muted)] w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(1))))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <ZoomIn size={14} />
          </button>

          {!isSecondary && (
            <button
              onClick={() => openInSplit({ page: 'whiteboard', id: wb.id })}
              title="Abrir no painel lateral"
              className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Columns2 size={14} />
            </button>
          )}
          <button
            onClick={() => toggleFavorite({ kind: 'whiteboard', id: wb.id })}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Star size={14} className={fav ? 'text-amber-500 fill-amber-500' : ''} />
          </button>
          <button
            onClick={async () => {
              const ok = await showConfirm({
                title: 'Excluir Whiteboard',
                message: `Deseja excluir o whiteboard "${wb.name}"?`,
                confirmLabel: 'Excluir',
                danger: true,
              });
              if (ok) deleteWhiteboard(wb.id);
            }}
            className="p-1.5 rounded hover:bg-red-500/10 hover:text-red-500 text-[var(--text-secondary)] cursor-pointer"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </header>

      {/* Selected Node Floating Action Strip */}
      {selectedNode && (
        <div
          className="px-4 py-1.5 border-b flex flex-wrap items-center gap-2 text-[12px]"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-[var(--text-muted)]">Bloco selecionado:</span>
          <div className="flex items-center gap-1">
            {STICKY_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => updateNode(selectedNode.id, { color: c })}
                className="w-4 h-4 rounded-full border border-black/20 cursor-pointer"
                style={{ background: c }}
              />
            ))}
          </div>
          {selectedNode.type !== 'entity' && state.databases.length > 0 && (
            <button
              onClick={() => convertNodeToEntity(selectedNode)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-white font-medium cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <Sparkles size={12} />
              Converter em {state.databases[0].name}
            </button>
          )}
          <button
            onClick={() => deleteNode(selectedNode.id)}
            className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded text-red-500 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 size={12} />
            Remover bloco
          </button>
        </div>
      )}

      {/* Interactive Dotted Canvas */}
      <div
        className="flex-1 overflow-auto relative select-none"
        style={{
          backgroundImage: 'radial-gradient(var(--border-strong) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        onClick={() => setSelectedNodeId(null)}
      >
        <div
          className="relative min-w-[1400px] min-h-[900px] origin-top-left"
          style={{ transform: `scale(${zoom})` }}
        >
          {/* SVG Edges */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#C86D20" />
              </marker>
            </defs>
            {wb.edges.map((edge) => {
              const from = wb.nodes.find((n) => n.id === edge.fromNodeId);
              const to = wb.nodes.find((n) => n.id === edge.toNodeId);
              if (!from || !to) return null;
              const x1 = from.x + from.width / 2;
              const y1 = from.y + from.height / 2;
              const x2 = to.x + to.width / 2;
              const y2 = to.y + to.height / 2;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              return (
                <g key={edge.id}>
                  <path
                    d={`M ${x1} ${y1} Q ${mx} ${y1} ${x2} ${y2}`}
                    fill="none"
                    stroke="#C86D20"
                    strokeWidth={2}
                    markerEnd="url(#arrow)"
                    opacity={0.85}
                  />
                  {edge.label && (
                    <text
                      x={mx}
                      y={my - 6}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--text-secondary)"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Draggable Nodes */}
          {wb.nodes.map((node) => {
            const isSelected = selectedNodeId === node.id || connectFromId === node.id;
            const liveEntity = node.entityId
              ? state.entities.find((e) => e.id === node.entityId && !e.deletedAt)
              : null;
            const liveDb = liveEntity
              ? state.databases.find((d) => d.id === liveEntity.databaseId)
              : null;

            return (
              <div
                key={node.id}
                onMouseDown={(e) => handleNodeMouseDown(e, node)}
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  minHeight: node.height,
                  background: node.color,
                }}
                className={`absolute rounded-xl p-3 shadow-md border text-[#1F1D1B] cursor-grab active:cursor-grabbing flex flex-col gap-1.5 transition-shadow ${
                  isSelected ? 'ring-2 ring-[var(--accent)] border-[var(--accent)]' : 'border-black/10'
                }`}
              >
                {node.type === 'entity' && liveEntity ? (
                  <>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-white/75"
                        style={{ color: liveDb?.color ?? '#333' }}
                      >
                        <DbIcon size={10} />
                        {liveDb?.name ?? 'Entity'}
                      </span>
                      <button
                        onClick={() => setRoute({ page: 'entity', id: liveEntity.id })}
                        title="Abrir registro"
                        className="p-1 rounded hover:bg-black/10 cursor-pointer"
                      >
                        <ExternalLink size={12} />
                      </button>
                    </div>
                    <div className="font-semibold text-[13.5px] leading-snug">{liveEntity.name}</div>
                    <div className="text-[11px] opacity-70 mt-auto">Entidade conectada ao vivo</div>
                  </>
                ) : (
                  <textarea
                    value={node.text}
                    onChange={(e) => updateNode(node.id, { text: e.target.value })}
                    onMouseDown={(e) => e.stopPropagation()}
                    rows={4}
                    className="w-full h-full bg-transparent outline-none resize-none text-[13px] font-medium leading-snug text-[#1F1D1B]"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
