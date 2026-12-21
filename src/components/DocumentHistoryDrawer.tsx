import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Diff,
  Eraser,
  Eye,
  FileEdit,
  History,
  Info,
  Loader2,
  PenLine,
  PlusCircle,
  MinusCircle,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { DocumentItem } from '../types/workspace';
import { useDialog } from '../store/DialogContext';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import {
  DailyVersionRecord,
  EditLogRecord,
  addDaysToDateKey,
  clearTodayEditLogsForDocument,
  daysUntilExpiry,
  deleteDailyVersionEverywhere,
  fetchAndMergeServerDailyVersions,
  getDailyVersionsForDocument,
  getLocalDateKey,
  getTodayEditLogsForDocument,
  runHistoryMaintenance,
  subscribeHistoryChanges,
} from '../store/historyDb';
import {
  EditLogChangeType,
  computeTextDiff,
  extractPlainBlocks,
} from '../core/history/textDiff';
import {
  flushDocumentEditCapture,
  recordDocumentRestore,
} from '../core/history/historyTracker';
import { sanitizeHtml } from '../core/security/sanitize';

interface DocumentHistoryDrawerProps {
  doc: DocumentItem;
  onClose: () => void;
  onRestoredToast?: (message: string) => void;
}

function formatDateKeyBr(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  const today = getLocalDateKey();
  const yesterday = addDaysToDateKey(today, -1);
  const br = `${d}/${m}/${y}`;
  if (dateKey === today) return `Hoje · ${br}`;
  if (dateKey === yesterday) return `Ontem · ${br}`;
  return br;
}

function formatTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatTimeExact(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getChangeMeta(type: EditLogChangeType): {
  label: string;
  color: string;
  icon: React.ReactNode;
} {
  switch (type) {
    case 'added':
      return { label: 'Adicionado', color: '#10b981', icon: <PlusCircle size={13} /> };
    case 'removed':
      return { label: 'Removido', color: '#ef4444', icon: <MinusCircle size={13} /> };
    case 'title_changed':
      return { label: 'Título alterado', color: '#3b82f6', icon: <PenLine size={13} /> };
    case 'restored':
      return { label: 'Restaurado', color: '#06b6d4', icon: <RotateCcw size={13} /> };
    default:
      return { label: 'Editado', color: 'var(--accent)', icon: <FileEdit size={13} /> };
  }
}

export const DocumentHistoryDrawer: React.FC<DocumentHistoryDrawerProps> = ({
  doc,
  onClose,
  onRestoredToast,
}) => {
  const { showConfirm } = useDialog();
  const updateDocument = useKnowledgeStore((s) => s.updateDocument);

  const [activeTab, setActiveTab] = useState<'versions' | 'logs'>('versions');
  const [versions, setVersions] = useState<DailyVersionRecord[]>([]);
  const [logs, setLogs] = useState<EditLogRecord[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [inspectMode, setInspectMode] = useState<'diff' | 'preview'>('diff');
  const [loadingLocal, setLoadingLocal] = useState(true);
  const [syncingRemote, setSyncingRemote] = useState(false);

  const loadLocalData = useCallback(async () => {
    const [localVersions, todayLogs] = await Promise.all([
      getDailyVersionsForDocument(doc.id),
      getTodayEditLogsForDocument(doc.id),
    ]);
    setVersions(localVersions);
    setLogs(todayLogs);
    setSelectedDateKey((prev) => {
      if (prev && localVersions.some((v) => v.dateKey === prev)) return prev;
      return localVersions[0]?.dateKey ?? null;
    });
  }, [doc.id]);

  // On open: flush pending 5s debounce, prune expired/previous-day entries, load local & merge server
  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      setLoadingLocal(true);
      try {
        await flushDocumentEditCapture(doc.id);
        await runHistoryMaintenance();
        if (!cancelled) {
          await loadLocalData();
        }
      } finally {
        if (!cancelled) setLoadingLocal(false);
      }

      if (!cancelled && !doc.isTutorial) {
        setSyncingRemote(true);
        try {
          const merged = await fetchAndMergeServerDailyVersions(doc.id);
          if (!cancelled) {
            setVersions(merged);
            setSelectedDateKey((prev) => {
              if (prev && merged.some((v) => v.dateKey === prev)) return prev;
              return merged[0]?.dateKey ?? null;
            });
          }
        } finally {
          if (!cancelled) setSyncingRemote(false);
        }
      }
    };
    void boot();

    const unsub = subscribeHistoryChanges((changedDocId) => {
      if (!changedDocId || changedDocId === doc.id) {
        void loadLocalData();
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelled = true;
      unsub();
      window.removeEventListener('keydown', onKey);
    };
  }, [doc.id, doc.isTutorial, loadLocalData, onClose]);

  const selectedVersion = useMemo(
    () => versions.find((v) => v.dateKey === selectedDateKey) ?? versions[0] ?? null,
    [versions, selectedDateKey]
  );

  const visualDiff = useMemo(() => {
    if (!selectedVersion) return null;
    const oldPlain = extractPlainBlocks(selectedVersion.content);
    const curPlain = extractPlainBlocks(doc.content);
    return computeTextDiff(oldPlain, curPlain, {
      titleChanged: selectedVersion.title !== doc.title,
    });
  }, [selectedVersion, doc.content, doc.title]);

  const handleRestore = async (ver: DailyVersionRecord) => {
    const [y, m, d] = ver.dateKey.split('-');
    const brDate = y && m && d ? `${d}/${m}/${y}` : ver.dateKey;
    const ok = await showConfirm({
      title: 'Restaurar versão inicial do dia',
      message: `Deseja restaurar esta nota para o estado inicial de ${brDate} (antes das edições iniciadas às ${formatTimeShort(
        ver.updatedAt
      )})? A alteração será sincronizada automaticamente.`,
      confirmLabel: 'Restaurar versão',
    });
    if (!ok) return;

    const previousDoc = { title: doc.title, content: doc.content };
    updateDocument(doc.id, {
      title: ver.title,
      content: ver.content,
    });

    await recordDocumentRestore(
      { ...doc, title: ver.title, content: ver.content },
      `Restaurado da versão inicial de ${brDate}`,
      previousDoc
    );

    onRestoredToast?.(`Nota restaurada para a versão inicial de ${brDate}!`);
    onClose();
  };

  const handleRestoreLogSnapshot = async (
    entry: EditLogRecord,
    mode: 'before' | 'after'
  ) => {
    const targetTitle =
      mode === 'before' ? entry.snapshotBeforeTitle : entry.snapshotAfterTitle;
    const targetContent =
      mode === 'before' ? entry.snapshotBeforeContent : entry.snapshotAfterContent;
    if (targetContent === undefined) return;

    const timeStr = formatTimeExact(entry.timestamp);
    const ok = await showConfirm({
      title: mode === 'before' ? 'Desfazer esta edição' : 'Restaurar este ponto do log',
      message:
        mode === 'before'
          ? `Voltar a nota exatamente para o estado anterior à edição das ${timeStr}?`
          : `Restaurar a nota exatamente para o estado logo após a edição das ${timeStr}?`,
      confirmLabel: mode === 'before' ? 'Desfazer edição' : 'Restaurar ponto',
    });
    if (!ok) return;

    const previousDoc = { title: doc.title, content: doc.content };
    const nextTitle = targetTitle ?? doc.title;
    updateDocument(doc.id, {
      title: nextTitle,
      content: targetContent,
    });

    const desc =
      mode === 'before'
        ? `Desfeita edição das ${timeStr} (restaurado estado anterior)`
        : `Restaurado estado após edição das ${timeStr}`;

    await recordDocumentRestore(
      { ...doc, title: nextTitle, content: targetContent },
      desc,
      previousDoc
    );

    onRestoredToast?.(
      mode === 'before'
        ? `Edição das ${timeStr} desfeita com sucesso!`
        : `Nota restaurada para o ponto das ${timeStr}!`
    );
    onClose();
  };

  const handleReinsertRemovedBlock = async (entry: EditLogRecord) => {
    if (!entry.removedExcerpt) return;
    const timeStr = formatTimeExact(entry.timestamp);
    const escaped = entry.removedExcerpt
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const previousDoc = { title: doc.title, content: doc.content };
    const nextContent = `${doc.content || ''}<p>${escaped}</p>`;

    updateDocument(doc.id, { content: nextContent });

    await recordDocumentRestore(
      { ...doc, content: nextContent },
      `Trecho removido às ${timeStr} reinserido na nota`,
      previousDoc
    );

    onRestoredToast?.('Trecho removido reinserido no final da nota!');
    onClose();
  };

  const handleDeleteVersion = async (ver: DailyVersionRecord) => {
    const [y, m, d] = ver.dateKey.split('-');
    const brDate = y && m && d ? `${d}/${m}/${y}` : ver.dateKey;
    const ok = await showConfirm({
      title: 'Excluir versão diária',
      message: `Excluir permanentemente a versão de ${brDate} deste dispositivo e do servidor? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir versão',
      danger: true,
    });
    if (!ok) return;

    await deleteDailyVersionEverywhere(doc.id, ver.dateKey);
    await loadLocalData();
  };

  const handleClearTodayLogs = async () => {
    if (logs.length === 0) return;
    const ok = await showConfirm({
      title: 'Limpar log de hoje',
      message: 'Deseja limpar os registros de edição de hoje desta nota? As versões diárias de 15 dias não serão afetadas.',
      confirmLabel: 'Limpar hoje',
    });
    if (!ok) return;
    await clearTodayEditLogsForDocument(doc.id);
    await loadLocalData();
  };

  const todayKey = getLocalDateKey();

  return (
    <div
      className="zurea-backdrop-enter zurea-no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex justify-end"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Histórico da nota"
        className="zurea-modal-enter w-full sm:max-w-[780px] h-full border-l flex flex-col overflow-hidden"
        style={{
          background: 'var(--bg-canvas)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {/* Drawer Header */}
        <div
          className="px-4 pb-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            paddingTop: 'calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 12px)',
            background: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <History size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                  Histórico da nota
                </h2>
                {syncingRemote && (
                  <Loader2
                    size={12}
                    className="animate-spin shrink-0"
                    style={{ color: 'var(--accent)' }}
                  />
                )}
              </div>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {doc.title || 'Sem título'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar histórico"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* 2 Tabs */}
        <div
          className="px-4 py-2 border-b flex items-center gap-1.5 shrink-0"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('versions')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-all cursor-pointer ${
              activeTab === 'versions'
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold shadow-xs border'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
            style={
              activeTab === 'versions' ? { borderColor: 'var(--border-subtle)' } : undefined
            }
          >
            <History size={13} style={activeTab === 'versions' ? { color: 'var(--accent)' } : undefined} />
            <span>Versões Diárias (15 dias)</span>
            <span
              className="text-[10.5px] px-1.5 py-0.2 rounded-md"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              {versions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-all cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold shadow-xs border'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
            style={activeTab === 'logs' ? { borderColor: 'var(--border-subtle)' } : undefined}
          >
            <Activity size={13} style={activeTab === 'logs' ? { color: 'var(--accent)' } : undefined} />
            <span>Log de Edições (Hoje)</span>
            <span
              className="text-[10.5px] px-1.5 py-0.2 rounded-md"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              {logs.length}
            </span>
          </button>
        </div>

        {doc.isTutorial && (
          <div
            className="px-4 py-2 border-b text-[11.5px] flex items-center gap-2 shrink-0 text-[var(--text-secondary)]"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            <Info size={13} style={{ color: 'var(--accent)' }} className="shrink-0" />
            <span>
              Notas do espaço <strong>Tutoriais</strong> funcionam em modo sandbox e não gravam histórico persistente.
            </span>
          </div>
        )}

        {/* TAB 1: DAILY VERSIONS (15 DAYS) */}
        {activeTab === 'versions' ? (
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
            {/* Version List */}
            <aside
              className="w-full md:w-64 max-h-52 md:max-h-none shrink-0 border-b md:border-b-0 md:border-r overflow-y-auto p-2.5 space-y-1.5"
              style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
            >
              {loadingLocal ? (
                <div className="py-10 flex flex-col items-center gap-2 text-[12px] text-[var(--text-muted)]">
                  <Loader2 size={18} className="animate-spin" style={{ color: 'var(--accent)' }} />
                  <span>Carregando versões...</span>
                </div>
              ) : versions.length === 0 ? (
                <div className="px-3 py-8 text-center space-y-1.5">
                  <History size={20} className="mx-auto text-[var(--text-muted)] opacity-60" />
                  <div className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                    Nenhuma versão diária ainda
                  </div>
                  <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
                    Ao começar a editar hoje, o estado original antes da 1ª edição do dia é salvo automaticamente (1 por dia, retido por 15 dias).
                  </p>
                </div>
              ) : (
                versions.map((ver) => {
                  const active = selectedVersion?.dateKey === ver.dateKey;
                  const remaining = daysUntilExpiry(ver.dateKey, todayKey);
                  return (
                    <button
                      key={ver.id}
                      type="button"
                      onClick={() => setSelectedDateKey(ver.dateKey)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] border-[var(--accent)]/30'
                          : 'border-transparent hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="text-[12.5px] font-semibold truncate">
                        {formatDateKeyBr(ver.dateKey)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)] flex items-center justify-between gap-1">
                        <span>estado inicial · {formatTimeShort(ver.updatedAt)}</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-1 text-[10.5px]">
                        <span
                          className="px-1.5 py-0.5 rounded-md text-[var(--text-secondary)]"
                          style={{ background: 'var(--bg-subtle)' }}
                        >
                          {ver.wordCount} {ver.wordCount === 1 ? 'palavra' : 'palavras'}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {remaining === 0
                            ? 'expira hoje'
                            : remaining === 1
                              ? 'expira em 1 dia'
                              : `expira em ${remaining} dias`}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </aside>

            {/* Inspection Area */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
              {selectedVersion ? (
                <>
                  {/* Version Action Bar */}
                  <div
                    className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                        {selectedVersion.title || 'Sem título'}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatDateKeyBr(selectedVersion.dateKey)} · antes das edições das{' '}
                        {formatTimeShort(selectedVersion.updatedAt)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <div
                        className="inline-flex p-0.5 rounded-lg border text-[11.5px]"
                        style={{
                          background: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setInspectMode('diff')}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer transition-colors ${
                            inspectMode === 'diff'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          <Diff size={12} />
                          Comparar (Diff)
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectMode('preview')}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer transition-colors ${
                            inspectMode === 'preview'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          <Eye size={12} />
                          Visualizar texto
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteVersion(selectedVersion)}
                        title="Excluir versão"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRestore(selectedVersion)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                        style={{
                          background: 'var(--accent)',
                          color: 'var(--accent-foreground, #ffffff)',
                        }}
                      >
                        <RotateCcw size={12.5} />
                        Restaurar versão
                      </button>
                    </div>
                  </div>

                  {/* Diff or Preview Body */}
                  <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4">
                    {inspectMode === 'diff' && visualDiff ? (
                      <div className="space-y-3">
                        <div
                          className="px-3 py-2 rounded-xl border text-[11.5px] text-[var(--text-secondary)] flex flex-wrap items-center justify-between gap-2"
                          style={{
                            background: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <span>
                            Comparação entre <strong>esta versão</strong> e a <strong>nota atual</strong>
                          </span>
                          <span className="font-mono text-[11px] font-semibold flex items-center gap-2">
                            <span className="text-emerald-500">+{visualDiff.charsAdded}</span>
                            <span className="text-rose-500">-{visualDiff.charsRemoved}</span>
                          </span>
                        </div>

                        {selectedVersion.title !== doc.title && (
                          <div
                            className="px-3 py-2 rounded-xl border text-[12px] space-y-1"
                            style={{
                              background: 'var(--bg-elevated)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              Título alterado
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-600 dark:text-rose-300 line-through">
                                {selectedVersion.title || 'Sem título'}
                              </span>
                              <span className="text-[var(--text-muted)]">→</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium">
                                {doc.title || 'Sem título'}
                              </span>
                            </div>
                          </div>
                        )}

                        {visualDiff.charsAdded === 0 &&
                        visualDiff.charsRemoved === 0 &&
                        selectedVersion.title === doc.title ? (
                          <div className="py-10 text-center text-[13px] text-[var(--text-muted)]">
                            Esta versão é idêntica ao conteúdo atual da nota.
                          </div>
                        ) : (
                          <div
                            className="p-3.5 rounded-xl border text-[13.5px] leading-relaxed whitespace-pre-wrap break-words"
                            style={{
                              background: 'var(--bg-elevated)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {visualDiff.segments.map((seg, i) => {
                              if (seg.type === 'added') {
                                return (
                                  <span
                                    key={i}
                                    className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 rounded px-0.5"
                                  >
                                    {seg.value}
                                  </span>
                                );
                              }
                              if (seg.type === 'removed') {
                                return (
                                  <span
                                    key={i}
                                    className="bg-rose-500/15 text-rose-700 dark:text-rose-300 line-through rounded px-0.5"
                                  >
                                    {seg.value}
                                  </span>
                                );
                              }
                              return (
                                <span key={i} className="text-[var(--text-secondary)]">
                                  {seg.value}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div
                        className="zurea-editor max-w-2xl mx-auto"
                        style={{ paddingLeft: 0 }}
                        dangerouslySetInnerHTML={{
                          __html: sanitizeHtml(
                            selectedVersion.content || '<p>Página vazia.</p>'
                          ),
                        }}
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-6 text-center text-[13px] text-[var(--text-muted)]">
                  Selecione um dia à esquerda para comparar alterações ou restaurar.
                </div>
              )}
            </div>
          </div>
        ) : (
          /* TAB 2: EDIT LOG (TODAY ONLY — WIPED AT MIDNIGHT) */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div
              className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)]">
                <Clock size={12.5} style={{ color: 'var(--accent)' }} className="shrink-0" />
                <span>
                  Mostrando edições de hoje · apagado automaticamente na virada do dia
                </span>
              </div>
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearTodayLogs}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  <Eraser size={12} />
                  Limpar hoje
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4">
              {logs.length === 0 ? (
                <div className="py-14 text-center space-y-2 max-w-xs mx-auto">
                  <Activity size={24} className="mx-auto text-[var(--text-muted)] opacity-55" />
                  <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    Nenhuma edição registrada hoje
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                    Sempre que você editar esta nota, cada bloco de alteração aparece aqui com o trecho exato modificado.
                  </p>
                </div>
              ) : (
                <div className="relative pl-5 space-y-3">
                  <div
                    className="absolute left-[9px] top-2 bottom-2 w-px"
                    style={{ background: 'var(--border-subtle)' }}
                  />
                  {logs.map((entry) => {
                    const meta = getChangeMeta(entry.changeType);
                    return (
                      <div
                        key={entry.id}
                        className="relative rounded-xl border p-3 space-y-2"
                        style={{
                          background: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span
                          className="absolute -left-[18px] top-4 w-2.5 h-2.5 rounded-full"
                          style={{
                            background: meta.color,
                            boxShadow: '0 0 0 3px var(--bg-canvas)',
                          }}
                        />

                        {/* Entry Top Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold"
                              style={{ background: 'var(--bg-subtle)', color: meta.color }}
                            >
                              {meta.icon}
                              {meta.label}
                            </span>
                            {(entry.charsAdded > 0 || entry.charsRemoved > 0) && (
                              <span className="font-mono text-[11px] font-semibold flex items-center gap-1.5">
                                {entry.charsAdded > 0 && (
                                  <span className="text-emerald-500">+{entry.charsAdded}</span>
                                )}
                                {entry.charsRemoved > 0 && (
                                  <span className="text-rose-500">-{entry.charsRemoved}</span>
                                )}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {formatTimeExact(entry.timestamp)}
                          </span>
                        </div>

                        {/* Title Change */}
                        {entry.titleBefore !== undefined && entry.titleAfter !== undefined && (
                          <div className="text-[12px] text-[var(--text-secondary)] flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[var(--text-muted)]">Título:</span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-600 dark:text-rose-300 line-through">
                              &quot;{entry.titleBefore || 'Sem título'}&quot;
                            </span>
                            <span className="text-[var(--text-muted)]">→</span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium">
                              &quot;{entry.titleAfter || 'Sem título'}&quot;
                            </span>
                          </div>
                        )}

                        {/* Edited Excerpts */}
                        {entry.removedExcerpt && (
                          <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[12px] text-rose-700 dark:text-rose-300 line-through break-words">
                            <span className="font-mono font-bold mr-1.5 no-underline inline-block">
                              −
                            </span>
                            {entry.removedExcerpt}
                          </div>
                        )}

                        {entry.addedExcerpt && (
                          <div
                            className={`px-2.5 py-1.5 rounded-lg border text-[12px] break-words ${
                              entry.changeType === 'restored'
                                ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {entry.changeType !== 'restored' && (
                              <span className="font-mono font-bold mr-1.5">+</span>
                            )}
                            {entry.addedExcerpt}
                          </div>
                        )}

                        {/* Restore Actions per Edit Log Entry */}
                        {(entry.snapshotBeforeContent !== undefined ||
                          entry.snapshotAfterContent !== undefined ||
                          (entry.removedExcerpt && entry.changeType !== 'restored')) && (
                          <div
                            className="pt-1.5 border-t flex flex-wrap items-center gap-1.5"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            {entry.snapshotBeforeContent !== undefined && (
                              <button
                                type="button"
                                onClick={() => handleRestoreLogSnapshot(entry, 'before')}
                                title="Voltar a nota exatamente para antes desta edição"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer transition-colors"
                                style={{
                                  background: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-subtle)',
                                }}
                              >
                                <RotateCcw size={11} style={{ color: 'var(--accent)' }} />
                                Restaurar antes
                              </button>
                            )}
                            {entry.snapshotAfterContent !== undefined && (
                              <button
                                type="button"
                                onClick={() => handleRestoreLogSnapshot(entry, 'after')}
                                title="Restaurar a nota para o estado logo após esta edição"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                                style={{
                                  background: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-subtle)',
                                }}
                              >
                                <History size={11} />
                                Restaurar após
                              </button>
                            )}
                            {entry.removedExcerpt && entry.changeType !== 'restored' && (
                              <button
                                type="button"
                                onClick={() => handleReinsertRemovedBlock(entry)}
                                title="Reinserir o trecho removido no final da nota atual sem perder edições posteriores"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 cursor-pointer transition-colors"
                                style={{
                                  background: 'var(--bg-canvas)',
                                  borderColor: 'rgba(16, 185, 129, 0.3)',
                                }}
                              >
                                <PlusCircle size={11} />
                                Reinserir trecho
                              </button>
                            )}
                          </div>
                        )}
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
