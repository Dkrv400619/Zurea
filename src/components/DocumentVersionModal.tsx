import React, { useMemo, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  Clock,
  Diff,
  Eye,
  FileEdit,
  History,
  Image as ImageIcon,
  PenLine,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocumentEditLogAction,
  DocumentItem,
  DocumentVersion,
} from '../types/workspace';
import { sanitizeHtml } from '../core/security/sanitize';
import { stripHtml } from '../utils/backlinks';

interface DocumentVersionModalProps {
  doc: DocumentItem;
  onClose: () => void;
  onSaveVersion: (label?: string) => void;
  onRestoreVersion: (version: DocumentVersion) => Promise<void> | void;
  onDeleteVersion: (versionId: string) => void;
}

interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
}

/** Splits HTML content into readable plain-text paragraphs/lines for diffing */
function htmlToLines(html: string): string[] {
  if (!html) return [];
  const withBreaks = html
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr|summary)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
  return withBreaks
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** Lightweight LCS line diff (capped to keep UI instant even on large docs) */
function computeLineDiff(oldLines: string[], newLines: string[]): DiffLine[] {
  const MAX_LINES = 260;
  const a = oldLines.slice(0, MAX_LINES);
  const b = newLines.slice(0, MAX_LINES);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      out.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) {
    out.push({ type: 'removed', text: a[i++] });
  }
  while (j < n) {
    out.push({ type: 'added', text: b[j++] });
  }
  return out;
}

function countWords(html: string): number {
  return stripHtml(html).split(/\s+/).filter(Boolean).length;
}

function getActionMeta(action: DocumentEditLogAction): {
  label: string;
  color: string;
  icon: React.ReactNode;
} {
  switch (action) {
    case 'created':
      return { label: 'Criação', color: '#10b981', icon: <Sparkles size={13} /> };
    case 'edited':
      return { label: 'Edição', color: 'var(--accent)', icon: <FileEdit size={13} /> };
    case 'renamed':
      return { label: 'Título', color: '#3b82f6', icon: <PenLine size={13} /> };
    case 'properties':
      return { label: 'Propriedades', color: '#8b5cf6', icon: <SlidersHorizontal size={13} /> };
    case 'cover':
      return { label: 'Capa', color: '#ec4899', icon: <ImageIcon size={13} /> };
    case 'snapshot':
      return { label: 'Snapshot', color: '#f59e0b', icon: <BookmarkPlus size={13} /> };
    case 'restored':
      return { label: 'Restauração', color: '#06b6d4', icon: <RotateCcw size={13} /> };
  }
}

export const DocumentVersionModal: React.FC<DocumentVersionModalProps> = ({
  doc,
  onClose,
  onSaveVersion,
  onRestoreVersion,
  onDeleteVersion,
}) => {
  const versions = doc.versions ?? [];
  const editLog = doc.editLog ?? [];

  const [activeTab, setActiveTab] = useState<'versions' | 'log'>('versions');
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    versions[0]?.id ?? null
  );
  const [viewMode, setViewMode] = useState<'preview' | 'diff'>('preview');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'edited' | 'versions' | 'meta'>('all');

  const activeVer =
    versions.find((v) => v.id === selectedVersionId) ?? versions[0] ?? null;

  const diffResult = useMemo(() => {
    if (!activeVer) return { lines: [] as DiffLine[], added: 0, removed: 0 };
    const oldLines = htmlToLines(activeVer.content);
    const curLines = htmlToLines(doc.content);
    const lines = computeLineDiff(oldLines, curLines);
    let added = 0;
    let removed = 0;
    for (const l of lines) {
      if (l.type === 'added') added++;
      if (l.type === 'removed') removed++;
    }
    return { lines, added, removed };
  }, [activeVer, doc.content]);

  const filteredLog = useMemo(() => {
    if (logFilter === 'all') return editLog;
    if (logFilter === 'edited') return editLog.filter((e) => e.action === 'edited');
    if (logFilter === 'versions') {
      return editLog.filter((e) => e.action === 'snapshot' || e.action === 'restored');
    }
    return editLog.filter(
      (e) => e.action === 'renamed' || e.action === 'properties' || e.action === 'cover' || e.action === 'created'
    );
  }, [editLog, logFilter]);

  return (
    <div
      className="zurea-backdrop-enter fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="zurea-modal-enter w-full max-w-4xl h-[84vh] rounded-2xl border overflow-hidden flex flex-col"
        style={{
          background: 'var(--bg-canvas)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <History size={15} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                Log de Edição & Versões
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {doc.title || 'Sem título'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Tab Switcher */}
            <div
              className="inline-flex p-0.5 rounded-xl border text-[12px]"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setActiveTab('versions')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  activeTab === 'versions'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <History size={12.5} />
                Versões
                <span className="text-[10.5px] opacity-70">({versions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('log')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  activeTab === 'log'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Activity size={12.5} />
                Log de Edições
                <span className="text-[10.5px] opacity-70">({editLog.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar histórico"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* TAB 1: VERSIONS & DIFF */}
        {activeTab === 'versions' ? (
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
            {/* Left Sidebar: Save Snapshot + List */}
            <aside
              className="w-full md:w-72 max-h-56 md:max-h-none shrink-0 border-b md:border-b-0 md:border-r flex flex-col overflow-hidden"
              style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
            >
              {/* Manual Snapshot Creator */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveVersion(snapshotLabel);
                  setSnapshotLabel('');
                }}
                className="p-2.5 border-b space-y-1.5 shrink-0"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <input
                  type="text"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder="Nome da versão (opcional)..."
                  className="w-full px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                  style={{
                    background: 'var(--accent)',
                    color: 'var(--accent-foreground, #ffffff)',
                  }}
                >
                  <BookmarkPlus size={13} />
                  Salvar versão agora
                </button>
              </form>

              {/* Version Items */}
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Snapshots ({versions.length}/15)
                </div>
                {versions.length === 0 ? (
                  <div className="px-3 py-8 text-center text-[12px] text-[var(--text-muted)] leading-relaxed">
                    Nenhuma versão salva ainda. Edite a nota ou salve um ponto de restauração acima.
                  </div>
                ) : (
                  versions.map((ver, idx) => {
                    const isSelected = activeVer?.id === ver.id;
                    const words = countWords(ver.content);
                    const prevVer = versions[idx + 1];
                    const delta = prevVer ? words - countWords(prevVer.content) : null;
                    const dt = new Date(ver.savedAt);
                    const dateLabel = dt.toLocaleDateString('pt-BR', {
                      day: '2-digit',
                      month: 'short',
                    });
                    const timeLabel = dt.toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <button
                        key={ver.id}
                        type="button"
                        onClick={() => setSelectedVersionId(ver.id)}
                        className={`w-full text-left px-2.5 py-2 rounded-xl transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-[var(--bg-active)] text-[var(--text-active)] border-[var(--accent)]/25'
                            : 'border-transparent hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[12px] font-semibold">
                          <span>{dateLabel}</span>
                          <span className="text-[11px] font-normal opacity-75">{timeLabel}</span>
                        </div>
                        <div className="flex items-center justify-between gap-1.5 mt-1 text-[11px]">
                          <span
                            className={`truncate px-1.5 py-0.2 rounded-md text-[10px] font-medium ${
                              ver.manual
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                            }`}
                          >
                            {ver.manual ? ver.label || 'Manual' : 'Diária'}
                          </span>
                          <span className="shrink-0 flex items-center gap-1 text-[var(--text-muted)]">
                            <span>{words} pal.</span>
                            {delta !== null && delta !== 0 && (
                              <span
                                className={`font-semibold ${
                                  delta > 0 ? 'text-emerald-500' : 'text-rose-500'
                                }`}
                              >
                                {delta > 0 ? `+${delta}` : delta}
                              </span>
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right Pane: Preview or Diff */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
              {activeVer ? (
                <>
                  <div
                    className="px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[15px] text-[var(--text-primary)] truncate">
                        {activeVer.title || 'Sem título'}
                      </div>
                      <div className="text-[11.5px] text-[var(--text-muted)] flex items-center gap-2">
                        <span>{new Date(activeVer.savedAt).toLocaleString('pt-BR')}</span>
                        {viewMode === 'diff' && (
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <span className="text-emerald-500">+{diffResult.added}</span>
                            <span className="text-rose-500">-{diffResult.removed}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Preview vs Diff toggle */}
                      <div
                        className="inline-flex p-0.5 rounded-lg border text-[11.5px]"
                        style={{
                          background: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setViewMode('preview')}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer transition-colors ${
                            viewMode === 'preview'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          <Eye size={12} />
                          Visualizar
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('diff')}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer transition-colors ${
                            viewMode === 'diff'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          <Diff size={12} />
                          Comparar
                        </button>
                      </div>

                      {activeVer.manual && (
                        <button
                          type="button"
                          onClick={() => onDeleteVersion(activeVer.id)}
                          title="Excluir snapshot manual"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onRestoreVersion(activeVer)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                        style={{
                          background: 'var(--accent)',
                          color: 'var(--accent-foreground, #ffffff)',
                        }}
                      >
                        <RotateCcw size={12.5} />
                        Restaurar
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
                    {viewMode === 'preview' ? (
                      <div
                        className="zurea-editor max-w-2xl mx-auto"
                        style={{ paddingLeft: 0 }}
                        dangerouslySetInnerHTML={{
                          __html: sanitizeHtml(activeVer.content || '<p>Página vazia.</p>'),
                        }}
                      />
                    ) : (
                      <div className="max-w-2xl mx-auto space-y-2">
                        <div
                          className="px-3 py-2 rounded-xl border text-[11.5px] text-[var(--text-secondary)] flex items-center justify-between gap-2"
                          style={{
                            background: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <span>
                            Comparando <strong>esta versão</strong> com o <strong>conteúdo atual</strong> da nota:
                          </span>
                          <span className="shrink-0 font-mono text-[11px]">
                            <span className="text-emerald-500">+{diffResult.added}</span> /{' '}
                            <span className="text-rose-500">-{diffResult.removed}</span>
                          </span>
                        </div>
                        {diffResult.added === 0 && diffResult.removed === 0 ? (
                          <div className="py-10 text-center text-[13px] text-[var(--text-muted)]">
                            Nenhuma diferença de texto entre esta versão e o documento atual.
                          </div>
                        ) : (
                          <div className="space-y-1 font-sans text-[13px] leading-relaxed">
                            {diffResult.lines.map((line, i) => (
                              <div
                                key={i}
                                className={`px-3 py-1.5 rounded-lg border ${
                                  line.type === 'added'
                                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                    : line.type === 'removed'
                                      ? 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300 line-through opacity-85'
                                      : 'border-transparent text-[var(--text-secondary)]'
                                }`}
                              >
                                <span className="inline-block w-4 font-mono font-bold opacity-70 select-none">
                                  {line.type === 'added' ? '+' : line.type === 'removed' ? '−' : ' '}
                                </span>
                                {line.text}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--text-muted)] p-6 text-center">
                  Selecione uma versão à esquerda para visualizar ou comparar alterações.
                </div>
              )}
            </div>
          </div>
        ) : (
          /* TAB 2: STRUCTURED EDIT LOG TIMELINE */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div
              className="px-4 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tudo' },
                    { id: 'edited', label: 'Texto' },
                    { id: 'versions', label: 'Versões' },
                    { id: 'meta', label: 'Título / Capa / Props' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLogFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                      logFilter === f.id
                        ? 'bg-[var(--accent-soft)] text-[var(--text-active)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                Últimos {editLog.length} registros (máx. 40)
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
              {filteredLog.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Clock size={22} className="mx-auto text-[var(--text-muted)] opacity-60" />
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Nenhum registro de edição encontrado para este filtro.
                  </p>
                  <p className="text-[11.5px] text-[var(--text-muted)] opacity-80">
                    Edições de texto, renomeações, capa, propriedades e snapshots são registrados automaticamente aqui.
                  </p>
                </div>
              ) : (
                <div className="max-w-2xl mx-auto relative pl-5 space-y-2.5">
                  <div
                    className="absolute left-[9px] top-2 bottom-2 w-px"
                    style={{ background: 'var(--border-subtle)' }}
                  />
                  {filteredLog.map((entry) => {
                    const meta = getActionMeta(entry.action);
                    const dt = new Date(entry.timestamp);
                    return (
                      <div
                        key={entry.id}
                        className="relative flex items-start gap-3 p-3 rounded-xl border transition-colors hover:bg-[var(--bg-subtle)]/50"
                        style={{
                          background: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span
                          className="absolute -left-[18px] top-4 w-2.5 h-2.5 rounded-full ring-4"
                          style={{
                            background: meta.color,
                            boxShadow: '0 0 0 3px var(--bg-canvas)',
                          }}
                        />
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            background: 'var(--bg-subtle)',
                            color: meta.color,
                          }}
                        >
                          {meta.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="text-[13px] font-medium text-[var(--text-primary)]">
                              {entry.summary}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                              {dt.toLocaleDateString('pt-BR', {
                                day: '2-digit',
                                month: 'short',
                              })}{' '}
                              às{' '}
                              {dt.toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span
                              className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md text-[var(--text-secondary)]"
                              style={{ background: 'var(--bg-subtle)' }}
                            >
                              {meta.label}
                            </span>
                            {typeof entry.wordDelta === 'number' && entry.wordDelta !== 0 && (
                              <span
                                className={`text-[10.5px] font-semibold ${
                                  entry.wordDelta > 0 ? 'text-emerald-500' : 'text-rose-500'
                                }`}
                              >
                                {entry.wordDelta > 0
                                  ? `+${entry.wordDelta} palavras`
                                  : `${entry.wordDelta} palavras`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
