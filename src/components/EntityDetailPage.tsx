import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Database as DbIcon,
  Star,
  Trash2,
  Plus,
  X,
  ExternalLink,
  Clock,
  Columns2,
  Link2,
  Smile,
  Image as ImageIcon,
  FileText,
  ChevronsRight,
  Maximize2,
  Check,
  MoreHorizontal,
  Sparkles,
  Type,
  Printer,
  Lock,
  Copy,
  FilePlus2,
  Upload,
  GitBranch,
  ListTree,
  Search,
  Info,
} from 'lucide-react';
import { aiMarkdownToHtml } from '../core/ai/contextRag';
import { exportNoteToPdf } from '../core/export/pdfExporter';
import { isAiBlockedForEntity } from '../core/ai/aiService';
import {
  getCoverHeightClass,
  getPageTintStyle,
  getPageWidthClass,
  PagePersonalizationPopover,
} from './PagePersonalizationPopover';
import { getFontFamilyStack, resolveAppearance } from '../utils/appearance';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useAuth } from '../store/AuthContext';
import { RichTextEditor } from './RichTextEditor';
import { evaluateFormulaDetailed } from '../utils/formulas';
import { evaluateRollup } from '../core/database/rollupEngine';
import { getBacklinksForTitle } from '../utils/backlinks';
import { FieldDefinition, FieldType } from '../types/workspace';
import { uid } from '../utils/id';
import {
  CoverBanner,
  CoverPickerPopover,
  IconPickerPopover,
  NOTION_OPTION_COLORS,
  PropertyTypeIcon,
} from './NotionMediaPickers';
import { useRouteScrollRestoration } from '../core/navigation/routeViewState';

const FIELD_TYPE_OPTIONS: { type: FieldType; label: string }[] = [
  { type: 'text', label: 'Texto' },
  { type: 'number', label: 'Número' },
  { type: 'select', label: 'Seleção (Status)' },
  { type: 'multi-select', label: 'Multi-seleção' },
  { type: 'date', label: 'Data' },
  { type: 'checkbox', label: 'Checkbox' },
  { type: 'url', label: 'URL' },
  { type: 'rollup', label: 'Rollup' },
  { type: 'formula', label: 'Fórmula' },
];

function formatNotionTimestamp(iso: string, lang: 'pt' | 'en'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function isStatusLikeField(name: string): boolean {
  const n = name.toLowerCase();
  return n.includes('status') || n.includes('estado') || n.includes('etapa') || n.includes('fase');
}

export const EntityDetailPage: React.FC<{
  entityId: string;
  isSecondary?: boolean;
  isPeek?: boolean;
  onClosePeek?: () => void;
  onExpandFull?: () => void;
}> = ({ entityId, isSecondary, isPeek, onClosePeek, onExpandFull }) => {
  const setRoute = useNavigationStore((s) => s.setRoute);
  const openInSplit = useNavigationStore((s) => s.openInSplit);
  const entity = useDatabaseStore(
    (s) => s.entities.find((e) => e.id === entityId && !e.deletedAt) ?? null
  );
  const entities = useDatabaseStore((s) => s.entities);
  const databases = useDatabaseStore((s) => s.databases);
  const updateEntity = useDatabaseStore((s) => s.updateEntity);
  const createEntity = useDatabaseStore((s) => s.createEntity);
  const setEntityFieldValue = useDatabaseStore((s) => s.setEntityFieldValue);
  const toggleRelationLink = useDatabaseStore((s) => s.toggleRelationLink);
  const runActionButton = useDatabaseStore((s) => s.runActionButton);
  const deleteEntity = useDatabaseStore((s) => s.deleteEntity);
  const addField = useDatabaseStore((s) => s.addField);
  const updateField = useDatabaseStore((s) => s.updateField);
  const deleteField = useDatabaseStore((s) => s.deleteField);

  const spaces = useKnowledgeStore((s) => s.spaces);
  const documents = useKnowledgeStore((s) => s.documents);
  const createDocument = useKnowledgeStore((s) => s.createDocument);
  const threads = useKnowledgeStore((s) => s.comments[entityId]) ?? [];
  const customTemplates = useKnowledgeStore((s) => s.customTemplates);
  const fav = useKnowledgeStore((s) =>
    s.favorites.some((f) => f.kind === 'entity' && f.id === entityId)
  );
  const addCommentThreadRaw = useKnowledgeStore((s) => s.addCommentThread);
  const toggleResolveCommentThread = useKnowledgeStore((s) => s.toggleResolveCommentThread);
  const deleteCommentThread = useKnowledgeStore((s) => s.deleteCommentThread);
  const toggleFavorite = useKnowledgeStore((s) => s.toggleFavorite);

  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const theme = useWorkspaceSyncStore((s) => s.theme);
  const settings = useWorkspaceSyncStore((s) => s.settings);
  const lang = useWorkspaceSyncStore((s) => s.settings?.language ?? 'pt');
  const toggleFocusMode = useNavigationStore((s) => s.toggleFocusMode);
  const addCommentThread = (docKey: string, quote: string, firstText: string) =>
    addCommentThreadRaw(
      docKey,
      quote,
      firstText,
      useWorkspaceSyncStore.getState().workspaceName || 'Você'
    );
  const { user } = useAuth();

  const [openPickerFieldId, setOpenPickerFieldId] = useState<string | null>(null);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [showAddProp, setShowAddProp] = useState(false);
  const [newPropName, setNewPropName] = useState('');
  const [newPropType, setNewPropType] = useState<FieldType>('select');
  const [editingPropId, setEditingPropId] = useState<string | null>(null);
  const [editingPropName, setEditingPropName] = useState('');
  const [commentDraft, setCommentDraft] = useState('');
  const [showEmptyHelper, setShowEmptyHelper] = useState(true);
  const [showBacklinks, setShowBacklinks] = useState(false);
  const [pagePrefsOpen, setPagePrefsOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);

  const pickerContainerRef = useRef<HTMLDivElement | null>(null);
  const titleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mdInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  useRouteScrollRestoration(scrollContainerRef, `#/entity/${entityId}`);

  const entityHeadings = useMemo(() => {
    const html = entity?.content || '';
    if (!html) return [] as Array<{ level: number; text: string; index: number }>;
    const matches: Array<{ level: number; text: string; index: number }> = [];
    const regex = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;
    let m: RegExpExecArray | null;
    let idx = 0;
    while ((m = regex.exec(html)) !== null) {
      const text = m[2].replace(/<[^>]+>/g, '').trim();
      if (text) {
        matches.push({ level: Number(m[1]), text, index: idx });
      }
      idx += 1;
    }
    return matches;
  }, [entity?.content]);

  const isLongTitle = (entity?.name || '').trim().length > 36;
  const globalAppearance = resolveAppearance(theme, settings);
  const prefs = entity?.displayPrefs;
  const effectiveFontFamily = prefs?.fontFamily ?? globalAppearance.fontFamily;
  const effectiveFontSize = prefs?.fontSize ?? globalAppearance.fontSize;
  const effectivePageWidth = prefs?.pageWidth ?? globalAppearance.pageWidth;
  const editorFontStack = getFontFamilyStack(effectiveFontFamily);
  const pageTintBg = getPageTintStyle(prefs?.pageTint);
  const fontScaleClass =
    effectiveFontSize === 'sm'
      ? 'text-[14px]'
      : effectiveFontSize === 'lg'
        ? 'text-[17.5px]'
        : 'text-[15.5px]';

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
  }, [entity?.id, entity?.name, isLongTitle]);

  useEffect(() => {
    if (!openPickerFieldId) return;
    const onDown = (e: MouseEvent) => {
      if (pickerContainerRef.current && !pickerContainerRef.current.contains(e.target as Node)) {
        setOpenPickerFieldId(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [openPickerFieldId]);

  if (!initialized) return null;
  if (!entity) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        Registro não encontrado.
      </div>
    );
  }

  const db = databases.find((d) => d.id === entity.databaseId);
  const space = db ? spaces.find((s) => s.id === db.spaceId) : null;
  const aiLockedByVault = Boolean(space?.isLocked);
  const aiBlocked = isAiBlockedForEntity(entity, databases, spaces);
  const backlinks = getBacklinksForTitle(entity.name, entity.id, {
    documents,
    entities,
  } as import('../types/workspace').WorkspaceState);

  const isEmptyContent =
    !entity.content ||
    entity.content.trim() === '' ||
    entity.content.trim() === '<p></p>' ||
    entity.content.trim() === '<p><br></p>';

  const userInitials = (user?.name || 'Z')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleAddProperty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !newPropName.trim()) return;
    const defaultOptions =
      newPropType === 'select' || newPropType === 'multi-select'
        ? [
            { id: uid('opt'), label: 'A fazer', color: '#EF4444' },
            { id: uid('opt'), label: 'Em progresso', color: '#3B82F6' },
            { id: uid('opt'), label: 'Concluído', color: '#10B981' },
          ]
        : undefined;
    addField(db.id, {
      name: newPropName.trim(),
      type: newPropType,
      options: defaultOptions,
    });
    setNewPropName('');
    setShowAddProp(false);
  };

  const handleCreateOptionInline = (field: FieldDefinition) => {
    if (!db || !newOptionLabel.trim()) return;
    const existing = field.options ?? [];
    const color = NOTION_OPTION_COLORS[existing.length % NOTION_OPTION_COLORS.length];
    const newOpt = { id: uid('opt'), label: newOptionLabel.trim(), color };
    updateField(db.id, field.id, { options: [...existing, newOpt] });
    if (field.type === 'select') {
      setEntityFieldValue(entity.id, field.id, newOpt.id);
    } else if (field.type === 'multi-select') {
      const prev = Array.isArray(entity.values[field.id])
        ? (entity.values[field.id] as string[])
        : [];
      setEntityFieldValue(entity.id, field.id, [...prev, newOpt.id]);
    }
    setNewOptionLabel('');
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentDraft.trim()) return;
    addCommentThread(entity.id, entity.name, commentDraft.trim());
    setCommentDraft('');
  };

  const handleImportMdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const importedHtml = aiMarkdownToHtml(text);
      const current = entity.content?.trim() || '';
      const combined =
        current && current !== '<p></p>' && current !== '<p><br></p>'
          ? `${current}<hr />${importedHtml}`
          : importedHtml;
      updateEntity(entity.id, { content: combined });
      setShowEmptyHelper(false);
    } catch {
      // ignore read failure
    }
  };

  const handleScrollToHeading = (headingIndex: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const nodes = container.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3');
    const target = nodes[headingIndex] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div
      className="h-full flex flex-col transition-colors duration-200"
      style={{ background: pageTintBg || 'var(--bg-canvas)' }}
    >
      {/* Top Bar (shown on Desktop or when inside Side-Peek; Mobile full page uses unified PageHeader) */}
      <header
        className={`${
          isPeek ? 'flex' : 'hidden md:flex'
        } h-11 px-3 sm:px-4 items-center justify-between shrink-0 text-[13px] border-b relative`}
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 text-[var(--text-secondary)] min-w-0">
          {isPeek && (
            <div className="flex items-center gap-0.5 mr-1">
              <button
                type="button"
                onClick={onClosePeek}
                title="Fechar visualização lateral"
                className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronsRight size={16} />
              </button>
              <button
                type="button"
                onClick={onExpandFull}
                title="Abrir em página inteira"
                className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Maximize2 size={14} />
              </button>
            </div>
          )}

          {!isPeek && (
            <>
              <span>{space?.icon ?? '📁'}</span>
              <span className="hidden sm:inline truncate">{space?.name ?? 'Space'}</span>
              <span className="text-[var(--text-muted)] hidden sm:inline">/</span>
            </>
          )}
          {db && (
            <button
              type="button"
              onClick={() => setRoute({ page: 'database', id: db.id, tab: 'fields' })}
              className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <DbIcon size={13} style={{ color: db.color }} />
              <span className="truncate">{db.name}</span>
            </button>
          )}
          <span className="text-[var(--text-muted)]">/</span>
          <span className="truncate font-medium text-[var(--text-primary)]">
            {entity.icon ? `${entity.icon} ` : ''}
            {entity.name}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => toggleFavorite({ kind: 'entity', id: entity.id })}
            title="Favoritar"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Star size={14.5} className={fav ? 'text-amber-500 fill-amber-500' : ''} />
          </button>

          <button
            type="button"
            disabled={aiBlocked}
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('zurea:open-ai-assistant', {
                  detail: { tab: 'note', entityId: entity.id },
                })
              )
            }
            title={
              aiBlocked
                ? 'IA desativada por privacidade neste item'
                : 'Assistente IA neste item (Resumir, Flashcards, Tarefas — Alt+I)'
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Sparkles size={14} style={{ color: aiBlocked ? 'var(--text-muted)' : 'var(--accent)' }} />
            <span className="hidden sm:inline">IA</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void exportNoteToPdf({
                title: entity.name || 'Sem título',
                icon: entity.icon,
                htmlContent: entity.content || '',
                subtitle: `${db ? `${db.name} · ` : ''}Atualizado em ${new Date(entity.updatedAt).toLocaleString('pt-BR')}`,
                coverUrl: entity.coverUrl,
                fontFamilyStack: editorFontStack,
              })
            }
            title="Imprimir / Salvar PDF"
            className="hidden sm:inline-flex p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Printer size={14.5} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                setPagePrefsOpen((v) => !v);
              }}
              title="Personalizar página (Tipografia, largura, cor de papel, leitura)"
              className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
                pagePrefsOpen || prefs
                  ? 'text-[var(--accent)] bg-[var(--bg-hover)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Type size={14.5} />
            </button>
            {pagePrefsOpen && (
              <PagePersonalizationPopover
                prefs={prefs}
                effectiveFontFamily={effectiveFontFamily}
                effectiveFontSize={effectiveFontSize}
                effectivePageWidth={effectivePageWidth}
                showPropertiesToggle
                showCommentsToggle
                aiDisabled={Boolean(entity.aiDisabled)}
                aiLockedByVault={aiLockedByVault}
                onToggleAiDisabled={(disabled) => updateEntity(entity.id, { aiDisabled: disabled })}
                onUpdate={(next) => updateEntity(entity.id, { displayPrefs: next })}
              />
            )}
          </div>

          {!isPeek && (
            <button
              type="button"
              onClick={toggleFocusMode}
              title="Modo Foco (Ctrl+\)"
              className="hidden sm:inline-flex p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Maximize2 size={14} />
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setPagePrefsOpen(false);
                setMoreMenuOpen((v) => !v);
              }}
              title="Mais opções"
              className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
                moreMenuOpen ? 'text-[var(--accent)] bg-[var(--bg-hover)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <MoreHorizontal size={15} />
            </button>

            {moreMenuOpen && (
              <div
                className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border shadow-xl py-1.5 z-50 text-[13px]"
                style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--toolbar-border)', boxShadow: 'var(--shadow-float)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    window.dispatchEvent(
                      new CustomEvent('zurea:open-find-replace', { detail: { replace: true } })
                    );
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Search size={14} className="text-[var(--text-muted)] shrink-0" />
                    <span>Localizar e substituir</span>
                  </span>
                  <span className="text-[10.5px] text-[var(--text-muted)] font-mono">Ctrl+H</span>
                </button>

                <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                <button
                  type="button"
                  onClick={() => {
                    const sub = createDocument(
                      db?.spaceId ?? null,
                      `Sub-documento de ${entity.name || 'Sem título'}`,
                      '📄',
                      null,
                      { navigate: false }
                    );
                    const linkHtml = `<p><span data-wiki-link="" data-target-id="${sub.id}" data-target-type="document" data-label="${sub.title.replace(/"/g, '&quot;')}">[[${sub.title}]]</span></p>`;
                    const current = entity.content?.trim() || '';
                    updateEntity(entity.id, {
                      content: current && current !== '<p></p>' ? `${current}${linkHtml}` : linkHtml,
                    });
                    setMoreMenuOpen(false);
                    if (isPeek && onClosePeek) onClosePeek();
                    setRoute({ page: 'document', id: sub.id });
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <FilePlus2 size={14} className="text-[var(--text-muted)] shrink-0" />
                  <span>Criar sub-documento</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const copy = createEntity(
                      entity.databaseId,
                      `${entity.name || 'Sem título'} (cópia)`,
                      { ...entity.values },
                      {
                        skipDefaultTemplate: true,
                        content: entity.content,
                        icon: entity.icon,
                      }
                    );
                    if (entity.coverUrl || entity.displayPrefs) {
                      updateEntity(copy.id, {
                        coverUrl: entity.coverUrl,
                        displayPrefs: entity.displayPrefs ? { ...entity.displayPrefs } : undefined,
                      });
                    }
                    setMoreMenuOpen(false);
                    if (isPeek && onClosePeek) onClosePeek();
                    setRoute({ page: 'entity', id: copy.id });
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Copy size={14} className="text-[var(--text-muted)] shrink-0" />
                  <span>Duplicar nota</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    mdInputRef.current?.click();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Upload size={14} className="text-[var(--text-muted)] shrink-0" />
                  <span>Importar Markdown (.md)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const starter =
                      '<div data-mermaid-block="" data-code="graph TD&#10;  A[Início] --> B[Processo]&#10;  B --> C[Conclusão]"></div><p></p>';
                    const current = entity.content?.trim() || '';
                    updateEntity(entity.id, {
                      content: current && current !== '<p></p>' ? `${current}${starter}` : starter,
                    });
                    setShowEmptyHelper(false);
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <GitBranch size={14} className="text-[var(--text-muted)] shrink-0" />
                  <span>Diagrama Mermaid</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOutlineOpen((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <ListTree size={14} className="text-[var(--text-muted)] shrink-0" />
                    <span>Sumário lateral</span>
                  </span>
                  {outlineOpen && <Check size={13} style={{ color: 'var(--accent)' }} />}
                </button>

                {!isSecondary && (
                  <button
                    type="button"
                    onClick={() => {
                      openInSplit({ page: 'entity', id: entity.id });
                      setMoreMenuOpen(false);
                      if (isPeek && onClosePeek) onClosePeek();
                    }}
                    className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Columns2 size={14} className="text-[var(--text-muted)] shrink-0" />
                    <span>Abrir em tela dividida</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void exportNoteToPdf({
                      title: entity.name || 'Sem título',
                      icon: entity.icon,
                      htmlContent: entity.content || '',
                      subtitle: `${db ? `${db.name} · ` : ''}Atualizado em ${new Date(entity.updatedAt).toLocaleString('pt-BR')}`,
                      coverUrl: entity.coverUrl,
                      fontFamilyStack: editorFontStack,
                    });
                  }}
                  className="sm:hidden w-full px-3 py-2 flex items-center gap-2.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Printer size={14} className="text-[var(--text-muted)] shrink-0" />
                  <span>Imprimir / Salvar PDF</span>
                </button>

                <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                {/* Informações da nota */}
                {(() => {
                  const plain = (entity.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
                  const chars = plain.length;
                  const fmt = (iso?: string) => {
                    if (!iso) return '—';
                    const d = new Date(iso);
                    return Number.isNaN(d.getTime())
                      ? '—'
                      : d.toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                  };
                  return (
                    <div
                      className="mx-1.5 px-2.5 py-2 rounded-xl space-y-1.5 text-[11.5px]"
                      style={{ background: 'var(--surface-1)' }}
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)] uppercase tracking-wider text-[10px]">
                        <Info size={11} />
                        <span>Informações</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="rounded-lg px-2 py-1" style={{ background: 'var(--bg-canvas)' }}>
                          <div className="text-[10px] text-[var(--text-muted)]">Palavras</div>
                          <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                            {words.toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <div className="rounded-lg px-2 py-1" style={{ background: 'var(--bg-canvas)' }}>
                          <div className="text-[10px] text-[var(--text-muted)]">Caracteres</div>
                          <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                            {chars.toLocaleString('pt-BR')}
                          </div>
                        </div>
                      </div>
                      <div className="space-y-0.5 text-[11px] text-[var(--text-muted)]">
                        <div className="flex items-center justify-between gap-2">
                          <span>Criada em:</span>
                          <span className="text-[var(--text-secondary)] tabular-nums">{fmt(entity.createdAt)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>Editada em:</span>
                          <span className="text-[var(--text-secondary)] tabular-nums">{fmt(entity.updatedAt)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    deleteEntity(entity.id);
                    if (isPeek && onClosePeek) {
                      onClosePeek();
                    } else {
                      setRoute({ page: 'home' });
                    }
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-red-500 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 size={14} className="shrink-0" />
                  <span>Mover para Lixeira</span>
                </button>
              </div>
            )}
          </div>

          <input
            ref={mdInputRef}
            type="file"
            accept=".md,.markdown,text/markdown,text/plain"
            className="hidden"
            onChange={handleImportMdFile}
          />
        </div>
      </header>

      {/* Scrollable Page Content + Optional Outline Sidebar */}
      <div
        className="flex-1 min-h-0 flex overflow-hidden relative"
        onClick={() => {
          if (pagePrefsOpen) setPagePrefsOpen(false);
          if (moreMenuOpen) setMoreMenuOpen(false);
        }}
      >
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
        {/* Optional Cover Image */}
        {entity.coverUrl && (
          <CoverBanner
            coverUrl={entity.coverUrl}
            heightClass={getCoverHeightClass(prefs?.coverHeight)}
            onChangeCover={() => setShowCoverPicker(true)}
            onRemoveCover={() => updateEntity(entity.id, { coverUrl: undefined })}
          />
        )}

        <div
          className={`mx-auto px-4 sm:px-14 py-5 sm:py-8 ${getPageWidthClass(effectivePageWidth, isPeek)} ${fontScaleClass}`}
          style={{ fontFamily: editorFontStack }}
        >
          {prefs?.readOnly && (
            <div className="mb-3 px-3 py-1.5 rounded-xl border text-[12px] inline-flex items-center gap-1.5 text-[var(--text-secondary)]" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <Lock size={12} style={{ color: 'var(--accent)' }} />
              <span>Página travada (Modo leitura)</span>
              <button
                type="button"
                onClick={() => updateEntity(entity.id, { displayPrefs: { ...prefs, readOnly: false } })}
                className="ml-1 font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                Destravar
              </button>
            </div>
          )}

          {/* Notion Hover Controls (Add icon / Add cover) */}
          <div className="group/header">
            <div className="flex items-center gap-2 mb-2 min-h-[24px] opacity-60 hover:opacity-100 transition-opacity">
              {!entity.icon && !prefs?.hideIcon && (
                <button
                  type="button"
                  onClick={() => setShowIconPicker(true)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] cursor-pointer"
                >
                  <Smile size={13} />
                  Adicionar ícone
                </button>
              )}
              {!entity.coverUrl && (
                <button
                  type="button"
                  onClick={() => setShowCoverPicker(true)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] cursor-pointer"
                >
                  <ImageIcon size={13} />
                  Adicionar capa
                </button>
              )}
            </div>

            {/* Large Page Icon */}
            {entity.icon && !prefs?.hideIcon && (
              <div className={entity.coverUrl ? '-mt-12 mb-2 relative z-10' : 'mb-2'}>
                <button
                  type="button"
                  onClick={() => setShowIconPicker(true)}
                  title="Alterar ícone"
                  className="text-5xl leading-none p-1.5 rounded-xl hover:bg-[var(--bg-hover)]/70 transition-colors cursor-pointer"
                >
                  {entity.icon}
                </button>
              </div>
            )}

            {/* Page Title (auto-wrapping & 20% smaller when long) */}
            <textarea
              ref={titleTextareaRef}
              rows={1}
              readOnly={Boolean(prefs?.readOnly)}
              value={entity.name}
              onChange={(e) => {
                const clean = e.target.value.replace(/\r?\n/g, ' ');
                updateEntity(entity.id, { name: clean });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              placeholder="Sem título"
              style={{ fontFamily: editorFontStack }}
              className={`w-full font-bold tracking-tight bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/50 mb-4 resize-none overflow-hidden break-words transition-[font-size] duration-150 ${
                isLongTitle
                  ? 'text-[24px] sm:text-[29px] leading-[1.22]'
                  : 'text-[30px] sm:text-[36px] leading-[1.18]'
              }`}
            />
          </div>

          {/* Fibery Action Buttons (if configured) */}
          {db && (db.buttons ?? []).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-4">
              {(db.buttons ?? []).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => runActionButton(entity.id, btn)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <span>{btn.icon}</span>
                  <span>{btn.name}</span>
                </button>
              ))}
            </div>
          )}

          {/* NOTION-STYLE PROPERTIES LIST */}
          {db && (
            <div className="space-y-0.5 mb-4">
              {db.fields.map((field) => {
                const val = entity.values[field.id];
                const isPickerOpen = openPickerFieldId === field.id;
                const statusDot = isStatusLikeField(field.name);

                return (
                  <div
                    key={field.id}
                    className="flex items-start sm:items-center min-h-[34px] text-[13.5px] group/prop"
                  >
                    {/* Left Column: Icon + Property Name */}
                    <div className="w-36 sm:w-44 shrink-0 pr-2 py-1 flex items-center gap-2 text-[var(--text-secondary)]">
                      <PropertyTypeIcon
                        type={field.type}
                        size={14}
                        className="text-[var(--text-muted)] shrink-0"
                      />
                      {editingPropId === field.id ? (
                        <input
                          type="text"
                          value={editingPropName}
                          autoFocus
                          onChange={(e) => setEditingPropName(e.target.value)}
                          onBlur={() => {
                            if (editingPropName.trim()) {
                              updateField(db.id, field.id, { name: editingPropName.trim() });
                            }
                            setEditingPropId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editingPropName.trim()) {
                                updateField(db.id, field.id, { name: editingPropName.trim() });
                              }
                              setEditingPropId(null);
                            } else if (e.key === 'Escape') {
                              setEditingPropId(null);
                            }
                          }}
                          className="w-full px-1 py-0.5 text-[13px] rounded border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--accent)' }}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPropId(field.id);
                            setEditingPropName(field.name);
                          }}
                          title="Clique para renomear propriedade"
                          className="truncate text-left hover:bg-[var(--bg-hover)] px-1 py-0.5 -ml-1 rounded transition-colors cursor-pointer flex-1"
                        >
                          {field.name}
                        </button>
                      )}
                      {!field.isSystem && (
                        <button
                          type="button"
                          onClick={() => deleteField(db.id, field.id)}
                          title="Remover propriedade do database"
                          className="opacity-0 group-hover/prop:opacity-100 p-0.5 rounded text-[var(--text-muted)] hover:text-red-500 cursor-pointer transition-opacity"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>

                    {/* Right Column: Notion Value Cell */}
                    <div
                      className="flex-1 min-w-0 relative"
                      ref={isPickerOpen ? pickerContainerRef : undefined}
                    >
                      {/* FORMULA */}
                      {field.type === 'formula' && (() => {
                        const res = evaluateFormulaDetailed(field.formulaExpression, entity, db, {
                          allDatabases: databases,
                          allEntities: entities,
                        });
                        return (
                          <div
                            className={`px-2 py-1 rounded-md text-[13px] font-mono ${
                              res.isError
                                ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {res.value}
                          </div>
                        );
                      })()}

                      {/* ROLLUP */}
                      {field.type === 'rollup' && (() => {
                        const r = evaluateRollup(entity, field, db, databases, entities);
                        if (r.kind === 'percent') {
                          const pct = Math.max(0, Math.min(100, r.percentValue ?? 0));
                          return (
                            <div className="px-2 py-1 flex items-center gap-2.5">
                              <div
                                className="w-24 h-2 rounded-full overflow-hidden"
                                style={{ background: 'var(--bg-subtle)' }}
                              >
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{ width: `${pct}%`, background: 'var(--accent)' }}
                                />
                              </div>
                              <span className="text-[12.5px] font-mono font-medium text-[var(--text-primary)]">
                                {r.formatted}
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div
                            className={`px-2 py-1 rounded-md text-[13px] font-mono ${
                              r.kind === 'error'
                                ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {r.formatted}
                          </div>
                        );
                      })()}

                      {/* TEXT */}
                      {field.type === 'text' && (
                        <input
                          type="text"
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => setEntityFieldValue(entity.id, field.id, e.target.value)}
                          placeholder="Vazio"
                          className="w-full px-2 py-1 rounded-md bg-transparent hover:bg-[var(--bg-hover)]/60 focus:bg-[var(--bg-hover)]/80 outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 transition-colors"
                        />
                      )}

                      {/* NUMBER */}
                      {field.type === 'number' && (
                        <input
                          type="number"
                          value={typeof val === 'number' ? val : ''}
                          onChange={(e) =>
                            setEntityFieldValue(
                              entity.id,
                              field.id,
                              e.target.value === '' ? null : Number(e.target.value)
                            )
                          }
                          placeholder="Vazio"
                          className="w-full px-2 py-1 rounded-md bg-transparent hover:bg-[var(--bg-hover)]/60 focus:bg-[var(--bg-hover)]/80 outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 transition-colors"
                        />
                      )}

                      {/* URL */}
                      {field.type === 'url' && (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)]/60 transition-colors">
                          <input
                            type="url"
                            value={typeof val === 'string' ? val : ''}
                            onChange={(e) => setEntityFieldValue(entity.id, field.id, e.target.value)}
                            placeholder="Vazio"
                            className="flex-1 bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 underline decoration-[var(--border-strong)]"
                          />
                          {typeof val === 'string' && val && (
                            <a
                              href={val}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[var(--text-muted)] hover:text-[var(--accent)]"
                            >
                              <ExternalLink size={13} />
                            </a>
                          )}
                        </div>
                      )}

                      {/* DATE */}
                      {field.type === 'date' && (
                        <input
                          type="date"
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => setEntityFieldValue(entity.id, field.id, e.target.value)}
                          className="px-2 py-1 rounded-md bg-transparent hover:bg-[var(--bg-hover)]/60 outline-none text-[var(--text-primary)] cursor-pointer transition-colors"
                        />
                      )}

                      {/* CHECKBOX */}
                      {field.type === 'checkbox' && (
                        <div className="px-2 py-1">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => setEntityFieldValue(entity.id, field.id, e.target.checked)}
                            className="w-4 h-4 accent-[var(--accent)] cursor-pointer rounded"
                          />
                        </div>
                      )}

                      {/* SELECT (Notion pill + dropdown popover) */}
                      {field.type === 'select' && (() => {
                        const selectedOpt = (field.options ?? []).find((o) => o.id === val);
                        return (
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setNewOptionLabel('');
                                setOpenPickerFieldId(isPickerOpen ? null : field.id);
                              }}
                              className="w-full min-h-[30px] px-2 py-1 rounded-md text-left hover:bg-[var(--bg-hover)]/60 transition-colors flex items-center cursor-pointer"
                            >
                              {selectedOpt ? (
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[12.5px] font-medium ${
                                    statusDot ? 'rounded-full' : 'rounded-[5px]'
                                  }`}
                                  style={{
                                    background: `${selectedOpt.color}22`,
                                    color: selectedOpt.color,
                                  }}
                                >
                                  {statusDot && (
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ background: selectedOpt.color }}
                                    />
                                  )}
                                  {selectedOpt.label}
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)]/60">Vazio</span>
                              )}
                            </button>

                            {isPickerOpen && (
                              <div
                                className="absolute left-0 top-9 z-30 w-64 rounded-xl border p-2 space-y-1.5"
                                style={{
                                  background: 'var(--toolbar-bg)',
                                  borderColor: 'var(--toolbar-border)',
                                  boxShadow: 'var(--shadow-float)',
                                }}
                              >
                                <div className="text-[11px] font-medium text-[var(--text-muted)] px-1.5">
                                  Selecione ou crie uma opção
                                </div>
                                <div className="max-h-48 overflow-y-auto space-y-0.5">
                                  {(field.options ?? []).map((opt) => {
                                    const active = val === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                          setEntityFieldValue(entity.id, field.id, active ? null : opt.id);
                                          setOpenPickerFieldId(null);
                                        }}
                                        className="w-full flex items-center justify-between px-1.5 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                                      >
                                        <span
                                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[12px] font-medium ${
                                            statusDot ? 'rounded-full' : 'rounded-[5px]'
                                          }`}
                                          style={{
                                            background: `${opt.color}22`,
                                            color: opt.color,
                                          }}
                                        >
                                          {statusDot && (
                                            <span
                                              className="w-2 h-2 rounded-full"
                                              style={{ background: opt.color }}
                                            />
                                          )}
                                          {opt.label}
                                        </span>
                                        {active && <Check size={13} className="text-[var(--accent)]" />}
                                      </button>
                                    );
                                  })}
                                </div>

                                <div
                                  className="pt-1.5 border-t flex items-center gap-1"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  <input
                                    type="text"
                                    value={newOptionLabel}
                                    onChange={(e) => setNewOptionLabel(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleCreateOptionInline(field);
                                      }
                                    }}
                                    placeholder="Nova opção..."
                                    className="flex-1 px-2 py-1 text-[12px] rounded-md bg-[var(--bg-canvas)] border outline-none text-[var(--text-primary)]"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleCreateOptionInline(field)}
                                    className="px-2 py-1 rounded-md text-[12px] font-medium text-white cursor-pointer"
                                    style={{ background: 'var(--accent)' }}
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* MULTI-SELECT */}
                      {field.type === 'multi-select' && (() => {
                        const arr = Array.isArray(val) ? (val as string[]) : [];
                        const selectedOpts = (field.options ?? []).filter((o) => arr.includes(o.id));
                        return (
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setNewOptionLabel('');
                                setOpenPickerFieldId(isPickerOpen ? null : field.id);
                              }}
                              className="w-full min-h-[30px] px-2 py-1 rounded-md text-left hover:bg-[var(--bg-hover)]/60 transition-colors flex flex-wrap items-center gap-1 cursor-pointer"
                            >
                              {selectedOpts.length > 0 ? (
                                selectedOpts.map((opt) => (
                                  <span
                                    key={opt.id}
                                    className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[12.5px] font-medium"
                                    style={{ background: `${opt.color}22`, color: opt.color }}
                                  >
                                    {opt.label}
                                  </span>
                                ))
                              ) : (
                                <span className="text-[var(--text-muted)]/60">Vazio</span>
                              )}
                            </button>

                            {isPickerOpen && (
                              <div
                                className="absolute left-0 top-9 z-30 w-64 rounded-xl border p-2 space-y-1.5"
                                style={{
                                  background: 'var(--toolbar-bg)',
                                  borderColor: 'var(--toolbar-border)',
                                  boxShadow: 'var(--shadow-float)',
                                }}
                              >
                                <div className="max-h-48 overflow-y-auto space-y-0.5">
                                  {(field.options ?? []).map((opt) => {
                                    const active = arr.includes(opt.id);
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                          const next = active
                                            ? arr.filter((id) => id !== opt.id)
                                            : [...arr, opt.id];
                                          setEntityFieldValue(entity.id, field.id, next);
                                        }}
                                        className="w-full flex items-center justify-between px-1.5 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                                      >
                                        <span
                                          className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[12px] font-medium"
                                          style={{ background: `${opt.color}22`, color: opt.color }}
                                        >
                                          {opt.label}
                                        </span>
                                        {active && <Check size={13} className="text-[var(--accent)]" />}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div
                                  className="pt-1.5 border-t flex items-center gap-1"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  <input
                                    type="text"
                                    value={newOptionLabel}
                                    onChange={(e) => setNewOptionLabel(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleCreateOptionInline(field);
                                      }
                                    }}
                                    placeholder="Nova opção..."
                                    className="flex-1 px-2 py-1 text-[12px] rounded-md bg-[var(--bg-canvas)] border outline-none text-[var(--text-primary)]"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleCreateOptionInline(field)}
                                    className="px-2 py-1 rounded-md text-[12px] font-medium text-white cursor-pointer"
                                    style={{ background: 'var(--accent)' }}
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* RELATION */}
                      {field.type === 'relation' && (() => {
                        const linkedIds = Array.isArray(val) ? (val as string[]) : [];
                        const targetEntities = entities.filter(
                          (e) => e.databaseId === field.targetDatabaseId && !e.deletedAt
                        );
                        return (
                          <div className="px-2 py-1 rounded-md hover:bg-[var(--bg-hover)]/60 flex flex-wrap items-center gap-1.5">
                            {linkedIds.map((tid) => {
                              const linked = entities.find((e) => e.id === tid && !e.deletedAt);
                              if (!linked) return null;
                              return (
                                <span
                                  key={tid}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[12.5px] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setRoute({ page: 'entity', id: linked.id })}
                                    className="hover:underline cursor-pointer"
                                  >
                                    {linked.icon ? `${linked.icon} ` : ''}
                                    {linked.name}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleRelationLink(entity.id, field.id, tid)}
                                    className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                                  >
                                    <X size={11} />
                                  </button>
                                </span>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => setOpenPickerFieldId(isPickerOpen ? null : field.id)}
                              className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <Plus size={12} />
                              {linkedIds.length === 0 ? 'Vazio' : 'Vincular'}
                            </button>

                            {isPickerOpen && (
                              <div
                                className="absolute top-9 left-0 z-30 w-60 p-1.5 rounded-xl border space-y-0.5"
                                style={{
                                  background: 'var(--toolbar-bg)',
                                  borderColor: 'var(--toolbar-border)',
                                  boxShadow: 'var(--shadow-float)',
                                }}
                              >
                                {targetEntities.length === 0 ? (
                                  <div className="px-2 py-2 text-[12px] text-[var(--text-muted)]">
                                    Nenhum registro conectado.
                                  </div>
                                ) : (
                                  targetEntities.map((te) => {
                                    const isLinked = linkedIds.includes(te.id);
                                    return (
                                      <button
                                        key={te.id}
                                        type="button"
                                        onClick={() => toggleRelationLink(entity.id, field.id, te.id)}
                                        className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[12.5px] text-left cursor-pointer ${
                                          isLinked
                                            ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                                        }`}
                                      >
                                        <span className="truncate">{te.name}</span>
                                        {isLinked && <Check size={13} />}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}

              {/* System Property: Última edição (matching Notion screenshot) */}
              <div className="flex items-center min-h-[34px] text-[13.5px]">
                <div className="w-36 sm:w-44 shrink-0 pr-2 py-1 flex items-center gap-2 text-[var(--text-secondary)]">
                  <Clock size={14} className="text-[var(--text-muted)] shrink-0" />
                  <span className="truncate">Última edição</span>
                </div>
                <div className="flex-1 px-2 py-1 text-[13.5px] text-[var(--text-primary)]">
                  {formatNotionTimestamp(entity.updatedAt, lang)}
                </div>
              </div>

              {/* + Adicionar propriedade (Notion style) */}
              <div className="relative pt-1">
                {!showAddProp ? (
                  <button
                    type="button"
                    onClick={() => setShowAddProp(true)}
                    className="inline-flex items-center gap-2 px-1.5 py-1.5 -ml-1.5 rounded-md text-[13px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Adicionar propriedade</span>
                  </button>
                ) : (
                  <form
                    onSubmit={handleAddProperty}
                    className="mt-1 p-3 rounded-xl border flex flex-wrap items-center gap-2 max-w-lg"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <input
                      type="text"
                      value={newPropName}
                      onChange={(e) => setNewPropName(e.target.value)}
                      placeholder="Nome da propriedade..."
                      autoFocus
                      className="flex-1 min-w-[140px] px-2.5 py-1 text-[13px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                    <select
                      value={newPropType}
                      onChange={(e) => setNewPropType(e.target.value as FieldType)}
                      className="px-2 py-1 text-[12.5px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {FIELD_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.type} value={opt.type}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-1 rounded-md text-[12.5px] font-medium text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      Criar
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddProp(false)}
                      className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* DISCUSSIONS / COMMENTS (Notion style) */}
          <div className="pt-3 pb-5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-[12.5px] font-semibold text-[var(--text-secondary)] mb-2.5">
              Discussões
            </div>

            {threads.length > 0 && (
              <div className="space-y-2 mb-3">
                {threads.map((th) => {
                  const first = th.replies[0];
                  if (!first) return null;
                  return (
                    <div
                      key={th.id}
                      className={`flex items-start gap-2.5 text-[13px] group/cmt ${
                        th.resolved ? 'opacity-55' : ''
                      }`}
                    >
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10.5px] font-bold text-white shrink-0 mt-0.5"
                        style={{ background: 'var(--accent)' }}
                      >
                        {first.initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[var(--text-primary)]">{first.author}</span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {formatNotionTimestamp(first.createdAt, lang)}
                          </span>
                        </div>
                        <p className="text-[var(--text-secondary)] mt-0.5 break-words">{first.text}</p>
                      </div>
                      <div className="opacity-0 group-hover/cmt:opacity-100 flex items-center gap-1 transition-opacity">
                        <button
                          type="button"
                          onClick={() => toggleResolveCommentThread(entity.id, th.id)}
                          title={th.resolved ? 'Reabrir' : 'Resolver'}
                          className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-emerald-500 cursor-pointer"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCommentThread(entity.id, th.id)}
                          title="Excluir comentário"
                          className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleAddComment} className="flex items-center gap-2.5">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-[10.5px] font-bold text-white shrink-0"
                style={{ background: 'var(--text-primary)' }}
              >
                {userInitials}
              </div>
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Adicionar um comentário..."
                className="flex-1 bg-transparent text-[13.5px] outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              {commentDraft.trim() && (
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-md text-[12px] font-medium text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  Enviar
                </button>
              )}
            </form>
          </div>

          {/* Empty Page Template Helper (like Notion screenshot 1) */}
          {isEmptyContent && showEmptyHelper && (
            <div className="pt-6 pb-2 space-y-2.5">
              <p className="text-[13.5px] text-[var(--text-muted)]">
                Comece a digitar abaixo para continuar com uma página vazia ou escolha um template:
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setShowEmptyHelper(false)}
                  className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-[13.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                >
                  <FileText size={15} className="text-[var(--text-muted)]" />
                  <span>Página vazia</span>
                </button>
                {customTemplates.slice(0, 4).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      updateEntity(entity.id, { content: tpl.content });
                      setShowEmptyHelper(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-[13.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                  >
                    <span className="text-[14px] w-[15px] text-center">{tpl.icon || '📄'}</span>
                    <span>{tpl.name}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRoute({ page: 'templates' })}
                  className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-[13.5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] cursor-pointer text-left"
                >
                  <Plus size={15} />
                  <span>Novo template</span>
                </button>
              </div>
            </div>
          )}

          {/* Rich Text Notes Body */}
          <div className="pt-4">
            <RichTextEditor
              docKey={entity.id}
              content={entity.content}
              readOnly={Boolean(prefs?.readOnly)}
              aiBlocked={aiBlocked}
              onChange={(html) => {
                updateEntity(entity.id, { content: html });
                if (showEmptyHelper && html && html !== '<p></p>') {
                  setShowEmptyHelper(false);
                }
              }}
              placeholder="Digite '/' para comandos ou '[[' para criar links..."
            />
          </div>

          {/* Subtle Backlinks Footer */}
          {backlinks.length > 0 && (
            <div className="mt-8 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setShowBacklinks((v) => !v)}
                className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer mb-2"
              >
                <Link2 size={13} />
                <span>
                  {backlinks.length} {backlinks.length === 1 ? 'backlink' : 'backlinks'}
                </span>
                <MoreHorizontal size={13} />
              </button>
              {showBacklinks && (
                <div className="space-y-1.5">
                  {backlinks.map((ref) => (
                    <button
                      key={`${ref.sourceKind}-${ref.sourceId}`}
                      type="button"
                      onClick={() => setRoute(ref.route)}
                      className="w-full p-2.5 rounded-lg border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
                        <span>{ref.sourceIcon}</span>
                        <span>{ref.sourceTitle}</span>
                      </div>
                      {ref.snippet && (
                        <p className="text-[12px] text-[var(--text-muted)] mt-0.5 line-clamp-2">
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

      {outlineOpen && (
        <aside
          className="absolute inset-y-0 right-0 z-30 shadow-xl sm:shadow-none sm:static w-60 sm:w-56 shrink-0 border-l overflow-y-auto p-3.5 text-[12.5px]"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Sumário
            </span>
            <button
              type="button"
              onClick={() => setOutlineOpen(false)}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          {entityHeadings.length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">
              Adicione títulos (H1, H2 ou H3) na nota para montar o sumário.
            </p>
          ) : (
            <div className="space-y-1">
              {entityHeadings.map((h) => (
                <button
                  key={`${h.index}-${h.text}`}
                  type="button"
                  onClick={() => handleScrollToHeading(h.index)}
                  style={{ paddingLeft: `${(h.level - 1) * 10 + 8}px` }}
                  className="w-full text-left py-1 pr-2 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] truncate cursor-pointer transition-colors"
                >
                  {h.text}
                </button>
              ))}
            </div>
          )}
        </aside>
      )}
      </div>

      {showIconPicker && (
        <IconPickerPopover
          currentIcon={entity.icon}
          onSelect={(icon) => updateEntity(entity.id, { icon })}
          onClose={() => setShowIconPicker(false)}
        />
      )}
      {showCoverPicker && (
        <CoverPickerPopover
          currentCover={entity.coverUrl}
          onSelect={(coverUrl) => updateEntity(entity.id, { coverUrl })}
          onClose={() => setShowCoverPicker(false)}
        />
      )}
    </div>
  );
};
