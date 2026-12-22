import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Link2,
  List,
  ListOrdered,
  MessageSquare,
  Palette,
  Quote,
  RefreshCw,
  Search,
  SquareCheck,
  SquarePen,
  Trash2,
  Type,
  CopyPlus,
  Sparkles,
} from 'lucide-react';
import { ColorSwatch } from '../../types/workspace';

export interface BlockActionMenuProps {
  top: number;
  left: number;
  nodeType: string;
  isHeadingCollapsed?: boolean;
  textColors: ColorSwatch[];
  highlightColors: ColorSwatch[];
  onClose: () => void;
  onTurnInto: (
    target:
      | 'paragraph'
      | 'h1'
      | 'h2'
      | 'h3'
      | 'h4'
      | 'bulletList'
      | 'orderedList'
      | 'taskList'
      | 'blockquote'
      | 'callout'
      | 'codeBlock'
      | 'toggleBlock'
  ) => void;
  onCreateEntity: () => void;
  onSetTextColor: (color: string | null) => void;
  onSetHighlightColor: (color: string | null) => void;
  onSetTextAlign?: (align: 'left' | 'center' | 'right') => void;
  onToggleHeadingCollapse?: () => void;
  onToggleTaskDone?: () => void;
  onMoveBlock: (dir: 'up' | 'down') => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onCopyLink: () => void;
  onComment: () => void;
  onDelete: () => void;
}

export const BlockActionMenu: React.FC<BlockActionMenuProps> = ({
  top,
  left,
  nodeType,
  isHeadingCollapsed,
  textColors,
  highlightColors,
  onClose,
  onTurnInto,
  onCreateEntity,
  onSetTextColor,
  onSetHighlightColor,
  onSetTextAlign,
  onToggleHeadingCollapse,
  onToggleTaskDone,
  onMoveBlock,
  onDuplicate,
  onCopy,
  onCopyLink,
  onComment,
  onDelete,
}) => {
  const [query, setQuery] = useState('');
  const [subMenu, setSubMenu] = useState<'turn' | 'color' | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const matches = (label: string, extra = '') =>
    !q || label.toLowerCase().includes(q) || extra.toLowerCase().includes(q);

  const turnOptions = useMemo(
    () => [
      { id: 'paragraph' as const, label: 'Texto normal (P)', icon: <Type size={14} /> },
      { id: 'h1' as const, label: 'Título 1 (H1)', icon: <Heading1 size={14} /> },
      { id: 'h2' as const, label: 'Título 2 (H2)', icon: <Heading2 size={14} /> },
      { id: 'h3' as const, label: 'Título 3 (H3)', icon: <Heading3 size={14} /> },
      { id: 'h4' as const, label: 'Título 4 (H4)', icon: <Heading4 size={14} /> },
      { id: 'bulletList' as const, label: 'Lista com marcadores', icon: <List size={14} /> },
      { id: 'orderedList' as const, label: 'Lista numerada', icon: <ListOrdered size={14} /> },
      { id: 'taskList' as const, label: 'Checklist', icon: <SquareCheck size={14} /> },
      { id: 'blockquote' as const, label: 'Citação', icon: <Quote size={14} /> },
      { id: 'callout' as const, label: 'Callout', icon: <Sparkles size={14} /> },
      { id: 'codeBlock' as const, label: 'Bloco de código', icon: <FileCode2 size={14} /> },
      { id: 'toggleBlock' as const, label: 'Bloco expansível', icon: <ChevronRight size={14} /> },
    ],
    []
  );

  // Clamp position inside viewport nicely
  const clampedTop = Math.max(8, Math.min(top, window.innerHeight - 440));
  const clampedLeft = Math.max(8, Math.min(left, window.innerWidth - 260));

  return (
    <div
      ref={menuRef}
      className="fixed z-50 w-60 rounded-xl border py-1.5 select-none"
      style={{
        top: clampedTop,
        left: clampedLeft,
        background: 'var(--toolbar-bg)',
        borderColor: 'var(--toolbar-border)',
        boxShadow: 'var(--shadow-float)',
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Search actions */}
      <div className="px-2 pb-1.5 mb-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[12.5px]"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={13} className="text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pesquisar ações..."
            className="w-full bg-transparent outline-none text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      <div className="px-1.5 space-y-0.5 text-[13px]">
        {/* Turn into */}
        {matches('Transformar em', 'turn into heading titulo lista alinhamento alinhar esquerda centro direita') && (
          <div
            className="relative"
            onMouseEnter={() => setSubMenu('turn')}
            onMouseLeave={() => setSubMenu((s) => (s === 'turn' ? null : s))}
          >
            <button
              type="button"
              onClick={() => setSubMenu((s) => (s === 'turn' ? null : 'turn'))}
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <RefreshCw size={14} className="text-[var(--text-secondary)]" />
                <span>Transformar em</span>
              </span>
              <ChevronRight size={13} className="text-[var(--text-muted)]" />
            </button>

            {subMenu === 'turn' && (
              <div
                className={`absolute top-0 w-56 rounded-xl border p-1.5 z-50 space-y-0.5 ${
                  clampedLeft + 240 + 230 > window.innerWidth ? 'right-full mr-1' : 'left-full ml-1'
                }`}
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                {onSetTextAlign && (
                  <div
                    className="pb-1.5 mb-1 border-b"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Alinhamento
                    </div>
                    <div className="grid grid-cols-3 gap-1 px-1">
                      {(
                        [
                          { id: 'left' as const, label: 'Esquerda', icon: <AlignLeft size={14} /> },
                          { id: 'center' as const, label: 'Centro', icon: <AlignCenter size={14} /> },
                          { id: 'right' as const, label: 'Direita', icon: <AlignRight size={14} /> },
                        ]
                      ).map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => {
                            onSetTextAlign(al.id);
                            onClose();
                          }}
                          title={`Alinhar à ${al.label.toLowerCase()}`}
                          className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <span className="text-[var(--text-secondary)]">{al.icon}</span>
                          <span>{al.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {turnOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onTurnInto(opt.id);
                      onClose();
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                  >
                    <span className="text-[var(--text-secondary)]">{opt.icon}</span>
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Create entity */}
        {matches('Criar entidade', 'create entity task tarefa banco') && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateEntity();
            }}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <SquarePen size={14} className="text-[var(--text-secondary)]" />
            <span>Criar entidade</span>
          </button>
        )}

        {/* Color */}
        {matches('Cor', 'color destaque fundo texto') && (
          <div
            className="relative"
            onMouseEnter={() => setSubMenu('color')}
            onMouseLeave={() => setSubMenu((s) => (s === 'color' ? null : s))}
          >
            <button
              type="button"
              onClick={() => setSubMenu((s) => (s === 'color' ? null : 'color'))}
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Palette size={14} className="text-[var(--text-secondary)]" />
                <span>Cor</span>
              </span>
              <ChevronRight size={13} className="text-[var(--text-muted)]" />
            </button>

            {subMenu === 'color' && (
              <div
                className="absolute left-full top-0 ml-1 w-56 rounded-xl border p-2.5 z-50 space-y-2.5"
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Cor do texto
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      title="Padrão"
                      onClick={() => {
                        onSetTextColor(null);
                        onClose();
                      }}
                      className="w-7 h-7 rounded-md border flex items-center justify-center text-[11px] font-bold text-[var(--text-primary)] hover:scale-105 cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      A
                    </button>
                    {textColors.map((tc) => (
                      <button
                        key={tc.id}
                        type="button"
                        title={tc.name}
                        onClick={() => {
                          onSetTextColor(tc.color);
                          onClose();
                        }}
                        className="w-7 h-7 rounded-md border flex items-center justify-center text-[12px] font-bold hover:scale-105 cursor-pointer"
                        style={{
                          color: tc.color,
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-canvas)',
                        }}
                      >
                        A
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Cor de destaque
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      title="Sem destaque"
                      onClick={() => {
                        onSetHighlightColor(null);
                        onClose();
                      }}
                      className="w-7 h-7 rounded-md border flex items-center justify-center text-[11px] text-[var(--text-muted)] hover:scale-105 cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      ✕
                    </button>
                    {highlightColors.map((hl) => (
                      <button
                        key={hl.id}
                        type="button"
                        title={hl.name}
                        onClick={() => {
                          onSetHighlightColor(hl.color);
                          onClose();
                        }}
                        className="w-7 h-7 rounded-md border border-black/15 hover:scale-105 cursor-pointer"
                        style={{ background: hl.color }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Heading Collapse / Expand */}
        {nodeType === 'heading' &&
          onToggleHeadingCollapse &&
          matches(isHeadingCollapsed ? 'Expandir' : 'Recolher', 'expand collapse section') && (
            <button
              type="button"
              onClick={() => {
                onToggleHeadingCollapse();
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <ChevronsUpDown size={14} className="text-[var(--text-secondary)]" />
              <span>{isHeadingCollapsed ? 'Expandir' : 'Recolher'}</span>
            </button>
          )}

        {/* Task List: Mark as done */}
        {nodeType === 'taskList' &&
          onToggleTaskDone &&
          matches('Marcar como concluído', 'mark as done check') && (
            <button
              type="button"
              onClick={() => {
                onToggleTaskDone();
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Check size={14} className="text-[var(--text-secondary)]" />
              <span>Marcar como concluído</span>
            </button>
          )}

        {/* Move Up / Down */}
        {matches('Mover para cima', 'move up subir') && (
          <button
            type="button"
            onClick={() => {
              onMoveBlock('up');
              onClose();
            }}
            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <ArrowUp size={14} className="text-[var(--text-secondary)]" />
              <span>Mover para cima</span>
            </span>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">Alt+↑</span>
          </button>
        )}

        {matches('Mover para baixo', 'move down descer') && (
          <button
            type="button"
            onClick={() => {
              onMoveBlock('down');
              onClose();
            }}
            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <ArrowDown size={14} className="text-[var(--text-secondary)]" />
              <span>Mover para baixo</span>
            </span>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">Alt+↓</span>
          </button>
        )}

        <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

        {/* Duplicate */}
        {matches('Duplicar', 'duplicate clone') && (
          <button
            type="button"
            onClick={() => {
              onDuplicate();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <CopyPlus size={14} className="text-[var(--text-secondary)]" />
            <span>Duplicar</span>
          </button>
        )}

        {/* Copy */}
        {matches('Copiar', 'copy') && (
          <button
            type="button"
            onClick={() => {
              onCopy();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy size={14} className="text-[var(--text-secondary)]" />
            <span>Copiar</span>
          </button>
        )}

        {/* Copy link to block */}
        {matches('Copiar link do bloco', 'copy link to block') && (
          <button
            type="button"
            onClick={() => {
              onCopyLink();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Link2 size={14} className="text-[var(--text-secondary)]" />
            <span>Copiar link do bloco</span>
          </button>
        )}

        <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

        {/* Comment */}
        {matches('Comentar', 'comment nota anotacao') && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onComment();
            }}
            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare size={14} className="text-[var(--text-secondary)]" />
              <span>Comentar</span>
            </span>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">Ctrl+Alt+M</span>
          </button>
        )}

        <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

        {/* Delete */}
        {matches('Excluir', 'delete apagar remover') && (
          <button
            type="button"
            onClick={() => {
              onDelete();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 size={14} />
            <span>Excluir</span>
          </button>
        )}
      </div>
    </div>
  );
};
