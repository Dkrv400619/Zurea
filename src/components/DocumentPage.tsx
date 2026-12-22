import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Menu,
  Star,
  Trash2,
  Maximize2,
  Lock,
  Unlock,
  Shield,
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
  MoreHorizontal,
  Check,
  Search,
  Info,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import {
  getLocalDateStr,
  shiftDateStr,
  useKnowledgeStore,
} from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { sanitizeMobileNavConfig } from '../core/navigation/mobileNavConfig';
import { RichTextEditor } from './RichTextEditor';
import { MermaidPanel } from './MermaidPanel';
import { formatRelativeDate } from '../utils/id';
import { getBacklinksForTitle, stripHtml } from '../utils/backlinks';
import {
  buildRichHtmlForClipboard,
  sanitizeFileName,
  serializeDocumentToMarkdown,
} from '../core/export/markdownSerializer';
import { exportNoteToPdf } from '../core/export/pdfExporter';
import { isAiBlockedForDocument } from '../core/ai/aiService';
import { CoverPickerPopover, IconPickerPopover } from './NotionMediaPickers';
import {
  getPageTintStyle,
  PagePersonalizationPopover,
} from './PagePersonalizationPopover';
import { DocumentPropertiesPanel, InheritablePropertySource } from './DocumentPropertiesPanel';
import { DocumentHistoryDrawer } from './DocumentHistoryDrawer';
import {
  flushDocumentEditCapture,
  registerOpenDocument,
  scheduleDocumentEditCapture,
} from '../core/history/historyTracker';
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
  getEditorLineHeightValue,
  getEditorParagraphSpacingValue,
  getFontFamilyStack,
  getPageWidthMax,
  resolveAppearance,
  resolveEditorSettings,
} from '../utils/appearance';
import { MobileBottomSheet } from './MobileBottomSheet';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';

const EMOJI_CHOICES = ['🚀', '📄', '📝', '📖', '💡', '🎯', '📌', '⚡', '🧠', '📋', '🔥', '✅'];

export const DocumentPage: React.FC<{ documentId: string; isSecondary?: boolean }> = ({
  documentId,
  isSecondary,
}) => {
  const setRoute = useNavigationStore((s) => s.setRoute);
  const goBack = useNavigationStore((s) => s.goBack);
  const tabs = useNavigationStore((s) => s.tabs);
  const activeTabId = useNavigationStore((s) => s.activeTabId);
  const openInSplit = useNavigationStore((s) => s.openInSplit);
  const focusMode = useNavigationStore((s) => s.focusMode);
  const toggleFocusMode = useNavigationStore((s) => s.toggleFocusMode);
  const globalHistoryOpen = useNavigationStore((s) => s.historyDrawerOpen);
  const setGlobalHistoryOpen = useNavigationStore((s) => s.setHistoryDrawerOpen);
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
  const purgeDocument = useKnowledgeStore((s) => s.purgeDocument);
  const updateSpace = useKnowledgeStore((s) => s.updateSpace);
  const toggleFavorite = useKnowledgeStore((s) => s.toggleFavorite);
  const databases = useDatabaseStore((s) => s.databases);
  const entities = useDatabaseStore((s) => s.entities);
  const createEntity = useDatabaseStore((s) => s.createEntity);
  const updateEntity = useDatabaseStore((s) => s.updateEntity);
  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const theme = useWorkspaceSyncStore((s) => s.theme);
  const settings = useWorkspaceSyncStore((s) => s.settings);
  const showMenuInMobileHeader = !sanitizeMobileNavConfig(settings?.mobileNav).items.includes('spaces');
  const restoreTutorialWorkspace = useWorkspaceSyncStore((s) => s.restoreTutorialWorkspace);
  const dailyNotesSpaceId = useWorkspaceSyncStore((s) => s.settings?.dailyNotesSpaceId);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const openUnlockModal = useVaultStore((s) => s.openUnlockModal);
  const toggleDocumentLocked = useVaultStore((s) => s.toggleDocumentLocked);
  const vaultEnabled = Boolean(settings?.vaultConfig?.enabled);

  const { isMobile, isKeyboardOpen } = useVirtualKeyboard();
  const [showToc, setShowToc] = useState(false);
  const [mobileTocSheetOpen, setMobileTocSheetOpen] = useState(false);
  const [mobileBacklinksSheetOpen, setMobileBacklinksSheetOpen] = useState(false);
  const [mobileActionsSheetOpen, setMobileActionsSheetOpen] = useState(false);
  const [mobileHeaderHidden, setMobileHeaderHidden] = useState(false);
  const [scrolledPastTitle, setScrolledPastTitle] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastScrollTopRef = useRef(0);
  const headerToggleLockUntilRef = useRef(0);
  const [mermaidOpen, setMermaidOpen] = useState<boolean | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [editorialCoverOpen, setEditorialCoverOpen] = useState(false);
  const [repositioningCover, setRepositioningCover] = useState(false);
  const [pagePrefsOpen, setPagePrefsOpen] = useState(false);
  const [propsExpanded, setPropsExpanded] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [pdfIncludeCover, setPdfIncludeCover] = useState(true);
  const [pdfIncludeMeta, setPdfIncludeMeta] = useState(true);
  const [pdfExpandToggles, setPdfExpandToggles] = useState(true);
  const [pdfMargin, setPdfMargin] = useState<'normal' | 'compact'>('normal');
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [localHistoryOpen, setLocalHistoryOpen] = useState(false);
  const mdInputRef = useRef<HTMLInputElement | null>(null);
  const titleTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isLongTitle = (doc?.title || '').trim().length > 36;
  const aiLockedByVault = Boolean(
    doc?.isLocked || doc?.encryptedPayload || spaces.find((s) => s.id === doc?.spaceId)?.isLocked
  );
  const aiBlocked = isAiBlockedForDocument(doc, spaces);

  // Auto-resize multiline title textarea cleanly on text or viewport changes
  useEffect(() => {
    const syncTitleHeight = () => {
      const el = titleTextareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    syncTitleHeight();
    window.addEventListener('resize', syncTitleHeight);
    return () => window.removeEventListener('resize', syncTitleHeight);
  }, [doc?.id, doc?.title, isLongTitle]);

  const historyOpen = isSecondary ? localHistoryOpen : globalHistoryOpen;
  const setHistoryOpen = isSecondary ? setLocalHistoryOpen : setGlobalHistoryOpen;

  // Register open document baseline & flush pending capture on switch/unmount
  useEffect(() => {
    if (!doc) return;
    registerOpenDocument(doc);
    const id = doc.id;
    return () => {
      void flushDocumentEditCapture(id);
    };
  }, [doc?.id]);

  // Schedule 5s debounced history capture whenever title or content changes
  useEffect(() => {
    if (!doc) return;
    scheduleDocumentEditCapture(doc);
  }, [doc?.id, doc?.title, doc?.content]);

  // Close header popovers on Escape
  useEffect(() => {
    if (!exportMenuOpen && !pagePrefsOpen && !moreMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setPagePrefsOpen(false);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exportMenuOpen, pagePrefsOpen, moreMenuOpen]);

  const globalAppearance = useMemo(() => resolveAppearance(theme, settings), [theme, settings]);
  const editorSettings = useMemo(() => resolveEditorSettings(settings), [settings]);

  // Reset mobile header visibility when switching documents
  useEffect(() => {
    setMobileHeaderHidden(false);
    setScrolledPastTitle(false);
    lastScrollTopRef.current = 0;
  }, [doc?.id]);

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

  // Word count, character count & reading time
  const { wordCount, charCount, charCountNoSpaces, readingMinutes } = useMemo(() => {
    if (!doc) return { wordCount: 0, charCount: 0, charCountNoSpaces: 0, readingMinutes: 1 };
    const plain = stripHtml(doc.content).trim();
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const chars = plain.length;
    const charsNoSpaces = plain.replace(/\s+/g, '').length;
    return {
      wordCount: words,
      charCount: chars,
      charCountNoSpaces: charsNoSpaces,
      readingMinutes: Math.max(1, Math.ceil(words / 200)),
    };
  }, [doc?.content]);

  const formatFullDateTime = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!initialized) return null;

  if (doc && isItemLockedAndSealed(doc, spaces, isVaultUnlocked)) {
    return (
      <div className="h-full w-full flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div
          className="zurea-modal-enter max-w-sm w-full rounded-2xl border p-6 text-center space-y-4"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <div
            className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Lock size={22} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
              Conteúdo bloqueado no Cofre
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
              Esta nota está protegida com criptografia AES-256-GCM. Desbloqueie o cofre com seu PIN ou biometria para visualizar e editar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openUnlockModal('Desbloqueie o cofre para acessar esta nota.')}
            className="w-full py-2.5 px-4 rounded-xl text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-foreground, #ffffff)',
            }}
          >
            Desbloquear Cofre
          </button>
        </div>
      </div>
    );
  }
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
    documents: documents.filter((d) => !isItemLockedAndSealed(d, spaces, isVaultUnlocked)),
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

  const handlePrintPdf = async () => {
    setExportMenuOpen(false);
    const coverVal = activeCover?.value;
    const res = await exportNoteToPdf({
      title: doc.title || 'Sem título',
      icon: doc.icon,
      htmlContent: doc.content || '',
      subtitle: `${space ? `${space.name} · ` : ''}Atualizado em ${new Date(doc.updatedAt).toLocaleString('pt-BR')}`,
      coverUrl: coverVal,
      includeCover: pdfIncludeCover,
      includeMeta: pdfIncludeMeta,
      expandToggles: pdfExpandToggles,
      margin: pdfMargin,
      fontFamilyStack: editorFontStack,
    });
    if (res.mode === 'pdf-download') {
      showExportToast(`PDF "${res.fileName}" baixado!`);
    } else if (res.mode === 'pdf-share') {
      showExportToast(`PDF "${res.fileName}" pronto para salvar ou compartilhar!`);
    }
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
    doc.displayPrefs?.pageWidth ?? editorSettings.desktopWidth ?? globalAppearance.pageWidth;
  const hasPageOverride = Boolean(
    doc.displayPrefs?.fontFamily || doc.displayPrefs?.fontSize || doc.displayPrefs?.pageWidth
  );
  const editorFontMetrics = doc.displayPrefs?.fontSize
    ? getEditorFontMetrics(effectiveFontSize)
    : {
        fontSize: `${editorSettings.fontSizePx}px`,
        lineHeight: getEditorLineHeightValue(editorSettings.lineHeight),
      };
  const editorParagraphSpacing = getEditorParagraphSpacingValue(editorSettings.paragraphSpacing);
  const editorFontStack = getFontFamilyStack(effectiveFontFamily);

  const activeNavTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const canGoBack = (activeNavTab?.historyIndex ?? 0) > 0;

  const handleMobileBack = () => {
    if (canGoBack) {
      goBack();
    } else if (space) {
      setRoute({ page: 'space', id: space.id, parentDocId: doc.parentId ?? null });
    } else {
      window.dispatchEvent(new CustomEvent('zurea:open-mobile-drawer'));
    }
  };

  const handleCanvasScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const st = el.scrollTop;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const nearBottom = maxScroll > 0 && st >= maxScroll - 72;

    // Hysteresis prevents title opacity flicker around the threshold
    setScrolledPastTitle((prev) => (prev ? st > 36 : st > 64));

    if (isMobile && editorSettings.autoHideHeaderOnScroll && !focusMode) {
      const now = Date.now();
      const delta = st - lastScrollTopRef.current;

      // Never toggle header during transition cooldown or at the bottom bounce/clamp zone
      if (now >= headerToggleLockUntilRef.current && !nearBottom) {
        if (st > 88 && delta > 14 && !mobileHeaderHidden) {
          headerToggleLockUntilRef.current = now + 320;
          setMobileHeaderHidden(true);
        } else if ((delta < -14 || st < 28) && mobileHeaderHidden) {
          headerToggleLockUntilRef.current = now + 320;
          setMobileHeaderHidden(false);
        }
      } else if (st < 24 && mobileHeaderHidden) {
        headerToggleLockUntilRef.current = now + 320;
        setMobileHeaderHidden(false);
      }
    } else if (mobileHeaderHidden) {
      setMobileHeaderHidden(false);
    }
    lastScrollTopRef.current = st;
  };

  const scrollToHeadingIndex = (idx: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const nodes = container.querySelectorAll('.zurea-editor h1, .zurea-editor h2, .zurea-editor h3');
    const target = nodes[idx] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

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
    <div
      className={`h-full flex flex-col relative zurea-print-root transition-colors duration-200 ${
        focusMode ? 'zurea-focus-mode' : ''
      }`}
      style={{ background: getPageTintStyle(doc.displayPrefs?.pageTint) || 'var(--bg-canvas)' }}
    >
      {/* Mobile Minimalist Auto-Hide Header (max 3 elements: Back, Title on scroll, More ...) */}
      {!focusMode && !isSecondary && (
        <header
          className={`zurea-no-print md:hidden shrink-0 border-b flex items-center justify-between gap-2 px-2 transition-all duration-200 overflow-hidden ${
            mobileHeaderHidden
              ? 'max-h-0 opacity-0 border-transparent pointer-events-none pt-0'
              : 'min-h-12 max-h-24 opacity-100'
          }`}
          style={{
            paddingTop: mobileHeaderHidden ? 0 : 'var(--safe-top, env(safe-area-inset-top, 0px))',
            background: 'color-mix(in srgb, var(--bg-canvas) 94%, transparent)',
            borderColor: mobileHeaderHidden ? 'transparent' : 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center shrink-0">
            {showMenuInMobileHeader && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('zurea:open-mobile-drawer'))}
                aria-label="Abrir menu de espaços"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer shrink-0"
              >
                <Menu size={20} />
              </button>
            )}
            <button
              type="button"
              onClick={handleMobileBack}
              aria-label="Voltar"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer shrink-0"
            >
              <ArrowLeft size={20} />
            </button>
          </div>

          <div className="flex-1 min-w-0 text-center px-1">
            <div
              className={`truncate text-[13.5px] font-semibold text-[var(--text-primary)] transition-opacity duration-200 ${
                scrolledPastTitle ? 'opacity-100' : 'opacity-65 font-medium text-[12px] text-[var(--text-muted)]'
              }`}
            >
              {scrolledPastTitle
                ? doc.title || 'Sem título'
                : space
                  ? space.name
                  : doc.isPrivate
                    ? 'Privado'
                    : ''}
            </div>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => toggleFavorite({ kind: 'document', id: doc.id })}
              aria-label={fav ? 'Remover dos favoritos' : 'Favoritar'}
              className="min-w-[36px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] active:bg-[var(--bg-hover)] cursor-pointer shrink-0"
            >
              <Star size={17} className={fav ? 'text-amber-500 fill-amber-500' : ''} />
            </button>
            <button
              type="button"
              disabled={aiBlocked}
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('zurea:open-ai-assistant', { detail: { tab: 'note' } })
                )
              }
              aria-label={aiBlocked ? 'IA desativada por privacidade nesta nota' : 'Assistente IA nesta nota'}
              title={aiBlocked ? 'IA desativada por privacidade nesta nota' : 'Assistente IA nesta nota'}
              className="min-w-[36px] min-h-[44px] rounded-xl flex items-center justify-center active:bg-[var(--bg-hover)] cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-not-allowed"
              style={{ color: aiBlocked ? 'var(--text-muted)' : 'var(--accent)' }}
            >
              <Sparkles size={17} />
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="Histórico da nota"
              title="Histórico e versões"
              className="min-w-[36px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] active:bg-[var(--bg-hover)] cursor-pointer shrink-0"
            >
              <History size={17} />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setPagePrefsOpen((v) => !v)}
                aria-label="Personalizar página"
                title="Personalizar página"
                className={`min-w-[36px] min-h-[44px] rounded-xl flex items-center justify-center active:bg-[var(--bg-hover)] cursor-pointer shrink-0 ${
                  pagePrefsOpen || hasPageOverride
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Type size={17} />
              </button>
              {pagePrefsOpen && (
                <PagePersonalizationPopover
                  prefs={doc.displayPrefs}
                  effectiveFontFamily={effectiveFontFamily}
                  effectiveFontSize={effectiveFontSize}
                  effectivePageWidth={effectivePageWidth}
                  showPropertiesToggle
                  aiDisabled={Boolean(doc.aiDisabled)}
                  aiLockedByVault={aiLockedByVault}
                  onToggleAiDisabled={(disabled) => updateDocument(doc.id, { aiDisabled: disabled })}
                  onUpdate={(next) => updateDocument(doc.id, { displayPrefs: next })}
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileActionsSheetOpen(true)}
              aria-label="Mais ações da nota"
              className="min-w-[40px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer shrink-0"
            >
              <MoreHorizontal size={19} />
            </button>
          </div>
        </header>
      )}

      {/* Desktop Top Bar (hidden in Zen Focus Mode and on Mobile) */}
      {!focusMode && (
      <header
        className="hidden md:flex h-10 px-3 sm:px-4 items-center justify-between border-b shrink-0 text-[12.5px]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {/* Left: Calm status strip (primary view already shows full breadcrumbs in NavigationChrome) */}
        <div className="flex items-center gap-2 text-[var(--text-secondary)] min-w-0">
          {isSecondary ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)] truncate">
              <span>{doc.icon || '📄'}</span>
              <span className="truncate">{doc.title || 'Sem título'}</span>
            </span>
          ) : (
            <>
              {doc.isPrivate && (
                <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)] shrink-0">
                  <Lock size={11} />
                  Privado
                </span>
              )}
              <span
                className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)] truncate"
                title={`Última edição: ${new Date(doc.updatedAt).toLocaleString('pt-BR')}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80 shrink-0" />
                <Clock size={11.5} className="shrink-0 opacity-80" />
                <span className="truncate">Editado {formatRelativeDate(doc.updatedAt)}</span>
              </span>
            </>
          )}

          {doc.isDailyNote && doc.dailyDate && (
            <div
              className="inline-flex items-center rounded-lg border overflow-hidden ml-1 shrink-0"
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
                className="px-2 py-0.5 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-0.5 cursor-pointer transition-colors"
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
                className="px-2 py-0.5 text-[11.5px] font-medium border-x text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer transition-colors"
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
                className="px-2 py-0.5 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-0.5 cursor-pointer transition-colors"
              >
                <span className="hidden sm:inline">Próximo</span>
                <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Right: Clean, decluttered primary actions + "..." overflow menu */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleFavorite({ kind: 'document', id: doc.id })}
            title={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer transition-colors"
          >
            <Star size={14.5} className={fav ? 'text-amber-500 fill-amber-500' : ''} />
          </button>

          <button
            type="button"
            disabled={aiBlocked}
            onClick={() => {
              setExportMenuOpen(false);
              setPagePrefsOpen(false);
              setMoreMenuOpen(false);
              window.dispatchEvent(
                new CustomEvent('zurea:open-ai-assistant', { detail: { tab: 'note' } })
              );
            }}
            title={
              aiBlocked
                ? 'IA desativada por privacidade nesta nota'
                : 'Assistente IA nesta nota (Resumir, Flashcards, Organizar — Alt+I)'
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[12px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Sparkles size={14} style={{ color: aiBlocked ? 'var(--text-muted)' : 'var(--accent)' }} />
            <span className="hidden sm:inline">IA</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExportMenuOpen(false);
              setPagePrefsOpen(false);
              setMoreMenuOpen(false);
              setHistoryOpen(true);
            }}
            title="Log de edição, histórico de versões e comparação (Diff)"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[12px] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
              historyOpen ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium' : 'text-[var(--text-secondary)]'
            }`}
          >
            <History size={14} />
            <span className="hidden sm:inline">Histórico</span>
            {(doc.versions?.length ?? 0) > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                {doc.versions!.length}
              </span>
            )}
          </button>

          {/* Exportar / Imprimir Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setPagePrefsOpen(false);
                setMoreMenuOpen(false);
                setExportMenuOpen((o) => !o);
              }}
              title="Exportar / Imprimir (PDF Diagramado, Markdown, HTML Rico)"
              className={`p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
                exportMenuOpen ? 'text-[var(--accent)] bg-[var(--bg-hover)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Printer size={14.5} />
            </button>

            {exportMenuOpen && (
              <div
                data-zurea-popover="open"
                className="zurea-popover-enter fixed sm:absolute right-3 sm:right-0 top-12 sm:top-9 z-40 w-72 max-w-[calc(100vw-24px)] p-3.5 rounded-2xl border space-y-3"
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
          <input
            ref={mdInputRef}
            type="file"
            accept=".md,text/markdown,text/plain"
            onChange={handleImportMd}
            className="hidden"
          />

          {/* Page Appearance Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setExportMenuOpen(false);
                setMoreMenuOpen(false);
                setPagePrefsOpen((o) => !o);
              }}
              title="Aparência da página (Tipografia, tamanho e largura)"
              className={`p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
                pagePrefsOpen || hasPageOverride ? 'text-[var(--accent)] bg-[var(--bg-hover)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Type size={14.5} />
            </button>

            {pagePrefsOpen && (
              <PagePersonalizationPopover
                prefs={doc.displayPrefs}
                effectiveFontFamily={effectiveFontFamily}
                effectiveFontSize={effectiveFontSize}
                effectivePageWidth={effectivePageWidth}
                showPropertiesToggle
                onUpdate={(next) => updateDocument(doc.id, { displayPrefs: next })}
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => toggleFocusMode()}
            title="Modo Foco (Ctrl+\)"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer transition-colors"
          >
            <Maximize2 size={14.5} />
          </button>

          {/* Clean Overflow Menu ("Mais ações") */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setExportMenuOpen(false);
                setPagePrefsOpen(false);
                setMoreMenuOpen((o) => !o);
              }}
              title="Mais ações da página"
              aria-label="Mais ações da página"
              className={`p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
                moreMenuOpen ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <MoreHorizontal size={15} />
            </button>

            {moreMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onMouseDown={() => setMoreMenuOpen(false)}
                />
                <div
                  data-zurea-popover="open"
                  className="zurea-popover-enter fixed sm:absolute right-3 sm:right-0 top-12 sm:top-9 z-40 w-64 p-1.5 rounded-2xl border space-y-0.5 text-[12.5px]"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      window.dispatchEvent(
                        new CustomEvent('zurea:open-find-replace', { detail: { replace: true } })
                      );
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Search size={14} className="text-[var(--text-secondary)]" />
                      <span>Localizar e substituir</span>
                    </span>
                    <span className="text-[10.5px] text-[var(--text-muted)] font-mono">Ctrl+H</span>
                  </button>

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                  <button
                    type="button"
                    onClick={() => {
                      createDocument(doc.spaceId, 'Sub-documento', '📄', doc.id);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <FilePlus2 size={14} className="text-[var(--text-secondary)]" />
                    <span>Criar sub-documento</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      duplicateDocument(doc.id);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <Copy size={14} className="text-[var(--text-secondary)]" />
                    <span>Duplicar nota</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      mdInputRef.current?.click();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <Upload size={14} className="text-[var(--text-secondary)]" />
                    <span>Importar Markdown (.md)</span>
                  </button>

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                  <button
                    type="button"
                    onClick={() => {
                      const currentlyVisible = mermaidOpen ?? Boolean(doc.mermaidCode?.trim());
                      if (!currentlyVisible && !doc.mermaidCode?.trim()) {
                        updateDocument(doc.id, {
                          mermaidCode: `flowchart LR\n  A[Espaço] --> B[Banco de Dados]\n  B --> C[Tabela / Kanban / Calendário]\n  A --> D[Documento]`,
                        });
                      }
                      setMermaidOpen(!currentlyVisible);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Workflow size={14} className="text-[var(--text-secondary)]" />
                      <span>Diagrama Mermaid</span>
                    </span>
                    {(mermaidOpen ?? Boolean(doc.mermaidCode?.trim())) && (
                      <Check size={13} style={{ color: 'var(--accent)' }} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowToc((t) => !t);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ListTree size={14} className="text-[var(--text-secondary)]" />
                      <span>Sumário lateral</span>
                    </span>
                    {showToc && <Check size={13} style={{ color: 'var(--accent)' }} />}
                  </button>
                  {!isSecondary && (
                    <button
                      type="button"
                      onClick={() => {
                        openInSplit({ page: 'document', id: doc.id });
                        setMoreMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                    >
                      <Columns2 size={14} className="text-[var(--text-secondary)]" />
                      <span>Abrir em tela dividida</span>
                    </button>
                  )}

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                  {/* Informações da nota */}
                  <div
                    className="px-2.5 py-2 rounded-xl space-y-1.5 text-[11.5px]"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)] uppercase tracking-wider text-[10px]">
                      <Info size={11} />
                      <span>Informações da nota</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="rounded-lg px-2 py-1" style={{ background: 'var(--bg-canvas)' }}>
                        <div className="text-[10px] text-[var(--text-muted)]">Palavras</div>
                        <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                          {wordCount.toLocaleString('pt-BR')}
                        </div>
                      </div>
                      <div className="rounded-lg px-2 py-1" style={{ background: 'var(--bg-canvas)' }}>
                        <div className="text-[10px] text-[var(--text-muted)]">Caracteres</div>
                        <div className="font-semibold text-[var(--text-primary)] tabular-nums" title={`${charCountNoSpaces.toLocaleString('pt-BR')} sem espaços`}>
                          {charCount.toLocaleString('pt-BR')}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-0.5 text-[11px] text-[var(--text-muted)] pt-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span>Criada em:</span>
                        <span className="text-[var(--text-secondary)] tabular-nums">
                          {formatFullDateTime(doc.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Editada em:</span>
                        <span className="text-[var(--text-secondary)] tabular-nums">
                          {formatFullDateTime(doc.updatedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Leitura est.:</span>
                        <span className="text-[var(--text-secondary)]">~{readingMinutes} min</span>
                      </div>
                    </div>
                  </div>

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      deleteDocument(doc.id);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
                  >
                    <Trash2 size={14} />
                    <span>Mover para Lixeira</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Main Editor Canvas + optional TOC sidebar */}
      <div
        className="flex-1 flex min-h-0 overflow-hidden zurea-print-scroll"
        style={
          focusMode
            ? { paddingTop: 'var(--safe-top, env(safe-area-inset-top, 0px))' }
            : undefined
        }
      >
        <div
          ref={scrollContainerRef}
          onScroll={handleCanvasScroll}
          className="flex-1 overflow-y-auto overflow-x-hidden zurea-print-scroll"
        >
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
            className={`zurea-doc-canvas-pad px-4 sm:px-10 transition-all zurea-print-container ${
              focusMode ? 'py-14 sm:py-20 pb-24' : 'py-5 sm:py-9 pb-20 md:pb-12'
            }`}
          >
            <div
              className="mx-auto transition-[max-width] duration-200 zurea-print-container"
              style={{
                maxWidth: getPageWidthMax(effectivePageWidth),
                ['--editor-font-family' as string]: editorFontStack,
                ['--editor-font-size' as string]: editorFontMetrics.fontSize,
                ['--editor-line-height' as string]: editorFontMetrics.lineHeight,
                ['--editor-paragraph-spacing' as string]: editorParagraphSpacing,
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
              <div className="flex items-start gap-3 mb-3 relative">
                {!focusMode && !doc.displayPrefs?.hideIcon && (
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((o) => !o)}
                    title="Alterar ícone"
                    className={`leading-none p-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0 ${
                      isLongTitle ? 'text-2xl mt-0.5' : 'text-3xl mt-0.5'
                    }`}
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
                <textarea
                  ref={titleTextareaRef}
                  rows={1}
                  readOnly={Boolean(doc.displayPrefs?.readOnly)}
                  value={doc.title}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/\r?\n/g, ' ');
                    updateDocument(doc.id, { title: clean });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Sem título"
                  style={{ fontFamily: editorFontStack }}
                  className={`flex-1 min-w-0 font-bold tracking-tight bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none overflow-hidden break-words transition-[font-size] duration-150 ${
                    isLongTitle
                      ? 'text-[24px] sm:text-[29px] leading-[1.22]'
                      : 'text-[30px] sm:text-[36px] leading-[1.18]'
                  }`}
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
                        availableDatabases={
                          doc.isTutorial
                            ? []
                            : databases
                                .filter((db) => {
                                  const sp = spaces.find((s) => s.id === db.spaceId);
                                  return !sp || !isItemLockedAndSealed(sp, spaces, isVaultUnlocked);
                                })
                                .map((db) => {
                                  const sp = spaces.find((s) => s.id === db.spaceId);
                                  return {
                                    id: db.id,
                                    name: db.name,
                                    icon: db.icon && db.icon !== 'database' ? db.icon : undefined,
                                    color: db.color,
                                    spaceName: sp?.name,
                                    fieldsCount: db.fields.length,
                                  };
                                })
                        }
                        onMoveToDatabase={(databaseId) => {
                          const targetDb = databases.find((d) => d.id === databaseId);
                          if (!targetDb) return;
                          // Map any matching filled DocProperties into the database's fields
                          const initialValues: Record<string, import('../types/workspace').FieldValue> = {};
                          for (const p of doc.properties ?? []) {
                            if (p.value === null || p.value === undefined || p.value === '') continue;
                            const matchField = targetDb.fields.find(
                              (f) => f.name.trim().toLowerCase() === p.name.trim().toLowerCase()
                            );
                            if (matchField) {
                              initialValues[matchField.id] = p.value;
                            }
                          }
                          const stripped = stripHtml(doc.content).trim();
                          const hasCustomContent = stripped.length > 0;
                          const created = createEntity(
                            targetDb.id,
                            doc.title || 'Sem título',
                            initialValues,
                            {
                              content: hasCustomContent ? doc.content : undefined,
                              icon: doc.icon,
                            }
                          );
                          updateEntity(created.id, {
                            displayPrefs: doc.displayPrefs,
                            aiDisabled: doc.aiDisabled,
                            coverUrl:
                              doc.coverUrl ||
                              (doc.cover?.type === 'image' ? doc.cover.value : undefined),
                          });
                          purgeDocument(doc.id);
                          setRoute({ page: 'entity', id: created.id });
                        }}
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
              readOnly={Boolean(doc.displayPrefs?.readOnly)}
              aiBlocked={aiBlocked}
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

      {/* Minimalist Word Count & Reading Time Footer (Focus Mode or Editor Setting) */}
      {(focusMode || editorSettings.showWordCountFooter) && !isKeyboardOpen && (
        <div
          className="zurea-no-print fixed bottom-16 md:bottom-3 inset-x-0 flex justify-center pointer-events-none z-20"
          aria-live="polite"
        >
          <div
            className="px-3 py-0.5 rounded-full text-[11px] tracking-wide backdrop-blur-sm select-none border"
            style={{
              background: 'color-mix(in srgb, var(--bg-canvas) 82%, transparent)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            {wordCount} {wordCount === 1 ? 'palavra' : 'palavras'} · {readingMinutes} min de leitura
          </div>
        </div>
      )}

      {/* Mobile Note Actions Bottom Sheet (Organized in clear sections) */}
      <MobileBottomSheet
        open={mobileActionsSheetOpen}
        onClose={() => setMobileActionsSheetOpen(false)}
        title={doc.title || 'Sem título'}
        subtitle={`Editado ${formatRelativeDate(doc.updatedAt)} · ${wordCount} palavras`}
      >
        <div className="space-y-4 text-[13.5px]">
          {/* Section 1: Visualização */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Visualização
            </div>
            <div
              className="rounded-2xl overflow-hidden divide-y"
              style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  window.dispatchEvent(
                    new CustomEvent('zurea:open-find-replace', { detail: { replace: true } })
                  );
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-left active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="inline-flex items-center gap-3 text-[var(--text-primary)]">
                  <Search size={17} className="text-[var(--text-secondary)]" />
                  <span>Localizar e substituir</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleFavorite({ kind: 'document', id: doc.id });
                  setMobileActionsSheetOpen(false);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-left active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="inline-flex items-center gap-3 text-[var(--text-primary)]">
                  <Star size={17} className={fav ? 'text-amber-500 fill-amber-500' : 'text-[var(--text-secondary)]'} />
                  <span>{fav ? 'Remover dos favoritos' : 'Favoritar nota'}</span>
                </span>
              </button>

              <div className="px-3.5 py-3 space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tipografia da nota</span>
                  {hasPageOverride && (
                    <button
                      type="button"
                      onClick={() => updateDocument(doc.id, { displayPrefs: undefined })}
                      className="text-[11.5px] font-medium cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Herdar global
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl" style={{ background: 'var(--surface-2)' }}>
                  {(
                    [
                      { id: 'sans', label: 'Sans' },
                      { id: 'serif', label: 'Serif' },
                      { id: 'mono', label: 'Mono' },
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
                        className={`min-h-[38px] rounded-lg text-[12.5px] cursor-pointer ${
                          active ? 'font-semibold text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)]'
                        }`}
                        style={{
                          fontFamily: getFontFamilyStack(opt.id),
                          background: active ? 'var(--bg-elevated)' : 'transparent',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  window.dispatchEvent(
                    new CustomEvent('zurea:open-ai-assistant', { detail: { tab: 'note' } })
                  );
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Sparkles size={17} style={{ color: 'var(--accent)' }} />
                <span>Assistente IA (Resumir, Flashcards, Organizar)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  setEditorialCoverOpen(true);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <ImageIcon size={17} className="text-[var(--text-secondary)]" />
                <span>{activeCover ? 'Alterar capa' : 'Adicionar capa'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  toggleFocusMode();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Maximize2 size={17} className="text-[var(--text-secondary)]" />
                <span>Modo Foco (Leitura limpa)</span>
              </button>
            </div>
          </div>

          {/* Section 2: Histórico e Links */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Histórico e Links
            </div>
            <div
              className="rounded-2xl overflow-hidden divide-y"
              style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  setHistoryOpen(true);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="inline-flex items-center gap-3">
                  <History size={17} className="text-[var(--text-secondary)]" />
                  <span>Histórico Diário & Versões</span>
                </span>
                {(doc.versions?.length ?? 0) > 0 && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)]">
                    {doc.versions!.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  setMobileTocSheetOpen(true);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="inline-flex items-center gap-3">
                  <ListTree size={17} className="text-[var(--text-secondary)]" />
                  <span>Sumário (Outline)</span>
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)]">
                  {headings.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  setMobileBacklinksSheetOpen(true);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="inline-flex items-center gap-3">
                  <Link2 size={17} className="text-[var(--text-secondary)]" />
                  <span>Backlinks</span>
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)]">
                  {backlinks.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  createDocument(doc.spaceId, 'Sub-documento', '📄', doc.id);
                  setMobileActionsSheetOpen(false);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <FilePlus2 size={17} className="text-[var(--text-secondary)]" />
                <span>Criar sub-documento</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  duplicateDocument(doc.id);
                  setMobileActionsSheetOpen(false);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Copy size={17} className="text-[var(--text-secondary)]" />
                <span>Duplicar nota</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const currentlyVisible = mermaidOpen ?? Boolean(doc.mermaidCode?.trim());
                  if (!currentlyVisible && !doc.mermaidCode?.trim()) {
                    updateDocument(doc.id, {
                      mermaidCode: `flowchart LR\n  A[Espaço] --> B[Banco de Dados]\n  B --> C[Tabela / Kanban / Calendário]`,
                    });
                  }
                  setMermaidOpen(!currentlyVisible);
                  setMobileActionsSheetOpen(false);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="inline-flex items-center gap-3">
                  <Workflow size={17} className="text-[var(--text-secondary)]" />
                  <span>Diagrama Mermaid</span>
                </span>
                {(mermaidOpen ?? Boolean(doc.mermaidCode?.trim())) && (
                  <Check size={15} style={{ color: 'var(--accent)' }} />
                )}
              </button>
            </div>
          </div>

          {/* Section 3: Segurança / Cofre */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Segurança / Cofre
            </div>
            <div
              className="rounded-2xl overflow-hidden"
              style={{ background: 'var(--surface-1)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  if (!vaultEnabled) {
                    setRoute({ page: 'settings', tab: 'security' });
                    return;
                  }
                  void toggleDocumentLocked(doc.id, !doc.isLocked);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-3">
                  {doc.isLocked ? (
                    <Unlock size={17} className="text-emerald-500" />
                  ) : (
                    <Shield size={17} style={{ color: 'var(--accent)' }} />
                  )}
                  <span>
                    {!vaultEnabled
                      ? 'Configurar Cofre criptografado'
                      : doc.isLocked
                        ? 'Remover proteção do Cofre'
                        : 'Proteger nota no Cofre'}
                  </span>
                </span>
                {doc.isLocked && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium">
                    Protegida
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Section 4: Exportar */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Exportar
            </div>
            <div
              className="rounded-2xl overflow-hidden divide-y"
              style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  handlePrintPdf();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Printer size={17} className="text-[var(--text-secondary)]" />
                <span>Exportar PDF Diagramado (A4)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  handleExportMd();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Download size={17} className="text-[var(--text-secondary)]" />
                <span>Baixar Markdown (.md)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  void handleCopyMarkdown();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <FileCode2 size={17} className="text-[var(--text-secondary)]" />
                <span>Copiar como Markdown</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  void handleCopyRichHtml();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <ClipboardCopy size={17} className="text-[var(--text-secondary)]" />
                <span>Copiar como HTML Rico</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  mdInputRef.current?.click();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Upload size={17} className="text-[var(--text-secondary)]" />
                <span>Importar Markdown (.md)</span>
              </button>
            </div>
          </div>

          {/* Informações da nota (Mobile) */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Informações da nota
            </div>
            <div
              className="rounded-2xl p-3.5 space-y-2.5"
              style={{ background: 'var(--surface-1)' }}
            >
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl p-2" style={{ background: 'var(--bg-canvas)' }}>
                  <div className="text-[11px] text-[var(--text-muted)]">Palavras</div>
                  <div className="text-[14px] font-bold text-[var(--text-primary)] tabular-nums">
                    {wordCount.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="rounded-xl p-2" style={{ background: 'var(--bg-canvas)' }}>
                  <div className="text-[11px] text-[var(--text-muted)]">Caracteres</div>
                  <div className="text-[14px] font-bold text-[var(--text-primary)] tabular-nums">
                    {charCount.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="rounded-xl p-2" style={{ background: 'var(--bg-canvas)' }}>
                  <div className="text-[11px] text-[var(--text-muted)]">Leitura</div>
                  <div className="text-[14px] font-bold text-[var(--text-primary)]">
                    ~{readingMinutes}m
                  </div>
                </div>
              </div>
              <div className="space-y-1 text-[12px] text-[var(--text-muted)]">
                <div className="flex items-center justify-between">
                  <span>Criada em</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {formatFullDateTime(doc.createdAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Última edição</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {formatFullDateTime(doc.updatedAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Caracteres (sem espaços)</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {charCountNoSpaces.toLocaleString('pt-BR')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 5: Perigo */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-red-500/80">
              Perigo
            </div>
            <div
              className="rounded-2xl overflow-hidden"
              style={{ background: 'var(--surface-1)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileActionsSheetOpen(false);
                  deleteDocument(doc.id);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center gap-3 text-left text-red-500 active:bg-red-500/10 cursor-pointer"
              >
                <Trash2 size={17} />
                <span className="font-medium">Mover para Lixeira</span>
              </button>
            </div>
          </div>
        </div>
      </MobileBottomSheet>

      {/* Mobile Outline / Sumário Bottom Sheet */}
      <MobileBottomSheet
        open={mobileTocSheetOpen}
        onClose={() => setMobileTocSheetOpen(false)}
        title="Sumário"
        subtitle={headings.length > 0 ? `${headings.length} seção(ões) nesta nota` : 'Nenhum título encontrado'}
      >
        {headings.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
            Adicione títulos (H1, H2 ou H3) na nota para navegar rapidamente pelo sumário.
          </p>
        ) : (
          <div className="space-y-1">
            {headings.map((h, idx) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setMobileTocSheetOpen(false);
                  window.setTimeout(() => scrollToHeadingIndex(idx), 120);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-[13.5px] text-[var(--text-primary)] active:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                style={{ paddingLeft: `${12 + (h.level - 1) * 16}px` }}
              >
                <span className="text-[10.5px] font-mono text-[var(--text-muted)] shrink-0">
                  H{h.level}
                </span>
                <span className="truncate">{h.text}</span>
              </button>
            ))}
          </div>
        )}
      </MobileBottomSheet>

      {/* Mobile Backlinks Bottom Sheet */}
      <MobileBottomSheet
        open={mobileBacklinksSheetOpen}
        onClose={() => setMobileBacklinksSheetOpen(false)}
        title="Backlinks"
        subtitle={`${backlinks.length} ${backlinks.length === 1 ? 'referência' : 'referências'}`}
      >
        {backlinks.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
            Nenhuma página cita <code>[[{doc.title}]]</code> ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {backlinks.map((ref) => (
              <button
                key={`${ref.sourceKind}-${ref.sourceId}`}
                type="button"
                onClick={() => {
                  setMobileBacklinksSheetOpen(false);
                  setRoute(ref.route);
                }}
                className="w-full p-3.5 rounded-2xl text-left active:bg-[var(--bg-hover)] cursor-pointer"
                style={{ background: 'var(--surface-1)' }}
              >
                <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--text-primary)]">
                  <span>{ref.sourceIcon}</span>
                  <span className="truncate">{ref.sourceTitle}</span>
                </div>
                {ref.snippet && (
                  <p className="text-[12px] text-[var(--text-muted)] mt-1 line-clamp-2">
                    {ref.snippet}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </MobileBottomSheet>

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

      {/* Daily Versions (15d) & Today's Edit Log Drawer */}
      {historyOpen && (
        <DocumentHistoryDrawer
          doc={doc}
          onClose={() => setHistoryOpen(false)}
          onRestoredToast={(msg) => showExportToast(msg)}
        />
      )}
    </div>
  );
};
