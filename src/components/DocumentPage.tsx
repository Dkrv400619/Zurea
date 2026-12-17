import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Star,
  Trash2,
  Maximize2,
  Lock,
  FileText,
  Database as DbIcon,
  Kanban,
  Table2,
  Clock,
  Columns2,
  Download,
  Upload,
  ListTree,
  Link2,
  FilePlus2,
  Workflow,
  Image as ImageIcon,
  LayoutGrid,
  History,
  RotateCcw,
  BookmarkPlus,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Copy,
  X,
  Type,
  Smile,
  MoveVertical,
  Sparkles,
  Printer,
  FileCode2,
  ClipboardCopy,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import {
  getLocalDateStr,
  shiftDateStr,
  useKnowledgeStore,
} from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useDialog } from '../store/DialogContext';
import { RichTextEditor } from './RichTextEditor';
import { MermaidPanel } from './MermaidPanel';
import { formatRelativeDate } from '../utils/id';
import { getBacklinksForTitle, stripHtml } from '../utils/backlinks';
import {
  buildRichHtmlForClipboard,
  sanitizeFileName,
  serializeDocumentToMarkdown,
} from '../core/export/markdownSerializer';
import { sanitizeHtml } from '../core/security/sanitize';
import { CoverPickerPopover, IconPickerPopover } from './NotionMediaPickers';
import { DocumentPropertiesPanel, InheritablePropertySource } from './DocumentPropertiesPanel';
import {
  AppearanceFontFamily,
  DocumentCover,
  PageWidthMode,
  Space,
  WorkspaceState,
} from '../types/workspace';
import {
  EDITORIAL_COVERS,
  getEditorFontMetrics,
  getFontFamilyStack,
  getPageWidthMax,
  resolveAppearance,
} from '../utils/appearance';

const EMOJI_CHOICES = ['🚀', '📄', '📝', '📖', '💡', '🎯', '📌', '⚡', '🧠', '📋', '🔥', '✅'];

export const DocumentPage: React.FC<{ documentId: string; isSecondary?: boolean }> = ({
  documentId,
  isSecondary,
}) => {
  const setRoute = useNavigationStore((s) => s.setRoute);
  const openInSplit = useNavigationStore((s) => s.openInSplit);
  const focusMode = useNavigationStore((s) => s.focusMode);
  const toggleFocusMode = useNavigationStore((s) => s.toggleFocusMode);
  const doc = useKnowledgeStore(
    (s) => s.documents.find((d) => d.id === documentId && !d.deletedAt) ?? null
  );
  const documents = useKnowledgeStore((s) => s.documents);
  const spaces = useKnowledgeStore((s) => s.spaces);
  const fav = useKnowledgeStore((s) =>
    s.favorites.some((f) => f.kind === 'document' && f.id === documentId)
  );
  const createDocument = useKnowledgeStore((s) => s.createDocument);
  const duplicateDocument = useKnowledgeStore((s) => s.duplicateDocument);
  const openOrCreateDailyNote = useKnowledgeStore((s) => s.openOrCreateDailyNote);
  const importMarkdownDocument = useKnowledgeStore((s) => s.importMarkdownDocument);
  const updateDocument = useKnowledgeStore((s) => s.updateDocument);
  const deleteDocument = useKnowledgeStore((s) => s.deleteDocument);
  const saveDocumentVersion = useKnowledgeStore((s) => s.saveDocumentVersion);
  const restoreDocumentVersion = useKnowledgeStore((s) => s.restoreDocumentVersion);
  const updateSpace = useKnowledgeStore((s) => s.updateSpace);
  const toggleFavorite = useKnowledgeStore((s) => s.toggleFavorite);
  const entities = useDatabaseStore((s) => s.entities);
  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const theme = useWorkspaceSyncStore((s) => s.theme);
  const settings = useWorkspaceSyncStore((s) => s.settings);
  const restoreTutorialWorkspace = useWorkspaceSyncStore((s) => s.restoreTutorialWorkspace);
  const dailyNotesSpaceId = useWorkspaceSyncStore((s) => s.settings?.dailyNotesSpaceId);
  const { showConfirm } = useDialog();

  const [showToc, setShowToc] = useState(false);
  const [mermaidOpen, setMermaidOpen] = useState<boolean | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [editorialCoverOpen, setEditorialCoverOpen] = useState(false);
  const [repositioningCover, setRepositioningCover] = useState(false);
  const [pagePrefsOpen, setPagePrefsOpen] = useState(false);
  const [propsExpanded, setPropsExpanded] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [pdfIncludeCover, setPdfIncludeCover] = useState(true);
  const [pdfIncludeMeta, setPdfIncludeMeta] = useState(true);
  const [pdfExpandToggles, setPdfExpandToggles] = useState(true);
  const [pdfMargin, setPdfMargin] = useState<'normal' | 'compact'>('normal');
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const mdInputRef = useRef<HTMLInputElement | null>(null);

  const globalAppearance = useMemo(() => resolveAppearance(theme, settings), [theme, settings]);

  // Keep document.title synced with current note title so Ctrl+P / Save as PDF uses the note's title as filename
  useEffect(() => {
    if (!doc) return;
    const prevTitle = document.title;
    const noteFileTitle = sanitizeFileName(doc.title || 'Sem título', 'Zurea');
    const onBeforePrint = () => {
      document.title = noteFileTitle;
    };
    const onAfterPrint = () => {
      document.title = prevTitle;
    };
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      document.title = prevTitle;
    };
  }, [doc?.id, doc?.title]);

  // Extract headings for Table of Contents (always called before any early return)
  const headings = useMemo(() => {
    if (!doc) return [];
    const matches = [...doc.content.matchAll(/<h([1-3])[^>]*>(.*?)<\/h\1>/gi)];
    return matches.map((m, idx) => ({
      id: `h-${idx}`,
      level: Number(m[1]),
      text: m[2].replace(/<[^>]+>/g, '').trim(),
    }));
  }, [doc?.content]);

  // Word count & reading time for Zen Focus Mode footer
  const { wordCount, readingMinutes } = useMemo(() => {
    if (!doc) return { wordCount: 0, readingMinutes: 1 };
    const plain = stripHtml(doc.content).trim();
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    return {
      wordCount: words,
      readingMinutes: Math.max(1, Math.ceil(words / 200)),
    };
  }, [doc?.content]);

  if (!initialized) return null;
  if (!doc) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        Documento não encontrado.
      </div>
    );
  }

  const space = doc.spaceId ? spaces.find((s) => s.id === doc.spaceId) : null;
  const spaceChain: Space[] = [];
  if (space) {
    let cur: Space | undefined = space;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      spaceChain.unshift(cur);
      cur = cur.parentSpaceId
        ? spaces.find((s) => s.id === cur!.parentSpaceId)
        : undefined;
    }
  }
  const parentDoc = doc.parentId
    ? documents.find((d) => d.id === doc.parentId && !d.deletedAt)
    : null;
  const childDocs = documents.filter((d) => d.parentId === doc.id && !d.deletedAt);
  const backlinks = getBacklinksForTitle(doc.title, doc.id, {
    documents,
    entities,
  } as WorkspaceState);

  // Collect inheritable property sources: parent document first, then closest Space -> root Space
  const inheritableSources: InheritablePropertySource[] = [];
  if (parentDoc && (parentDoc.properties ?? []).length > 0) {
    inheritableSources.push({
      id: `doc:${parentDoc.id}`,
      label: parentDoc.title || 'Página pai',
      properties: parentDoc.properties ?? [],
    });
  }
  for (let i = spaceChain.length - 1; i >= 0; i--) {
    const sp = spaceChain[i];
    if ((sp.defaultProperties ?? []).length > 0) {
      inheritableSources.push({
        id: `space:${sp.id}`,
        label: sp.name,
        properties: sp.defaultProperties ?? [],
      });
    }
  }

  const showExportToast = (msg: string) => {
    setExportToast(msg);
    window.setTimeout(() => setExportToast(null), 2400);
  };

  const mdContext = {
    spaces,
    documents,
    entities,
    favorites: useKnowledgeStore.getState().favorites,
  };

  const handleExportMd = () => {
    const md = serializeDocumentToMarkdown(doc, mdContext, { includeFrontmatter: true });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeFileName(doc.title || 'zurea-doc')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
    showExportToast('Markdown (.md) baixado!');
  };

  const handleCopyMarkdown = async () => {
    const md = serializeDocumentToMarkdown(doc, mdContext, { includeFrontmatter: false });
    await navigator.clipboard?.writeText(md);
    setExportMenuOpen(false);
    showExportToast('Markdown copiado para a área de transferência!');
  };

  const handleCopyRichHtml = async () => {
    const richHtml = buildRichHtmlForClipboard(doc, mdContext);
    const plain = `${doc.title || 'Sem título'}\n\n${stripHtml(doc.content)}`;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const item = new ClipboardItem({
          'text/html': new Blob([richHtml], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        });
        await navigator.clipboard.write([item]);
      } else {
        await navigator.clipboard?.writeText(plain);
      }
      setExportMenuOpen(false);
      showExportToast('HTML rico copiado (pronto para Google Docs/Word)!');
    } catch {
      await navigator.clipboard?.writeText(plain);
      setExportMenuOpen(false);
      showExportToast('Texto copiado!');
    }
  };

  const handlePrintPdf = () => {
    const root = document.documentElement;
    const prevTitle = document.title;
    const pdfTitle = sanitizeFileName(doc.title || 'Sem título', 'Zurea');
    document.title = pdfTitle;
    root.setAttribute('data-printing', 'true');
    root.setAttribute('data-print-hide-cover', pdfIncludeCover ? 'false' : 'true');
    root.setAttribute('data-print-hide-meta', pdfIncludeMeta ? 'false' : 'true');
    root.setAttribute('data-print-expand-toggles', pdfExpandToggles ? 'true' : 'false');
    root.setAttribute('data-print-margin', pdfMargin);
    setExportMenuOpen(false);
    const restoreTitle = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleImportMd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importMarkdownDocument(doc.spaceId, file.name, reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const effectiveFontFamily: AppearanceFontFamily =
    doc.displayPrefs?.fontFamily ?? globalAppearance.fontFamily;
  const effectiveFontSize: 'sm' | 'md' | 'lg' =
    doc.displayPrefs?.fontSize ?? globalAppearance.fontSize;
  const effectivePageWidth: PageWidthMode =
    doc.displayPrefs?.pageWidth ?? globalAppearance.pageWidth;
  const hasPageOverride = Boolean(
    doc.displayPrefs?.fontFamily || doc.displayPrefs?.fontSize || doc.displayPrefs?.pageWidth
  );
  const editorFontMetrics = getEditorFontMetrics(effectiveFontSize);
  const editorFontStack = getFontFamilyStack(effectiveFontFamily);

  // Resolve editorial cover (supports new doc.cover and legacy doc.coverUrl)
  const activeCover: DocumentCover | null = doc.cover
    ? doc.cover
    : doc.coverUrl
      ? {
          type: doc.coverUrl.startsWith('linear-gradient')
            ? 'gradient'
            : doc.coverUrl.startsWith('#')
              ? 'solid'
              : 'image',
          value: doc.coverUrl,
          positionY: 50,
        }
      : null;

  const filledProperties = (doc.properties ?? []).filter((p) => {
    if (p.value === null || p.value === undefined || p.value === '') return false;
    if (Array.isArray(p.value) && p.value.length === 0) return false;
    return true;
  });

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)] relative zurea-print-root">
      {/* Top Bar (hidden in Zen Focus Mode) */}
      {!focusMode && (
      <header
        className="h-11 px-3 sm:px-4 flex items-center justify-between border-b shrink-0 text-[13px]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 text-[var(--text-secondary)] min-w-0">
          {doc.isPrivate ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] px-2 py-0.5 rounded bg-[var(--bg-subtle)] shrink-0">
              <Lock size={12} />
              Private
            </span>
          ) : spaceChain.length > 0 ? (
            spaceChain.map((sp, idx) => (
              <React.Fragment key={sp.id}>
                {idx > 0 && <span className="text-[var(--text-muted)]">/</span>}
                <button
                  type="button"
                  onClick={() => setRoute({ page: 'space', id: sp.id, parentDocId: null })}
                  className="inline-flex items-center gap-1 text-[12.5px] shrink-0 hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                >
                  <span>{sp.icon ?? '📁'}</span>
                  <span className="hidden sm:inline">{sp.name}</span>
                </button>
              </React.Fragment>
            ))
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] shrink-0">
              <span>📁</span>
              <span className="hidden sm:inline">Space</span>
            </span>
          )}
          {parentDoc && (
            <>
              <span className="text-[var(--text-muted)]">/</span>
              <button
                onClick={() =>
                  space
                    ? setRoute({ page: 'space', id: space.id, parentDocId: parentDoc.id })
                    : setRoute({ page: 'document', id: parentDoc.id })
                }
                className="truncate max-w-[140px] hover:underline hover:text-[var(--text-primary)] cursor-pointer"
              >
                {parentDoc.title}
              </button>
            </>
          )}
          <span className="text-[var(--text-muted)]">/</span>
          <span className="truncate font-medium text-[var(--text-primary)]">
            {doc.title || 'Untitled'}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          {doc.isDailyNote && doc.dailyDate && (
            <div
              className="inline-flex items-center rounded-lg border overflow-hidden mr-1"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                onClick={() =>
                  openOrCreateDailyNote(shiftDateStr(doc.dailyDate!, -1), {
                    preferredSpaceId: dailyNotesSpaceId,
                  })
                }
                title="Dia Anterior"
                className="px-2 py-1 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-0.5 cursor-pointer"
              >
                <ChevronLeft size={13} />
                <span className="hidden sm:inline">Anterior</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openOrCreateDailyNote(getLocalDateStr(), {
                    preferredSpaceId: dailyNotesSpaceId,
                  })
                }
                title="Ir para Hoje"
                className="px-2 py-1 text-[11.5px] font-medium border-x text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <CalendarCheck size={12} style={{ color: 'var(--accent)' }} />
                Hoje
              </button>
              <button
                type="button"
                onClick={() =>
                  openOrCreateDailyNote(shiftDateStr(doc.dailyDate!, 1), {
                    preferredSpaceId: dailyNotesSpaceId,
                  })
                }
                title="Próximo Dia"
                className="px-2 py-1 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span className="hidden sm:inline">Próximo</span>
                <ChevronRight size={13} />
              </button>
            </div>
          )}
          <span className="hidden xl:inline-flex items-center gap-1 text-[11.5px] text-[var(--text-muted)] mr-1">
            <Clock size={12} />
            {formatRelativeDate(doc.updatedAt)}
          </span>
          <button
            type="button"
            onClick={() => {
              const list = doc.versions ?? [];
              setSelectedVersionId(list[0]?.id ?? null);
              setHistoryOpen(true);
            }}
            title="Histórico de edições e versões diárias"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] hover:bg-[var(--bg-hover)] cursor-pointer ${
              historyOpen ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium' : 'text-[var(--text-secondary)]'
            }`}
          >
            <History size={14} />
            <span className="hidden sm:inline">Histórico</span>
            {(doc.versions?.length ?? 0) > 0 && (
              <span className="text-[10.5px] px-1 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                {doc.versions!.length}
              </span>
            )}
          </button>
          <button
            onClick={() => createDocument(doc.spaceId, 'Sub-documento', '📄', doc.id)}
            title="Criar sub-documento (Nested Doc)"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <FilePlus2 size={15} />
          </button>
          <button
            onClick={() => duplicateDocument(doc.id)}
            title="Duplicar nota"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Copy size={14} />
          </button>
          <button
            onClick={() => {
              const currentlyVisible = mermaidOpen ?? Boolean(doc.mermaidCode?.trim());
              if (!currentlyVisible && !doc.mermaidCode?.trim()) {
                updateDocument(doc.id, {
                  mermaidCode: `flowchart LR\n  A[Espaço] --> B[Banco de Dados]\n  B --> C[Tabela / Kanban / Calendário]\n  A --> D[Documento]`,
                });
              }
              setMermaidOpen(!currentlyVisible);
            }}
            title="Editor de Diagrama Mermaid"
            className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
              (mermaidOpen ?? Boolean(doc.mermaidCode?.trim()))
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Workflow size={15} />
          </button>
          <button
            onClick={() => setShowToc((t) => !t)}
            title="Sumário (Table of Contents)"
            className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
              showToc ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <ListTree size={15} />
          </button>
          {/* Exportar / Imprimir Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setPagePrefsOpen(false);
                setExportMenuOpen((o) => !o);
              }}
              title="Exportar / Imprimir (PDF Diagramado, Markdown, HTML Rico)"
              className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
                exportMenuOpen ? 'text-[var(--accent)] bg-[var(--bg-hover)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Printer size={14} />
            </button>

            {exportMenuOpen && (
              <div
                data-zurea-popover="open"
                className="fixed sm:absolute right-3 sm:right-0 top-12 sm:top-9 z-40 w-72 max-w-[calc(100vw-24px)] p-3.5 rounded-2xl border space-y-3"
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Printer size={13} style={{ color: 'var(--accent)' }} />
                    Exportar / Imprimir
                  </span>
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen(false)}
                    className="p-0.5 rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>

                {/* PDF Diagramado options */}
                <div
                  className="p-2.5 rounded-xl border space-y-2"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    PDF Diagramado (A4)
                  </div>
                  <label className="flex items-center justify-between text-[12px] text-[var(--text-secondary)] cursor-pointer">
                    <span>Incluir capa</span>
                    <input
                      type="checkbox"
                      checked={pdfIncludeCover}
                      onChange={(e) => setPdfIncludeCover(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between text-[12px] text-[var(--text-secondary)] cursor-pointer">
                    <span>Incluir metadados (espaço/data)</span>
                    <input
                      type="checkbox"
                      checked={pdfIncludeMeta}
                      onChange={(e) => setPdfIncludeMeta(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between text-[12px] text-[var(--text-secondary)] cursor-pointer">
                    <span>Expandir todos os Toggles</span>
                    <input
                      type="checkbox"
                      checked={pdfExpandToggles}
                      onChange={(e) => setPdfExpandToggles(e.target.checked)}
                    />
                  </label>
                  <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)] pt-0.5">
                    <span>Margem</span>
                    <div className="inline-flex p-0.5 rounded-lg" style={{ background: 'var(--bg-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => setPdfMargin('normal')}
                        className={`px-2 py-0.5 rounded-md text-[11px] cursor-pointer ${
                          pdfMargin === 'normal'
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        Normal
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfMargin('compact')}
                        className={`px-2 py-0.5 rounded-md text-[11px] cursor-pointer ${
                          pdfMargin === 'compact'
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        Compacta
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="w-full mt-1 py-1.5 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--accent-foreground, #ffffff)',
                    }}
                  >
                    <Printer size={13} /> Exportar PDF Diagramado
                  </button>
                </div>

                {/* Portable Markdown / HTML actions */}
                <div className="space-y-1 text-[12.5px]">
                  <button
                    type="button"
                    onClick={handleExportMd}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Download size={13.5} className="text-[var(--text-secondary)]" />
                    <span>Baixar Markdown (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <FileCode2 size={13.5} className="text-[var(--text-secondary)]" />
                    <span>Copiar como Markdown</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyRichHtml}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ClipboardCopy size={13.5} className="text-[var(--text-secondary)]" />
                    <span>Copiar como HTML Rico</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => mdInputRef.current?.click()}
            title="Importar Markdown (.md)"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Upload size={14} />
          </button>
          <input
            ref={mdInputRef}
            type="file"
            accept=".md,text/markdown,text/plain"
            onChange={handleImportMd}
            className="hidden"
          />
          {!isSecondary && (
            <button
              onClick={() => openInSplit({ page: 'document', id: doc.id })}
              title="Abrir no painel lateral (Multi-Panel)"
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Columns2 size={15} />
            </button>
          )}
          <button
            onClick={() => toggleFavorite({ kind: 'document', id: doc.id })}
            title={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Star size={15} className={fav ? 'text-amber-500 fill-amber-500' : ''} />
          </button>
          {/* Page Appearance Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPagePrefsOpen((o) => !o)}
              title="Aparência da página (Tipografia, tamanho e largura)"
              className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
                pagePrefsOpen || hasPageOverride ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Type size={15} />
            </button>

            {pagePrefsOpen && (
              <div
                data-zurea-popover="open"
                className="fixed sm:absolute right-3 sm:right-0 top-12 sm:top-9 z-40 w-[268px] max-w-[calc(100vw-24px)] p-3.5 rounded-2xl border space-y-3.5"
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                    Aparência da página
                  </span>
                  {hasPageOverride && (
                    <button
                      type="button"
                      onClick={() => updateDocument(doc.id, { displayPrefs: undefined })}
                      className="text-[11px] font-medium hover:underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Herdar global
                    </button>
                  )}
                </div>

                {/* Typography */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">Tipografia</div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                    {(
                      [
                        { id: 'sans', label: 'Sans', sample: 'Ag' },
                        { id: 'serif', label: 'Serif', sample: 'Ag' },
                        { id: 'mono', label: 'Mono', sample: 'Ag' },
                      ] as const
                    ).map((opt) => {
                      const active = effectiveFontFamily === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDocument(doc.id, {
                              displayPrefs: { ...doc.displayPrefs, fontFamily: opt.id },
                            })
                          }
                          className={`py-1.5 px-2 rounded-lg text-center transition-all cursor-pointer ${
                            active
                              ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                          style={active ? { background: 'var(--bg-elevated)' } : undefined}
                        >
                          <div
                            className="text-[14px] leading-tight"
                            style={{ fontFamily: getFontFamilyStack(opt.id) }}
                          >
                            {opt.sample}
                          </div>
                          <div className="text-[10.5px] mt-0.5">{opt.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Font Size */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">Tamanho da fonte</div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                    {(
                      [
                        { id: 'sm', label: 'Pequeno' },
                        { id: 'md', label: 'Padrão' },
                        { id: 'lg', label: 'Grande' },
                      ] as const
                    ).map((opt) => {
                      const active = effectiveFontSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDocument(doc.id, {
                              displayPrefs: { ...doc.displayPrefs, fontSize: opt.id },
                            })
                          }
                          className={`py-1.5 rounded-lg text-[11.5px] transition-all cursor-pointer ${
                            active
                              ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                          style={active ? { background: 'var(--bg-elevated)' } : undefined}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Page Width */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">Largura de leitura</div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                    {(
                      [
                        { id: 'narrow', label: 'Estreita' },
                        { id: 'standard', label: 'Padrão' },
                        { id: 'full', label: 'Total' },
                      ] as const
                    ).map((opt) => {
                      const active = effectivePageWidth === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDocument(doc.id, {
                              displayPrefs: { ...doc.displayPrefs, pageWidth: opt.id },
                            })
                          }
                          className={`py-1.5 rounded-lg text-[11.5px] transition-all cursor-pointer ${
                            active
                              ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                          style={active ? { background: 'var(--bg-elevated)' } : undefined}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => toggleFocusMode()}
            title="Modo Foco (Ctrl+\)"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Maximize2 size={15} />
          </button>
          <button
            onClick={() => deleteDocument(doc.id)}
            title="Mover para Lixeira"
            className="p-1.5 rounded-md hover:bg-red-500/10 hover:text-red-500 text-[var(--text-secondary)] cursor-pointer"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </header>
      )}

      {/* Main Editor Canvas + optional TOC sidebar */}
      <div className="flex-1 flex min-h-0 overflow-hidden zurea-print-scroll">
        <div className="flex-1 overflow-y-auto overflow-x-hidden zurea-print-scroll">
          {/* Editorial Cover Banner */}
          {activeCover && (
            <div className="relative w-full h-36 sm:h-48 group overflow-hidden shrink-0 zurea-print-cover">
              {activeCover.type === 'image' ? (
                <img
                  src={activeCover.value}
                  alt="Capa da nota"
                  className="w-full h-full object-cover select-none"
                  style={{ objectPosition: `50% ${activeCover.positionY ?? 50}%` }}
                />
              ) : (
                <div
                  className="w-full h-full"
                  style={{ background: activeCover.value }}
                />
              )}

              {!focusMode && (
                <div className="absolute bottom-3 right-3 sm:right-6 flex flex-wrap items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setEditorialCoverOpen((o) => !o)}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium backdrop-blur-md border cursor-pointer shadow-xs"
                    style={{
                      background: 'color-mix(in srgb, var(--bg-elevated) 85%, transparent)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Trocar capa
                  </button>
                  {activeCover.type === 'image' && (
                    <button
                      type="button"
                      onClick={() => setRepositioningCover((r) => !r)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium backdrop-blur-md border cursor-pointer shadow-xs ${
                        repositioningCover ? 'ring-1 ring-[var(--accent)]' : ''
                      }`}
                      style={{
                        background: 'color-mix(in srgb, var(--bg-elevated) 85%, transparent)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <MoveVertical size={12} />
                      Reposicionar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRepositioningCover(false);
                      updateDocument(doc.id, { cover: undefined, coverUrl: undefined });
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium backdrop-blur-md border cursor-pointer shadow-xs hover:text-red-500"
                    style={{
                      background: 'color-mix(in srgb, var(--bg-elevated) 85%, transparent)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Remover
                  </button>
                </div>
              )}

              {/* Vertical Reposition Slider Overlay */}
              {!focusMode && repositioningCover && activeCover.type === 'image' && (
                <div
                  className="absolute inset-x-0 top-3 flex justify-center px-4"
                  data-zurea-popover="open"
                >
                  <div
                    className="inline-flex items-center gap-3 px-3.5 py-2 rounded-full border backdrop-blur-md shadow-md"
                    style={{
                      background: 'color-mix(in srgb, var(--bg-elevated) 90%, transparent)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                      Posição vertical: {activeCover.positionY ?? 50}%
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={activeCover.positionY ?? 50}
                      onChange={(e) =>
                        updateDocument(doc.id, {
                          cover: {
                            ...activeCover,
                            positionY: Number(e.target.value),
                          },
                        })
                      }
                      className="w-32 accent-[var(--accent)] cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setRepositioningCover(false)}
                      className="text-[11.5px] font-semibold cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Concluir
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Editorial Cover Quick Popover (Offline Gradients & Solids + Full Gallery) */}
          {editorialCoverOpen && !focusMode && (
            <div
              data-zurea-popover="open"
              className="mx-auto mt-3 px-4 sm:px-10"
              style={{ maxWidth: getPageWidthMax(effectivePageWidth) }}
            >
              <div
                className="p-3.5 rounded-2xl border space-y-3"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Sparkles size={13} style={{ color: 'var(--accent)' }} />
                    Capas Editoriais (100% offline)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditorialCoverOpen(false);
                        setCoverPickerOpen(true);
                      }}
                      className="text-[11.5px] font-medium hover:underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Imagem / Galeria completa
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorialCoverOpen(false)}
                      className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {EDITORIAL_COVERS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.name}
                      onClick={() => {
                        updateDocument(doc.id, { cover: preset.cover, coverUrl: undefined });
                        setEditorialCoverOpen(false);
                      }}
                      className="h-10 rounded-lg border transition-transform hover:scale-105 cursor-pointer"
                      style={{
                        background: preset.cover.value,
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          <div
            className={`px-4 sm:px-10 transition-all zurea-print-container ${
              focusMode ? 'py-14 sm:py-20 pb-24' : 'py-5 sm:py-9'
            }`}
          >
            <div
              className="mx-auto transition-[max-width] duration-200 zurea-print-container"
              style={{
                maxWidth: getPageWidthMax(effectivePageWidth),
                ['--editor-font-family' as string]: editorFontStack,
                ['--editor-font-size' as string]: editorFontMetrics.fontSize,
                ['--editor-line-height' as string]: editorFontMetrics.lineHeight,
              }}
            >
              {/* Discreet Hover Actions above Title */}
              {!focusMode && (
                <div className="zurea-no-print group/title-actions mb-1.5 flex items-center gap-2 opacity-70 sm:opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((o) => !o)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] cursor-pointer"
                  >
                    <Smile size={13} />
                    {doc.icon ? 'Alterar ícone' : 'Adicionar ícone'}
                  </button>
                  {!activeCover && (
                    <button
                      type="button"
                      onClick={() => setEditorialCoverOpen((o) => !o)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] cursor-pointer"
                    >
                      <ImageIcon size={13} />
                      Adicionar capa
                    </button>
                  )}
                </div>
              )}

              {/* Title + Emoji Picker */}
              <div className="flex items-center gap-3 mb-3 relative">
                {!focusMode && (
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((o) => !o)}
                    title="Alterar ícone"
                    className="text-3xl leading-none p-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
                  >
                    {doc.icon || '📄'}
                  </button>
                )}
                {emojiOpen && !focusMode && (
                  <IconPickerPopover
                    currentIcon={doc.icon}
                    onSelect={(em) => updateDocument(doc.id, { icon: em || '📄' })}
                    onClose={() => setEmojiOpen(false)}
                  />
                )}
                <input
                  type="text"
                  value={doc.title}
                  onChange={(e) => updateDocument(doc.id, { title: e.target.value })}
                  placeholder="Sem título"
                  style={{ fontFamily: editorFontStack }}
                  className="flex-1 min-w-0 text-3xl sm:text-[36px] font-bold tracking-tight bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              {/* Discreet Interactive Tutorial Sandbox Banner */}
              {!focusMode && doc.isTutorial && (
                <div
                  className="zurea-no-print mb-3 px-3 py-1.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[12px]"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'color-mix(in srgb, var(--accent) 26%, transparent)',
                    color: 'var(--text-active)',
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Sparkles size={13} />
                    Tutorial interativo · restaura ao recarregar
                  </span>
                  <button
                    type="button"
                    onClick={() => restoreTutorialWorkspace()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <RotateCcw size={11.5} />
                    Restaurar agora
                  </button>
                </div>
              )}

              {/* Compact Editorial Metadata Strip + Collapsible Properties */}
              {!focusMode && (
                <div className="mb-6 zurea-print-meta">
                  <div
                    className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-3 border-b text-[12px] text-[var(--text-muted)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {space ? (
                      <button
                        type="button"
                        onClick={() => setRoute({ page: 'space', id: space.id, parentDocId: null })}
                        className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <span>{space.icon ?? '📁'}</span>
                        <span>{space.name}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Lock size={11} /> Privado
                      </span>
                    )}

                    <span className="opacity-40">·</span>

                    <span className="inline-flex items-center gap-1">
                      <Clock size={11.5} />
                      {formatRelativeDate(doc.updatedAt)}
                    </span>

                    <span className="opacity-40">·</span>

                    <span className="inline-flex items-center gap-1">
                      <Link2 size={11.5} />
                      {backlinks.length} {backlinks.length === 1 ? 'backlink' : 'backlinks'}
                    </span>

                    {filledProperties.slice(0, 3).map((prop) => {
                      const textVal = Array.isArray(prop.value)
                        ? prop.value.join(', ')
                        : typeof prop.value === 'boolean'
                          ? prop.value
                            ? 'Sim'
                            : 'Não'
                          : String(prop.value);
                      return (
                        <span
                          key={prop.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px]"
                          style={{
                            background: 'var(--bg-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <span className="opacity-70">{prop.name}:</span>
                          <span className="font-medium truncate max-w-[120px]">{textVal}</span>
                        </span>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setPropsExpanded((v) => !v)}
                      className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] transition-colors cursor-pointer"
                    >
                      {propsExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      <span>
                        {propsExpanded
                          ? 'Ocultar propriedades'
                          : `Mostrar detalhes${(doc.properties?.length ?? 0) > 0 ? ` (${doc.properties!.length})` : ''}`}
                      </span>
                    </button>
                  </div>

                  {propsExpanded && (
                    <div className="pt-3">
                      <DocumentPropertiesPanel
                        properties={doc.properties ?? []}
                        updatedAt={doc.updatedAt}
                        onChange={(properties) => updateDocument(doc.id, { properties })}
                        inheritableSources={inheritableSources}
                        spaceName={space?.name}
                        onSaveAsSpaceDefault={
                          space
                            ? () => {
                                const schema = (doc.properties ?? []).map((p) => ({
                                  ...p,
                                  value:
                                    p.type === 'multi-select'
                                      ? []
                                      : p.type === 'checkbox'
                                        ? false
                                        : null,
                                  inheritedFrom: undefined,
                                }));
                                updateSpace(space.id, { defaultProperties: schema });
                              }
                            : undefined
                        }
                      />
                    </div>
                  )}
                </div>
              )}

            {/* Nested Sub-documents */}
            {childDocs.length > 0 && (
              <div className="mb-6 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Subpáginas ({childDocs.length})
                  </span>
                  {space && (
                    <button
                      type="button"
                      onClick={() => setRoute({ page: 'space', id: space.id, parentDocId: doc.id })}
                      className="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      <LayoutGrid size={12} />
                      Ver em galeria / lista
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {childDocs.map((child) => (
                    <button
                      key={child.id}
                      onClick={() => {
                        const hasGrandChildren = documents.some(
                          (d) => d.parentId === child.id && !d.deletedAt
                        );
                        if (hasGrandChildren && space) {
                          setRoute({ page: 'space', id: space.id, parentDocId: child.id });
                        } else {
                          setRoute({ page: 'document', id: child.id });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] font-medium hover:border-[var(--accent)] cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span>{child.icon || '📄'}</span>
                      <span>{child.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Fibery-inspired visual concept diagram on Getting Started */}
            {doc.id === 'doc-getting-started' && (
              <div
                className="mb-7 p-6 rounded-xl border flex flex-col sm:flex-row items-center justify-center gap-6"
                style={{
                  background: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  className="px-5 py-4 rounded-xl border flex flex-col items-center gap-2"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Space
                  </span>
                  <div className="flex items-center gap-5">
                    <div className="flex flex-col items-center gap-1">
                      <FileText size={24} className="text-[var(--text-primary)]" />
                      <span className="text-[11px] font-medium">Document</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Table2 size={24} className="text-[var(--text-primary)]" />
                      <span className="text-[11px] font-medium">7 Views</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <DbIcon size={24} style={{ color: 'var(--accent)' }} />
                      <span className="text-[11px] font-medium">Database</span>
                    </div>
                  </div>
                </div>

                <div
                  className="flex flex-col items-center text-[11px] font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>← Connect →</span>
                  <span className="text-[10px] text-[var(--text-muted)] font-normal">
                    Relations · [[Backlinks]]
                  </span>
                </div>

                <div
                  className="px-5 py-4 rounded-xl border flex flex-col items-center gap-2"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Visual & Graph
                  </span>
                  <div className="flex items-center gap-5">
                    <div className="flex flex-col items-center gap-1">
                      <DbIcon size={24} className="text-indigo-500" />
                      <span className="text-[11px] font-medium">Graph</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Kanban size={24} className="text-emerald-500" />
                      <span className="text-[11px] font-medium">Whiteboard</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Live Mermaid Diagram Editor */}
            {(mermaidOpen ?? Boolean(doc.mermaidCode?.trim())) && (
              <MermaidPanel
                code={doc.mermaidCode ?? ''}
                onChange={(mermaidCode) => updateDocument(doc.id, { mermaidCode })}
                onDelete={() => {
                  updateDocument(doc.id, { mermaidCode: '' });
                  setMermaidOpen(false);
                }}
                onClose={() => setMermaidOpen(false)}
              />
            )}

            {/* Rich Text Editor */}
            <RichTextEditor
              docKey={doc.id}
              content={doc.content}
              onChange={(html) => updateDocument(doc.id, { content: html })}
              onOpenMermaid={() => {
                if (!doc.mermaidCode?.trim()) {
                  updateDocument(doc.id, {
                    mermaidCode: `flowchart LR\n  A[Espaço] --> B[Banco de Dados]\n  B --> C[Tabela / Kanban / Calendário]`,
                  });
                }
                setMermaidOpen(true);
              }}
              onCreateSubDocument={() =>
                createDocument(doc.spaceId, 'Sub-documento', '📄', doc.id)
              }
            />

            {/* Backlinks Footer (hidden in Zen Focus Mode) */}
            {!focusMode && (
            <div className="mt-8 pt-5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--text-secondary)] mb-3">
                <Link2 size={14} />
                <span>
                  Referenced {backlinks.length} {backlinks.length === 1 ? 'time' : 'times'} (Backlinks)
                </span>
              </div>
              {backlinks.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  Nenhuma referência ainda. Use <code>[[{doc.title}]]</code> em qualquer página para criar um link bidirecional.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {backlinks.map((ref) => (
                    <button
                      key={`${ref.sourceKind}-${ref.sourceId}`}
                      onClick={() => setRoute(ref.route)}
                      className="p-3 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
                        <span>{ref.sourceIcon}</span>
                        <span className="truncate">{ref.sourceTitle}</span>
                      </div>
                      {ref.snippet && (
                        <p className="text-[11.5px] text-[var(--text-muted)] mt-1 line-clamp-2">
                          {ref.snippet}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            )}
          </div>
          </div>
        </div>

        {/* Optional Table of Contents Sidebar (hidden in Focus Mode) */}
        {showToc && !focusMode && (
          <aside
            className="w-56 shrink-0 border-l p-4 overflow-y-auto hidden md:block"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
              Sumário
            </div>
            {headings.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">
                Adicione títulos (H1, H2, H3) com <code>/</code> para gerar o sumário automaticamente.
              </p>
            ) : (
              <div className="space-y-1.5">
                {headings.map((h) => (
                  <div
                    key={h.id}
                    className="text-[12.5px] text-[var(--text-secondary)] truncate"
                    style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                  >
                    {h.text}
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {exportToast && (
        <div
          className="zurea-no-print fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-xl text-[12.5px] font-medium shadow-lg"
          style={{
            background: 'var(--accent)',
            color: 'var(--accent-foreground, #ffffff)',
          }}
        >
          {exportToast}
        </div>
      )}

      {/* Minimalist Zen Focus Mode Footer */}
      {focusMode && (
        <div
          className="fixed bottom-3 inset-x-0 flex justify-center pointer-events-none z-30"
          aria-live="polite"
        >
          <div
            className="px-3.5 py-1 rounded-full text-[11.5px] tracking-wide backdrop-blur-sm select-none"
            style={{
              background: 'color-mix(in srgb, var(--bg-canvas) 75%, transparent)',
              color: 'var(--text-muted)',
            }}
          >
            {wordCount} {wordCount === 1 ? 'palavra' : 'palavras'} · {readingMinutes} min
          </div>
        </div>
      )}

      {coverPickerOpen && (
        <CoverPickerPopover
          currentCover={activeCover?.value ?? doc.coverUrl}
          onSelect={(coverUrl) => {
            if (!coverUrl) {
              updateDocument(doc.id, { cover: undefined, coverUrl: undefined });
            } else if (coverUrl.startsWith('linear-gradient')) {
              updateDocument(doc.id, {
                cover: { type: 'gradient', value: coverUrl, positionY: 50 },
                coverUrl: undefined,
              });
            } else if (coverUrl.startsWith('#')) {
              updateDocument(doc.id, {
                cover: { type: 'solid', value: coverUrl, positionY: 50 },
                coverUrl: undefined,
              });
            } else {
              updateDocument(doc.id, {
                cover: { type: 'image', value: coverUrl, positionY: 50 },
                coverUrl,
              });
            }
          }}
          onClose={() => setCoverPickerOpen(false)}
        />
      )}

      {/* Daily Version History Modal / Drawer */}
      {historyOpen && (() => {
        const versions = doc.versions ?? [];
        const activeVer =
          versions.find((v) => v.id === selectedVersionId) ?? versions[0] ?? null;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setHistoryOpen(false);
            }}
          >
            <div
              className="w-full max-w-4xl h-[80vh] rounded-2xl border overflow-hidden flex flex-col"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              {/* Modal Header */}
              <div
                className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
                style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <History size={16} style={{ color: 'var(--accent)' }} />
                  <h2 className="font-semibold text-[14.5px] text-[var(--text-primary)] truncate">
                    Histórico de Versões — {doc.title || 'Sem título'}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => saveDocumentVersion(doc.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <BookmarkPlus size={13} />
                    Salvar versão agora
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Body: Responsive (Stacked on mobile / Side-by-side on desktop) */}
              <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                {/* Version List */}
                <aside
                  className="w-full md:w-72 max-h-44 md:max-h-none shrink-0 border-b md:border-b-0 md:border-r overflow-y-auto p-2.5 space-y-1"
                  style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Snapshots diários & manuais ({versions.length})
                  </div>
                  {versions.length === 0 ? (
                    <div className="px-2 py-6 text-center text-[12.5px] text-[var(--text-muted)]">
                      Nenhuma versão salva ainda. Edite a nota ou clique em &quot;Salvar versão agora&quot;.
                    </div>
                  ) : (
                    versions.map((ver) => {
                      const isSelected = activeVer?.id === ver.id;
                      const words = stripHtml(ver.content)
                        .split(/\s+/)
                        .filter(Boolean).length;
                      const dt = new Date(ver.savedAt);
                      const dateLabel = dt.toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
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
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                              : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[12.5px] font-semibold">
                            <span>{dateLabel}</span>
                            <span className="text-[11px] font-normal opacity-75">{timeLabel}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5 text-[11px] text-[var(--text-muted)]">
                            <span className="truncate">
                              {ver.manual ? ver.label || 'Manual' : 'Versão diária'}
                            </span>
                            <span className="shrink-0">{words} pal.</span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </aside>

                {/* Selected Version Preview */}
                <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                  {activeVer ? (
                    <>
                      <div
                        className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[16px] text-[var(--text-primary)] truncate">
                            {activeVer.title || 'Sem título'}
                          </div>
                          <div className="text-[11.5px] text-[var(--text-muted)]">
                            Salvo em {new Date(activeVer.savedAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await showConfirm({
                              title: 'Restaurar versão',
                              message: `Deseja reverter esta nota para a versão de ${new Date(
                                activeVer.savedAt
                              ).toLocaleString('pt-BR')}? Um backup da versão atual será salvo automaticamente.`,
                              confirmLabel: 'Restaurar versão',
                            });
                            if (ok) {
                              restoreDocumentVersion(doc.id, activeVer.id);
                              setHistoryOpen(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium text-white cursor-pointer"
                          style={{ background: 'var(--accent)' }}
                        >
                          <RotateCcw size={13} />
                          Restaurar esta versão
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto px-6 py-5">
                        <div
                          className="zurea-editor max-w-2xl mx-auto"
                          style={{ paddingLeft: 0 }}
                          dangerouslySetInnerHTML={{
                            __html: sanitizeHtml(activeVer.content || '<p>Página vazia.</p>'),
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--text-muted)]">
                      Selecione uma versão à esquerda para visualizar.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
