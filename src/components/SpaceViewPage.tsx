import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  List,
  Table2,
  Plus,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  ChevronRight,
  ChevronDown,
  FolderOpen,
  FileText,
  Smile,
  Image as ImageIcon,
  X,
  Columns2,
  Kanban,
  Calendar as CalendarIcon,
  GanttChart,
  Rss,
  ClipboardList,
  PenTool,
  Trash2,
  FolderPlus,
  Tags,
  Lock,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { useRouteScrollRestoration, useRouteViewState } from '../core/navigation/routeViewState';
import { useDialog } from '../store/DialogContext';
import {
  DatabaseView,
  DocumentItem,
  Space,
  SpaceViewMode,
  ViewType,
  Whiteboard,
} from '../types/workspace';
import { stripHtml } from '../utils/backlinks';
import { formatRelativeDate } from '../utils/id';
import {
  CoverBanner,
  CoverPickerPopover,
  IconPickerPopover,
  isCoverImageUrl,
} from './NotionMediaPickers';
import { DocumentPropertiesPanel, InheritablePropertySource } from './DocumentPropertiesPanel';

interface SpaceViewPageProps {
  spaceId: string;
  parentDocId?: string | null;
  isSecondary?: boolean;
}

type SortMode = 'name_asc' | 'name_desc' | 'updated_desc';

function getDbViewIcon(type: ViewType) {
  switch (type) {
    case 'board':
      return <Kanban size={13} />;
    case 'list':
      return <List size={13} />;
    case 'calendar':
      return <CalendarIcon size={13} />;
    case 'timeline':
      return <GanttChart size={13} />;
    case 'gallery':
      return <LayoutGrid size={13} />;
    case 'feed':
      return <Rss size={13} />;
    case 'form':
      return <ClipboardList size={13} />;
    default:
      return <Table2 size={13} />;
  }
}

export const SpaceViewPage: React.FC<SpaceViewPageProps> = ({
  spaceId,
  parentDocId = null,
  isSecondary,
}) => {
  const {
    state,
    setRoute,
    openInSplit,
    createSpace,
    updateSpace,
    deleteSpace,
    createDocument,
    updateDocument,
    deleteDocument,
    createWhiteboard,
  } = useWorkspace();
  const { showPrompt, showConfirm } = useDialog();
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const openUnlockModal = useVaultStore((s) => s.openUnlockModal);

  const routeKey = `#/space/${spaceId}${parentDocId ? `/${parentDocId}` : ''}`;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useRouteScrollRestoration(scrollRef, routeKey);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useRouteViewState<string>(routeKey, 'searchQuery', '');
  const [sortMode, setSortMode] = useRouteViewState<SortMode>(routeKey, 'sortMode', 'name_asc');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [showSpaceProps, setShowSpaceProps] = useState(false);
  const [quickAddTitle, setQuickAddTitle] = useState('');

  const space = state?.spaces.find((s) => s.id === spaceId) ?? null;

  // Build Space ancestor chain (e.g., Concurso > PRF > Matérias)
  const spaceAncestors = useMemo(() => {
    if (!state || !space) return [];
    const chain: Space[] = [];
    let cur: Space | undefined = space;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parentSpaceId
        ? state.spaces.find((s) => s.id === cur!.parentSpaceId)
        : undefined;
    }
    return chain;
  }, [state, space]);

  // Direct child sub-spaces inside this Space (shown at Space root) — filter sealed spaces
  const childSpaces = useMemo(() => {
    if (!state || parentDocId) return [];
    let list = state.spaces.filter(
      (s) =>
        (s.parentSpaceId ?? null) === spaceId &&
        !isItemLockedAndSealed(s, state.spaces, isVaultUnlocked)
    );
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((s) => s.name.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) =>
      sortMode === 'name_desc' ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name)
    );
  }, [state, spaceId, parentDocId, searchQuery, sortMode, isVaultUnlocked]);

  const activeDocs = useMemo(
    () =>
      state
        ? state.documents.filter(
            (d) =>
              d.spaceId === spaceId &&
              !d.deletedAt &&
              !isItemLockedAndSealed(d, state.spaces, isVaultUnlocked)
          )
        : [],
    [state, spaceId, isVaultUnlocked]
  );

  const currentFolder = useMemo(
    () => (parentDocId ? activeDocs.find((d) => d.id === parentDocId) ?? null : null),
    [activeDocs, parentDocId]
  );

  // Build breadcrumb trail from root to currentFolder
  const breadcrumbChain = useMemo(() => {
    const chain: DocumentItem[] = [];
    let cursor = currentFolder;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.id)) {
      guard.add(cursor.id);
      chain.unshift(cursor);
      cursor = cursor.parentId
        ? activeDocs.find((d) => d.id === cursor!.parentId) ?? null
        : null;
    }
    return chain;
  }, [activeDocs, currentFolder]);

  // Direct child documents at current level
  const childDocs = useMemo(() => {
    let list = activeDocs.filter((d) => (d.parentId ?? null) === (currentFolder?.id ?? null));
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((d) => d.title.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => {
      if (sortMode === 'name_desc') return b.title.localeCompare(a.title);
      if (sortMode === 'updated_desc') return b.updatedAt.localeCompare(a.updatedAt);
      return a.title.localeCompare(b.title);
    });
  }, [activeDocs, currentFolder, searchQuery, sortMode]);

  // Views & Whiteboards shown at root level of the space
  const spaceViews: DatabaseView[] = useMemo(() => {
    if (!state || currentFolder) return [];
    let list = state.views.filter((v) => v.spaceId === spaceId);
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((v) => v.name.toLowerCase().includes(q));
    }
    return list;
  }, [state, spaceId, currentFolder, searchQuery]);

  const spaceWhiteboards: Whiteboard[] = useMemo(() => {
    if (!state || currentFolder) return [];
    let list = state.whiteboards.filter((w) => w.spaceId === spaceId);
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((w) => w.name.toLowerCase().includes(q));
    }
    return list;
  }, [state, spaceId, currentFolder, searchQuery]);

  if (!state || !space) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        Espaço não encontrado.
      </div>
    );
  }

  const rawParentDoc = parentDocId
    ? state.documents.find((d) => d.id === parentDocId && !d.deletedAt) ?? null
    : null;
  const isViewSealed =
    isItemLockedAndSealed(space, state.spaces, isVaultUnlocked) ||
    Boolean(rawParentDoc && isItemLockedAndSealed(rawParentDoc, state.spaces, isVaultUnlocked));

  if (isViewSealed) {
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
              Espaço protegido no Cofre 🔒
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
              O conteúdo deste espaço está cifrado com AES-256-GCM. Desbloqueie o cofre para visualizar suas notas e subpastas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openUnlockModal('Desbloqueie o cofre para acessar este espaço.')}
            className="w-full py-2.5 px-4 rounded-xl text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-foreground, #ffffff)',
            }}
          >
            Desbloquear
          </button>
        </div>
      </div>
    );
  }

  // Active view preferences (folder overrides space defaults if set)
  const viewMode: SpaceViewMode =
    currentFolder?.childViewMode ?? space.defaultViewMode ?? 'gallery';
  const cardPreview = currentFolder?.cardPreview ?? space.cardPreview ?? 'cover';
  const cardSize = currentFolder?.cardSize ?? space.cardSize ?? 'medium';
  const showPageIcon = space.showPageIcon ?? true;

  const currentCover = currentFolder ? currentFolder.coverUrl : space.coverUrl;
  const currentIcon = currentFolder ? currentFolder.icon || '📁' : space.icon || '📁';
  const currentTitle = currentFolder ? currentFolder.title : space.name;

  const updateCurrentViewPrefs = (patch: {
    viewMode?: SpaceViewMode;
    cardPreview?: 'cover' | 'content' | 'none';
    cardSize?: 'small' | 'medium' | 'large';
    showPageIcon?: boolean;
    coverUrl?: string;
    icon?: string;
  }) => {
    if (currentFolder) {
      updateDocument(currentFolder.id, {
        ...(patch.viewMode !== undefined ? { childViewMode: patch.viewMode } : {}),
        ...(patch.cardPreview !== undefined ? { cardPreview: patch.cardPreview } : {}),
        ...(patch.cardSize !== undefined ? { cardSize: patch.cardSize } : {}),
        ...(patch.coverUrl !== undefined ? { coverUrl: patch.coverUrl } : {}),
        ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
      });
    } else {
      updateSpace(space.id, {
        ...(patch.viewMode !== undefined ? { defaultViewMode: patch.viewMode } : {}),
        ...(patch.cardPreview !== undefined ? { cardPreview: patch.cardPreview } : {}),
        ...(patch.cardSize !== undefined ? { cardSize: patch.cardSize } : {}),
        ...(patch.showPageIcon !== undefined ? { showPageIcon: patch.showPageIcon } : {}),
        ...(patch.coverUrl !== undefined ? { coverUrl: patch.coverUrl } : {}),
        ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
      });
    }
  };

  const getSubCount = (docId: string) =>
    activeDocs.filter((d) => d.parentId === docId).length;

  const getSpaceItemCount = (targetSpaceId: string) => {
    const subSpaces = state.spaces.filter((s) => s.parentSpaceId === targetSpaceId).length;
    const docs = state.documents.filter((d) => d.spaceId === targetSpaceId && !d.deletedAt && !d.parentId).length;
    const views = state.views.filter((v) => v.spaceId === targetSpaceId).length;
    return subSpaces + docs + views;
  };

  const handleCreateSubSpace = async () => {
    const name = await showPrompt({
      title: 'Novo Sub-espaço',
      message: `Será criado dentro do espaço "${space.name}".`,
      placeholder: 'Ex: PRF, PF, PM, SEFA, Matérias, Edital, Questões...',
      confirmLabel: 'Criar espaço',
    });
    if (!name?.trim()) return;
    createSpace(name.trim(), '📁', space.color, space.id);
  };

  const renderDocPropertyBadges = (doc: DocumentItem) => {
    const props = doc.properties ?? [];
    if (props.length === 0) return null;
    const pills: React.ReactNode[] = [];
    for (const p of props) {
      if (p.type === 'select' && typeof p.value === 'string') {
        const opt = p.options?.find((o) => o.id === p.value);
        if (opt) {
          pills.push(
            <span
              key={p.id}
              className="px-1.5 py-0.5 rounded-[4px] text-[10.5px] font-medium"
              style={{ background: `${opt.color}22`, color: opt.color }}
            >
              {opt.label}
            </span>
          );
        }
      } else if (p.type === 'multi-select' && Array.isArray(p.value)) {
        for (const oid of p.value) {
          const opt = p.options?.find((o) => o.id === oid);
          if (opt) {
            pills.push(
              <span
                key={`${p.id}-${oid}`}
                className="px-1.5 py-0.5 rounded-[4px] text-[10.5px] font-medium"
                style={{ background: `${opt.color}22`, color: opt.color }}
              >
                {opt.label}
              </span>
            );
          }
        }
      } else if (p.type === 'date' && typeof p.value === 'string' && p.value) {
        pills.push(
          <span
            key={p.id}
            className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--text-muted)]"
          >
            <CalendarIcon size={10} />
            {p.value}
          </span>
        );
      }
      if (pills.length >= 3) break;
    }
    if (pills.length === 0) return null;
    return <div className="flex flex-wrap items-center gap-1 pt-0.5">{pills}</div>;
  };

  const handleOpenDocCard = (doc: DocumentItem) => {
    const subCount = getSubCount(doc.id);
    if (subCount > 0) {
      setRoute({ page: 'space', id: space.id, parentDocId: doc.id });
    } else {
      setRoute({ page: 'document', id: doc.id });
    }
  };

  const handleCreateChild = async (mode: 'folder' | 'page') => {
    const title = await showPrompt({
      title: mode === 'folder' ? 'Nova pasta / categoria' : 'Nova página / nota',
      message: currentFolder
        ? `Será criada dentro de "${currentFolder.title}".`
        : `Será criada no espaço "${space.name}".`,
      placeholder:
        mode === 'folder'
          ? 'Ex: PF, PRF, Português, Direito Penal...'
          : 'Ex: Resumo de Crase, Anotações...',
      confirmLabel: 'Criar',
    });
    if (!title?.trim()) return;
    const icon = mode === 'folder' ? '📁' : '📄';
    const created = createDocument(space.id, title.trim(), icon, currentFolder?.id ?? null);
    if (mode === 'folder') {
      setRoute({ page: 'space', id: space.id, parentDocId: created.id });
    } else {
      setRoute({ page: 'document', id: created.id });
    }
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddTitle.trim()) return;
    createDocument(space.id, quickAddTitle.trim(), '📄', currentFolder?.id ?? null);
    setQuickAddTitle('');
  };

  const gridClass =
    cardSize === 'small'
      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
      : cardSize === 'large'
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4';

  const previewHeight =
    cardSize === 'small' ? 'h-24' : cardSize === 'large' ? 'h-44' : 'h-32';

  const allSpaceViews = state.views.filter((v) => v.spaceId === spaceId);

  // Ancestor spaces that have defaultProperties (for "Herdar do pai" on sub-spaces)
  const parentSpacePropSources: InheritablePropertySource[] = [];
  for (let i = spaceAncestors.length - 2; i >= 0; i--) {
    const anc = spaceAncestors[i];
    if ((anc.defaultProperties ?? []).length > 0) {
      parentSpacePropSources.push({
        id: `space:${anc.id}`,
        label: anc.name,
        properties: anc.defaultProperties ?? [],
      });
    }
  }
  const spaceDefaultProps = space.defaultProperties ?? [];

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)] relative">
      {/* Desktop Top Breadcrumb Header (Mobile uses unified PageHeader with 48x48 Back) */}
      <header
        className="hidden md:flex h-11 px-4 items-center justify-between gap-2 border-b shrink-0 text-[13px]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <nav className="flex items-center gap-1 min-w-0 overflow-x-auto text-[var(--text-secondary)]">
          {spaceAncestors.map((anc, idx) => {
            const isCurrentSpace = anc.id === space.id && !currentFolder;
            return (
              <React.Fragment key={anc.id}>
                {idx > 0 && <ChevronRight size={13} className="text-[var(--text-muted)] shrink-0" />}
                <button
                  type="button"
                  onClick={() => setRoute({ page: 'space', id: anc.id, parentDocId: null })}
                  className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-[var(--bg-hover)] cursor-pointer shrink-0 ${
                    isCurrentSpace ? 'font-semibold text-[var(--text-primary)]' : ''
                  }`}
                >
                  <span>{anc.icon}</span>
                  <span>{anc.name}</span>
                </button>
              </React.Fragment>
            );
          })}

          {breadcrumbChain.map((crumb, idx) => {
            const isLast = idx === breadcrumbChain.length - 1;
            return (
              <React.Fragment key={crumb.id}>
                <ChevronRight size={13} className="text-[var(--text-muted)] shrink-0" />
                <button
                  type="button"
                  onClick={() => setRoute({ page: 'space', id: space.id, parentDocId: crumb.id })}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--bg-hover)] cursor-pointer truncate max-w-[180px] ${
                    isLast ? 'font-semibold text-[var(--text-primary)]' : ''
                  }`}
                >
                  <span>{crumb.icon || '📄'}</span>
                  <span className="truncate">{crumb.title}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 shrink-0">
          {currentFolder && (
            <button
              type="button"
              onClick={() => setRoute({ page: 'document', id: currentFolder.id })}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium border hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
              title="Abrir o editor de texto desta página"
            >
              <FileText size={13} />
              <span className="hidden sm:inline">Abrir notas</span>
            </button>
          )}
          {!isSecondary && (
            <button
              type="button"
              onClick={() =>
                openInSplit({
                  page: 'space',
                  id: space.id,
                  parentDocId: currentFolder?.id ?? null,
                })
              }
              title="Abrir no painel lateral"
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Columns2 size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            title="Personalizar visualização"
            className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
              customizeOpen
                ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {currentCover && (
          <CoverBanner
            coverUrl={currentCover}
            heightClass="h-40 sm:h-48"
            onChangeCover={() => setShowCoverPicker(true)}
            onRemoveCover={() => updateCurrentViewPrefs({ coverUrl: undefined })}
          />
        )}

        <div className="safe-area-x sm:px-10 pt-4 sm:pt-6 pb-24 md:pb-12 max-w-[var(--ds-container-wide)] mx-auto">
          {/* Notion Page Title Block */}
          <div className="mb-5">
            <div className="flex items-center gap-2 mb-1.5 opacity-60 hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => setShowIconPicker(true)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] cursor-pointer"
              >
                <Smile size={13} />
                Alterar ícone
              </button>
              {!currentCover && (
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

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowIconPicker(true)}
                className="text-3xl leading-none p-1 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
              >
                {currentIcon}
              </button>
              <input
                type="text"
                value={currentTitle}
                onChange={(e) => {
                  if (currentFolder) {
                    updateDocument(currentFolder.id, { title: e.target.value });
                  } else {
                    updateSpace(space.id, { name: e.target.value });
                  }
                }}
                className="text-2xl sm:text-[30px] font-bold tracking-tight bg-transparent outline-none text-[var(--text-primary)] flex-1 min-w-0"
              />
            </div>
          </div>

          {/* Notion View Switcher + Action Toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-5 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {/* Left: View Mode Pills (saved as default for this Space/Folder) */}
            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  { mode: 'gallery', label: 'Galeria', icon: <LayoutGrid size={13} /> },
                  { mode: 'list', label: 'Lista', icon: <List size={13} /> },
                  { mode: 'table', label: 'Tabela', icon: <Table2 size={13} /> },
                ] as const
              ).map((item) => (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => updateCurrentViewPrefs({ viewMode: item.mode })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12.5px] transition-colors cursor-pointer ${
                    viewMode === item.mode
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}

              {!currentFolder && (
                <button
                  type="button"
                  onClick={() => setShowSpaceProps((v) => !v)}
                  title="Definir propriedades padrão herdadas pelas novas notas deste espaço"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12.5px] transition-colors cursor-pointer ml-1 ${
                    showSpaceProps || spaceDefaultProps.length > 0
                      ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Tags size={13} />
                  <span>
                    Propriedades padrão
                    {spaceDefaultProps.length > 0 ? ` (${spaceDefaultProps.length})` : ''}
                  </span>
                </button>
              )}
            </div>

            {/* Right: Sort, Search, Customize, Blue 'Novo v' */}
            <div className="flex items-center gap-1 relative">
              <button
                type="button"
                onClick={() =>
                  setSortMode((prev) =>
                    prev === 'name_asc'
                      ? 'name_desc'
                      : prev === 'name_desc'
                        ? 'updated_desc'
                        : 'name_asc'
                  )
                }
                title={
                  sortMode === 'name_asc'
                    ? 'Ordenação: A → Z'
                    : sortMode === 'name_desc'
                      ? 'Ordenação: Z → A'
                      : 'Ordenação: Mais recentes'
                }
                className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowUpDown size={15} />
              </button>

              {searchOpen ? (
                <div className="relative flex items-center">
                  <Search
                    size={13}
                    className="absolute left-2 text-[var(--text-muted)] pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar..."
                    autoFocus
                    className="w-36 sm:w-44 pl-7 pr-6 py-1 text-[12.5px] rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="absolute right-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  title="Buscar"
                  className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Search size={15} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setCustomizeOpen((v) => !v)}
                title="Personalizar visualização"
                className={`p-1.5 rounded-md cursor-pointer ${
                  customizeOpen
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <SlidersHorizontal size={15} />
              </button>

              {/* Split Novo Button */}
              <div className="relative inline-flex items-stretch h-8 sm:h-7 ml-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCreateChild('page')}
                  className="inline-flex items-center justify-center px-3 h-full rounded-l-md text-[12.5px] leading-none font-medium text-white hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  style={{ background: 'var(--accent)' }}
                >
                  Novo
                </button>
                <button
                  type="button"
                  onClick={() => setNewMenuOpen((v) => !v)}
                  className="inline-flex items-center justify-center w-7 h-full rounded-r-md text-white border-l border-white/25 hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                  title="Opções de criação"
                >
                  <ChevronDown size={14} />
                </button>

                {newMenuOpen && (
                  <div
                    className="absolute right-0 top-9 z-30 w-56 p-1.5 rounded-xl border text-[12.5px] space-y-0.5"
                    style={{
                      background: 'var(--toolbar-bg)',
                      borderColor: 'var(--toolbar-border)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    {!currentFolder && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewMenuOpen(false);
                          handleCreateSubSpace();
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer flex items-center gap-2 font-medium"
                      >
                        <FolderPlus size={13} style={{ color: 'var(--accent)' }} />
                        Novo Sub-espaço
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNewMenuOpen(false);
                        handleCreateChild('page');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer flex items-center gap-2"
                    >
                      <FileText size={13} className="text-blue-500" />
                      Nova nota / documento
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewMenuOpen(false);
                        handleCreateChild('folder');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer flex items-center gap-2"
                    >
                      <FolderOpen size={13} className="text-amber-500" />
                      Nova pasta de notas
                    </button>
                    {!currentFolder && (
                      <>
                        <div className="h-px my-1" style={{ background: 'var(--border-subtle)' }} />
                        <button
                          type="button"
                          onClick={() => {
                            setNewMenuOpen(false);
                            createWhiteboard(space.id, 'Novo Whiteboard');
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer flex items-center gap-2"
                        >
                          <PenTool size={13} />
                          Novo Whiteboard
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Collapsible Space Default Properties (inherited by child notes & sub-spaces) */}
          {!currentFolder && showSpaceProps && (
            <div
              className="mb-5 p-4 rounded-xl border"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                    Propriedades padrão de "{space.name}"
                  </div>
                  <p className="text-[11.5px] text-[var(--text-muted)]">
                    Novas notas criadas aqui (ou em sub-espaços) herdam estas propriedades automaticamente — e você pode adicionar novas em cada nota.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSpaceProps(false)}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <DocumentPropertiesPanel
                properties={spaceDefaultProps}
                onChange={(next) => updateSpace(space.id, { defaultProperties: next })}
                inheritableSources={parentSpacePropSources}
                isTemplateMode
              />
            </div>
          )}

          {/* 1. GALLERY VIEW */}
          {viewMode === 'gallery' && (
            <div className={`grid ${gridClass} gap-4`}>
              {/* Nested Sub-spaces */}
              {childSpaces.map((sub) => {
                const count = getSpaceItemCount(sub.id);
                return (
                  <div
                    key={sub.id}
                    onClick={() => setRoute({ page: 'space', id: sub.id, parentDocId: null })}
                    className="rounded-xl border overflow-hidden hover:shadow-md hover:border-[var(--accent)] transition-all cursor-pointer flex flex-col group/card relative"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const ok = await showConfirm({
                          title: 'Excluir Sub-espaço',
                          message: `Excluir "${sub.name}" e todo o seu conteúdo?`,
                          confirmLabel: 'Excluir',
                          danger: true,
                        });
                        if (ok) deleteSpace(sub.id);
                      }}
                      title="Excluir sub-espaço"
                      className="absolute top-2 right-2 z-10 opacity-0 group-hover/card:opacity-100 p-1.5 rounded-md bg-black/60 text-white hover:bg-red-600 transition-opacity cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>

                    {cardPreview !== 'none' && (
                      <div
                        className={`w-full ${previewHeight} shrink-0 overflow-hidden flex items-center justify-center`}
                        style={
                          sub.coverUrl && !isCoverImageUrl(sub.coverUrl)
                            ? { background: sub.coverUrl }
                            : { background: 'var(--bg-subtle)' }
                        }
                      >
                        {sub.coverUrl && isCoverImageUrl(sub.coverUrl) ? (
                          <img
                            src={sub.coverUrl}
                            alt={sub.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-4xl opacity-80">{sub.icon || '📁'}</span>
                        )}
                      </div>
                    )}

                    <div className="px-3 py-2.5 flex-1 flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[13.5px] text-[var(--text-primary)] leading-snug">
                        {showPageIcon && <span className="text-[14px] shrink-0">{sub.icon || '📁'}</span>}
                        <span className="truncate">{sub.name}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span
                          className="px-1.5 py-0.2 rounded text-[10px] font-medium"
                          style={{ background: `${sub.color}1E`, color: sub.color }}
                        >
                          Espaço
                        </span>
                        <span>
                          {count} {count === 1 ? 'item' : 'itens'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {childDocs.map((doc) => {
                const subCount = getSubCount(doc.id);
                const snippet = doc.summary || stripHtml(doc.content).slice(0, 120);
                return (
                  <div
                    key={doc.id}
                    onClick={() => handleOpenDocCard(doc)}
                    className="rounded-xl border overflow-hidden hover:shadow-md hover:border-[var(--border-strong)] transition-all cursor-pointer flex flex-col group/card relative"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {/* Hover Quick Actions: Open as Folder or Edit Notes */}
                    <div className="absolute top-2 right-2 z-10 opacity-0 group-hover/card:opacity-100 transition-opacity flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoute({ page: 'space', id: space.id, parentDocId: doc.id });
                        }}
                        title="Abrir como pasta (ver/adicionar subpáginas)"
                        className="p-1.5 rounded-md bg-black/60 text-white hover:bg-black/80 backdrop-blur-xs cursor-pointer"
                      >
                        <FolderOpen size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoute({ page: 'document', id: doc.id });
                        }}
                        title="Abrir editor de notas"
                        className="p-1.5 rounded-md bg-black/60 text-white hover:bg-black/80 backdrop-blur-xs cursor-pointer"
                      >
                        <FileText size={12} />
                      </button>
                    </div>

                    {cardPreview === 'cover' && (
                      <div
                        className={`w-full ${previewHeight} shrink-0 overflow-hidden`}
                        style={
                          doc.coverUrl && !isCoverImageUrl(doc.coverUrl)
                            ? { background: doc.coverUrl }
                            : { background: 'var(--bg-subtle)' }
                        }
                      >
                        {doc.coverUrl && isCoverImageUrl(doc.coverUrl) && (
                          <img
                            src={doc.coverUrl}
                            alt={doc.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    )}

                    {cardPreview === 'content' && (
                      <div
                        className={`w-full ${previewHeight} shrink-0 p-3.5 overflow-hidden text-[12px] leading-relaxed text-[var(--text-secondary)] border-b`}
                        style={{
                          background: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {snippet || (
                          <span className="text-[var(--text-muted)]/60">
                            {subCount > 0 ? `${subCount} itens dentro` : 'Página vazia'}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="px-3 py-2.5 flex-1 flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 font-medium text-[13.5px] text-[var(--text-primary)] leading-snug">
                        {showPageIcon && (
                          <span className="text-[14px] shrink-0">
                            {doc.icon || (subCount > 0 ? '📁' : '📄')}
                          </span>
                        )}
                        <span className="truncate">{doc.title}</span>
                      </div>
                      {doc.summary && cardPreview !== 'content' && (
                        <p className="text-[11.5px] text-[var(--text-secondary)] line-clamp-2 leading-snug">
                          {doc.summary}
                        </p>
                      )}
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>
                          {subCount > 0
                            ? `${subCount} ${subCount === 1 ? 'item' : 'itens'}`
                            : 'Nota'}
                        </span>
                        <span>{formatRelativeDate(doc.updatedAt)}</span>
                      </div>
                      {renderDocPropertyBadges(doc)}
                    </div>
                  </div>
                );
              })}

              {/* Database Views at Space Root */}
              {spaceViews.map((v) => (
                <div
                  key={v.id}
                  onClick={() => setRoute({ page: 'view', id: v.id })}
                  className="rounded-xl border overflow-hidden hover:shadow-md hover:border-[var(--border-strong)] transition-all cursor-pointer flex flex-col"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  {cardPreview !== 'none' && (
                    <div
                      className={`w-full ${previewHeight} shrink-0 overflow-hidden flex items-center justify-center`}
                      style={
                        v.coverUrl && !isCoverImageUrl(v.coverUrl)
                          ? { background: v.coverUrl }
                          : { background: 'var(--bg-subtle)' }
                      }
                    >
                      {v.coverUrl && isCoverImageUrl(v.coverUrl) ? (
                        <img src={v.coverUrl} alt={v.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="text-[var(--text-muted)]/40 scale-150">
                          {getDbViewIcon(v.type)}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="px-3 py-2.5 flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 font-medium text-[13.5px] text-[var(--text-primary)]">
                      <span className="text-[var(--text-muted)] shrink-0">
                        {v.icon ? <span>{v.icon}</span> : getDbViewIcon(v.type)}
                      </span>
                      <span className="truncate">{v.name}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)] capitalize">
                      Visualização · {v.type}
                    </span>
                  </div>
                </div>
              ))}

              {/* Whiteboards at Space Root */}
              {spaceWhiteboards.map((wb) => (
                <div
                  key={wb.id}
                  onClick={() => setRoute({ page: 'whiteboard', id: wb.id })}
                  className="rounded-xl border overflow-hidden hover:shadow-md hover:border-[var(--border-strong)] transition-all cursor-pointer flex flex-col"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  {cardPreview !== 'none' && (
                    <div
                      className={`w-full ${previewHeight} shrink-0 flex items-center justify-center text-[var(--text-muted)]/40`}
                      style={{ background: 'var(--bg-subtle)' }}
                    >
                      <PenTool size={24} />
                    </div>
                  )}
                  <div className="px-3 py-2.5 flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 font-medium text-[13.5px] text-[var(--text-primary)]">
                      <span>{wb.icon || '🎨'}</span>
                      <span className="truncate">{wb.name}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">Whiteboard</span>
                  </div>
                </div>
              ))}

              {/* + Novo Sub-espaço / + Nova nota cards */}
              {!currentFolder && (
                <button
                  type="button"
                  onClick={handleCreateSubSpace}
                  className={`${
                    cardPreview === 'none' ? 'min-h-[76px]' : 'min-h-[168px]'
                  } rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors cursor-pointer`}
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <FolderPlus size={16} />
                  <span className="text-[13px] font-medium">Novo Sub-espaço</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleCreateChild('page')}
                className={`${
                  cardPreview === 'none' ? 'min-h-[76px]' : 'min-h-[168px]'
                } rounded-xl border flex flex-col items-center justify-center gap-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]/50 hover:text-[var(--text-primary)] transition-colors cursor-pointer`}
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Plus size={16} />
                <span className="text-[13px] font-medium">Nova nota</span>
              </button>
            </div>
          )}

          {/* 2. LIST VIEW */}
          {viewMode === 'list' && (
            <div className="max-w-3xl space-y-1.5">
              {childSpaces.map((sub) => {
                const count = getSpaceItemCount(sub.id);
                return (
                  <div
                    key={sub.id}
                    onClick={() => setRoute({ page: 'space', id: sub.id, parentDocId: null })}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border hover:border-[var(--accent)] transition-colors cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-[16px] shrink-0">{sub.icon || '📁'}</span>
                      <span className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                        {sub.name}
                      </span>
                      <span
                        className="text-[10.5px] px-1.5 py-0.5 rounded font-medium shrink-0"
                        style={{ background: `${sub.color}1E`, color: sub.color }}
                      >
                        Espaço
                      </span>
                    </div>
                    <span className="text-[11.5px] text-[var(--text-muted)] shrink-0">
                      {count} {count === 1 ? 'item' : 'itens'}
                    </span>
                  </div>
                );
              })}

              {childDocs.map((doc) => {
                const subCount = getSubCount(doc.id);
                return (
                  <div
                    key={doc.id}
                    onClick={() => handleOpenDocCard(doc)}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border hover:border-[var(--accent)] transition-colors cursor-pointer group"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {showPageIcon && (
                        <span className="text-[16px] shrink-0">
                          {doc.icon || (subCount > 0 ? '📁' : '📄')}
                        </span>
                      )}
                      <span className="font-medium text-[14px] text-[var(--text-primary)] truncate">
                        {doc.title}
                      </span>
                      {subCount > 0 && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] shrink-0">
                          {subCount} {subCount === 1 ? 'item' : 'itens'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoute({ page: 'space', id: space.id, parentDocId: doc.id });
                        }}
                        title="Abrir como pasta"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <FolderOpen size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoute({ page: 'document', id: doc.id });
                        }}
                        title="Editar nota"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <FileText size={13} />
                      </button>
                      <span className="text-[11.5px] text-[var(--text-muted)]">
                        {formatRelativeDate(doc.updatedAt)}
                      </span>
                    </div>
                  </div>
                );
              })}

              {spaceViews.map((v) => (
                <div
                  key={v.id}
                  onClick={() => setRoute({ page: 'view', id: v.id })}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border hover:border-[var(--accent)] transition-colors cursor-pointer"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[var(--text-muted)]">{getDbViewIcon(v.type)}</span>
                    <span className="font-medium text-[14px] text-[var(--text-primary)] truncate">
                      {v.name}
                    </span>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] capitalize">
                    {v.type}
                  </span>
                </div>
              ))}

              <form
                onSubmit={handleQuickAddSubmit}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Plus size={15} className="text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={quickAddTitle}
                  onChange={(e) => setQuickAddTitle(e.target.value)}
                  placeholder={`Adicionar em ${currentTitle}... (Enter para criar)`}
                  className="flex-1 bg-transparent text-[13.5px] outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                {quickAddTitle.trim() && (
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded text-[12px] font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    Criar
                  </button>
                )}
              </form>
            </div>
          )}

          {/* 3. TABLE VIEW */}
          {viewMode === 'table' && (
            <div
              className="rounded-xl border overflow-x-auto"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <table className="w-full text-left border-collapse text-[13.5px]">
                <thead>
                  <tr
                    className="border-b text-[12px] text-[var(--text-secondary)]"
                    style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  >
                    <th className="py-2.5 px-3 font-medium">Nome</th>
                    <th className="py-2.5 px-3 font-medium w-36">Tipo</th>
                    <th className="py-2.5 px-3 font-medium w-32">Subitens</th>
                    <th className="py-2.5 px-3 font-medium w-40">Última edição</th>
                    <th className="py-2.5 px-2 w-24" />
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {childSpaces.map((sub) => {
                    const count = getSpaceItemCount(sub.id);
                    return (
                      <tr
                        key={sub.id}
                        onClick={() => setRoute({ page: 'space', id: sub.id, parentDocId: null })}
                        className="hover:bg-[var(--bg-hover)]/60 cursor-pointer"
                      >
                        <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)]">
                          <div className="flex items-center gap-2">
                            <span>{sub.icon || '📁'}</span>
                            <span className="truncate">{sub.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[12px]">
                          <span
                            className="px-1.5 py-0.5 rounded text-[11px] font-medium"
                            style={{ background: `${sub.color}1E`, color: sub.color }}
                          >
                            Sub-espaço
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[12px] text-[var(--text-secondary)]">
                          {count} {count === 1 ? 'item' : 'itens'}
                        </td>
                        <td className="py-2.5 px-3 text-[12px] text-[var(--text-muted)]">
                          {formatRelativeDate(sub.createdAt)}
                        </td>
                        <td />
                      </tr>
                    );
                  })}

                  {childDocs.map((doc) => {
                    const subCount = getSubCount(doc.id);
                    return (
                      <tr
                        key={doc.id}
                        onClick={() => handleOpenDocCard(doc)}
                        className="hover:bg-[var(--bg-hover)]/60 cursor-pointer group"
                      >
                        <td className="py-2.5 px-3 font-medium text-[var(--text-primary)]">
                          <div className="flex items-center gap-2">
                            {showPageIcon && (
                              <span>{doc.icon || (subCount > 0 ? '📁' : '📄')}</span>
                            )}
                            <span className="truncate">{doc.title}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[12px] text-[var(--text-muted)]">
                          {subCount > 0 ? 'Pasta / Categoria' : 'Página / Nota'}
                        </td>
                        <td className="py-2.5 px-3 text-[12px] text-[var(--text-secondary)]">
                          {subCount > 0 ? `${subCount} itens` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[12px] text-[var(--text-muted)]">
                          {formatRelativeDate(doc.updatedAt)}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRoute({ page: 'space', id: space.id, parentDocId: doc.id });
                              }}
                              title="Abrir subitens"
                              className="p-1 rounded hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
                            >
                              <FolderOpen size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRoute({ page: 'document', id: doc.id });
                              }}
                              title="Abrir notas"
                              className="p-1 rounded hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
                            >
                              <FileText size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                const ok = await showConfirm({
                                  title: 'Mover para Lixeira',
                                  message: `Deseja mover "${doc.title}" para a lixeira?`,
                                  confirmLabel: 'Mover',
                                  danger: true,
                                });
                                if (ok) deleteDocument(doc.id);
                              }}
                              title="Mover para lixeira"
                              className="p-1 rounded hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {spaceViews.map((v) => (
                    <tr
                      key={v.id}
                      onClick={() => setRoute({ page: 'view', id: v.id })}
                      className="hover:bg-[var(--bg-hover)]/60 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-medium text-[var(--text-primary)]">
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--text-muted)]">{getDbViewIcon(v.type)}</span>
                          <span>{v.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[12px] text-[var(--text-muted)] capitalize">
                        View ({v.type})
                      </td>
                      <td className="py-2.5 px-3 text-[12px] text-[var(--text-muted)]">—</td>
                      <td className="py-2.5 px-3 text-[12px] text-[var(--text-muted)]">
                        {formatRelativeDate(v.createdAt)}
                      </td>
                      <td />
                    </tr>
                  ))}
                </tbody>
              </table>

              <form
                onSubmit={handleQuickAddSubmit}
                className="flex items-center gap-2 px-3 py-2 border-t"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Plus size={14} className="text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={quickAddTitle}
                  onChange={(e) => setQuickAddTitle(e.target.value)}
                  placeholder={`Novo item em ${currentTitle}... (Enter para criar)`}
                  className="flex-1 bg-transparent text-[13px] outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                {quickAddTitle.trim() && (
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded text-[12px] font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    Adicionar
                  </button>
                )}
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Customize Space/Folder View Popover */}
      {customizeOpen && (
        <div
          className="fixed inset-0 z-40"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCustomizeOpen(false);
          }}
        >
          <aside
            className="fixed right-3 top-14 z-50 w-[300px] max-w-[92vw] rounded-xl border p-3.5 space-y-3.5 text-[12.5px]"
            style={{
              background: 'var(--toolbar-bg)',
              borderColor: 'var(--toolbar-border)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                Personalizar visualização
              </span>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            {/* Layout Selector */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Layout padrão
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { mode: 'gallery', label: 'Galeria', icon: <LayoutGrid size={15} /> },
                    { mode: 'list', label: 'Lista', icon: <List size={15} /> },
                    { mode: 'table', label: 'Tabela', icon: <Table2 size={15} /> },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => updateCurrentViewPrefs({ viewMode: item.mode })}
                    className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[11.5px] font-medium cursor-pointer ${
                      viewMode === item.mode
                        ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {viewMode === 'gallery' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Prévia do cartão</span>
                  <select
                    value={cardPreview}
                    onChange={(e) =>
                      updateCurrentViewPrefs({
                        cardPreview: e.target.value as 'cover' | 'content' | 'none',
                      })
                    }
                    className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="cover">Capa da página</option>
                    <option value="content">Conteúdo da página</option>
                    <option value="none">Nenhum</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Tamanho do cartão</span>
                  <select
                    value={cardSize}
                    onChange={(e) =>
                      updateCurrentViewPrefs({
                        cardSize: e.target.value as 'small' | 'medium' | 'large',
                      })
                    }
                    className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="small">Pequeno</option>
                    <option value="medium">Médio</option>
                    <option value="large">Grande</option>
                  </select>
                </div>
              </>
            )}

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[var(--text-secondary)]">Mostrar ícone da página</span>
              <input
                type="checkbox"
                checked={showPageIcon}
                onChange={(e) => updateSpace(space.id, { showPageIcon: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
              />
            </label>

            {/* Optional: choose default target when clicking this Space in sidebar */}
            {!currentFolder && allSpaceViews.length > 0 && (
              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Ao clicar no espaço na barra lateral
                </label>
                <select
                  value={space.defaultViewId ?? ''}
                  onChange={(e) =>
                    updateSpace(space.id, { defaultViewId: e.target.value || undefined })
                  }
                  className="w-full px-2 py-1.5 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="">Abrir explorador do espaço ({viewMode})</option>
                  {allSpaceViews.map((v) => (
                    <option key={v.id} value={v.id}>
                      Abrir view: {v.name} ({v.type})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </aside>
        </div>
      )}

      {showIconPicker && (
        <IconPickerPopover
          currentIcon={currentIcon}
          onSelect={(icon) => updateCurrentViewPrefs({ icon: icon || '📁' })}
          onClose={() => setShowIconPicker(false)}
        />
      )}

      {showCoverPicker && (
        <CoverPickerPopover
          currentCover={currentCover}
          onSelect={(coverUrl) => updateCurrentViewPrefs({ coverUrl })}
          onClose={() => setShowCoverPicker(false)}
        />
      )}
    </div>
  );
};
