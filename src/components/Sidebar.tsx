import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import {
  Home,
  Search,
  Inbox,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ChevronsDownUp,
  LocateFixed,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  ExternalLink,
  FolderInput,
  Plus,
  MoreHorizontal,
  Database as DbIcon,
  Table2,
  Kanban,
  List,
  Calendar as CalendarIcon,
  GanttChart,
  BarChart3,
  LayoutGrid,
  Rss,
  ClipboardList,
  FileText,
  Star,
  Lock,
  Unlock,
  LogOut,
  KeyRound,
  RefreshCw,
  ArrowLeftRight,
  Sun,
  Moon,
  SlidersHorizontal,
  GitBranch,
  Zap,
  MousePointerClick,
  PanelLeftClose,
  PanelLeftOpen,
  SquarePen,
  Network,
  CalendarCheck,
  LayoutTemplate,
  Trash2,
  Palette,
  BookOpen,
  Brain,
  Sparkles,
  Settings,
  Shield,
  Link2,
  Copy,
  Pencil,
  Columns2,
  FileCode2,
  Globe,
  UserPlus,
  Undo2,
  Redo2,
  Cloud,
  CloudOff,
  Loader2,
  LogIn,
  FolderLock,
  FolderPlus,
} from 'lucide-react';
import { markNextNavigationInNewTab, useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { getInitialSidebarExpansionState } from '../core/navigation/sessionRestore';
import { useAuth } from '../store/AuthContext';
import { useDialog } from '../store/DialogContext';
import { ZureaLogo } from './ZureaLogo';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { extractFlashcardsFromWorkspace } from '../core/study/flashcardsEngine';
import { IconPickerPopover } from './NotionMediaPickers';
import { MobileBottomSheet } from './MobileBottomSheet';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';
import {
  DocumentItem,
  SidebarItemSort,
  SidebarPrefs,
  SidebarSpaceSort,
  Space,
  ViewType,
} from '../types/workspace';
import { htmlToMarkdown } from '../utils/backlinks';
import { translate } from '../utils/i18n';

const SIDEBAR_UI_STORAGE_KEY = 'zurea-sidebar-ui-v1';
const DEFAULT_SIDEBAR_WIDTH = 260;
const MIN_SIDEBAR_WIDTH = 220;
const MAX_SIDEBAR_WIDTH = 420;

interface LocalSidebarUiState {
  width: number;
  topCompact: boolean;
  favoritesOpen: boolean;
  expandedSpaces: Record<string, boolean>;
  expandedDbs: Record<string, boolean>;
  expandedDocs: Record<string, boolean>;
}

function loadLocalSidebarUi(): LocalSidebarUiState {
  const defaults: LocalSidebarUiState = {
    width: DEFAULT_SIDEBAR_WIDTH,
    topCompact: false,
    favoritesOpen: true,
    expandedSpaces: {
      'space-default': true,
      'space-prf': true,
      'space-inv': false,
      'space-pol-fil': false,
      'space-rotina': true,
    },
    expandedDbs: {},
    expandedDocs: {},
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(SIDEBAR_UI_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalSidebarUiState>;
    return {
      width:
        typeof parsed.width === 'number'
          ? Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, parsed.width))
          : defaults.width,
      topCompact: Boolean(parsed.topCompact),
      favoritesOpen: parsed.favoritesOpen !== false,
      expandedSpaces:
        parsed.expandedSpaces && typeof parsed.expandedSpaces === 'object'
          ? parsed.expandedSpaces
          : defaults.expandedSpaces,
      expandedDbs:
        parsed.expandedDbs && typeof parsed.expandedDbs === 'object' ? parsed.expandedDbs : {},
      expandedDocs:
        parsed.expandedDocs && typeof parsed.expandedDocs === 'object' ? parsed.expandedDocs : {},
    };
  } catch {
    return defaults;
  }
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigateMobile?: () => void;
}

type DragPayload =
  | { kind: 'space'; id: string }
  | { kind: 'database'; id: string }
  | { kind: 'document'; id: string }
  | { kind: 'view'; id: string }
  | { kind: 'whiteboard'; id: string };

type TypeFilterMode = 'all' | 'docs' | 'databases' | 'whiteboards';

type ContextMenuState = {
  kind: 'space' | 'database' | 'document' | 'view' | 'whiteboard';
  id: string;
  top: number;
  left: number;
} | null;

type AddMenuState = {
  spaceId: string | null;
  parentDocId: string | null;
  top: number;
  left: number;
} | null;

function viewIcon(type: ViewType) {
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

function viewBadgeLabel(type: ViewType): string {
  switch (type) {
    case 'board':
      return 'Board';
    case 'list':
      return 'List';
    case 'calendar':
      return 'Cal';
    case 'timeline':
      return 'Gantt';
    case 'gallery':
      return 'Gal';
    case 'feed':
      return 'Feed';
    case 'form':
      return 'Form';
    default:
      return 'Table';
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  onNavigateMobile,
}) => {
  const { user, isLocalMode, isServerAdmin, openAuthModal, openConnectionModal, logout, switchAccount } = useAuth();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const route = useNavigationStore((s) => s.route);
  const setRoute = useNavigationStore((s) => s.setRoute);
  const navigateTo = useNavigationStore((s) => s.navigateTo);
  const openInSplit = useNavigationStore((s) => s.openInSplit);
  const setSearchOpen = useNavigationStore((s) => s.setSearchOpen);

  const spaces = useKnowledgeStore((s) => s.spaces);
  const documents = useKnowledgeStore((s) => s.documents);
  const whiteboards = useKnowledgeStore((s) => s.whiteboards);
  const favorites = useKnowledgeStore((s) => s.favorites);
  const inbox = useKnowledgeStore((s) => s.inbox);
  const openOrCreateDailyNote = useKnowledgeStore((s) => s.openOrCreateDailyNote);
  const createSpace = useKnowledgeStore((s) => s.createSpace);
  const renameSpace = useKnowledgeStore((s) => s.renameSpace);
  const updateSpace = useKnowledgeStore((s) => s.updateSpace);
  const reorderSpaces = useKnowledgeStore((s) => s.reorderSpaces);
  const createDocument = useKnowledgeStore((s) => s.createDocument);
  const updateDocument = useKnowledgeStore((s) => s.updateDocument);
  const moveDocument = useKnowledgeStore((s) => s.moveDocument);
  const duplicateDocument = useKnowledgeStore((s) => s.duplicateDocument);
  const copyDocumentToPrivate = useKnowledgeStore((s) => s.copyDocumentToPrivate);
  const deleteDocument = useKnowledgeStore((s) => s.deleteDocument);
  const createWhiteboard = useKnowledgeStore((s) => s.createWhiteboard);
  const updateWhiteboard = useKnowledgeStore((s) => s.updateWhiteboard);
  const moveWhiteboardToSpace = useKnowledgeStore((s) => s.moveWhiteboardToSpace);
  const duplicateWhiteboard = useKnowledgeStore((s) => s.duplicateWhiteboard);
  const deleteWhiteboard = useKnowledgeStore((s) => s.deleteWhiteboard);
  const isFavorite = useKnowledgeStore((s) => s.isFavorite);
  const toggleFavorite = useKnowledgeStore((s) => s.toggleFavorite);

  const databases = useDatabaseStore((s) => s.databases);
  const views = useDatabaseStore((s) => s.views);
  const entities = useDatabaseStore((s) => s.entities);
  const createDatabase = useDatabaseStore((s) => s.createDatabase);
  const updateDatabase = useDatabaseStore((s) => s.updateDatabase);
  const duplicateDatabase = useDatabaseStore((s) => s.duplicateDatabase);
  const deleteDatabase = useDatabaseStore((s) => s.deleteDatabase);
  const createView = useDatabaseStore((s) => s.createView);
  const updateView = useDatabaseStore((s) => s.updateView);
  const moveViewToSpace = useDatabaseStore((s) => s.moveViewToSpace);
  const duplicateView = useDatabaseStore((s) => s.duplicateView);
  const deleteView = useDatabaseStore((s) => s.deleteView);

  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const workspaceName = useWorkspaceSyncStore((s) => s.workspaceName);
  const theme = useWorkspaceSyncStore((s) => s.theme);
  const settings = useWorkspaceSyncStore((s) => s.settings);
  const toggleTheme = useWorkspaceSyncStore((s) => s.toggleTheme);
  const canUndo = useWorkspaceSyncStore((s) => s.canUndo);
  const canRedo = useWorkspaceSyncStore((s) => s.canRedo);
  const undo = useWorkspaceSyncStore((s) => s.undo);
  const redo = useWorkspaceSyncStore((s) => s.redo);
  const syncStatus = useWorkspaceSyncStore((s) => s.syncStatus);
  const syncVersion = useWorkspaceSyncStore((s) => s.syncVersion);
  const syncNow = useWorkspaceSyncStore((s) => s.syncNow);
  const duplicateSpace = useWorkspaceSyncStore((s) => s.duplicateSpace);
  const deleteSpace = useWorkspaceSyncStore((s) => s.deleteSpace);

  const state = initialized
    ? {
        workspaceName,
        theme,
        settings,
        spaces,
        documents,
        whiteboards,
        favorites,
        inbox,
        databases,
        views,
        entities,
      }
    : null;
  const { showConfirm, showPrompt } = useDialog();
  const { isMobile } = useVirtualKeyboard();

  const updateSettings = useWorkspaceSyncStore((s) => s.updateSettings);
  const [localUi] = useState<LocalSidebarUiState>(() => loadLocalSidebarUi());
  const [sidebarWidth, setSidebarWidth] = useState<number>(localUi.width);
  const [isResizing, setIsResizing] = useState(false);
  const [topCompact, setTopCompact] = useState<boolean>(localUi.topCompact);
  const [favoritesOpen, setFavoritesOpen] = useState<boolean>(localUi.favoritesOpen);
  const [hiddenDrawerOpen, setHiddenDrawerOpen] = useState(false);

  const [tab, setTab] = useState<'workspace' | 'personal'>('workspace');
  // Always start with the entire sidebar tree collapsed on app boot (user expands only what they click)
  const [expandedSpaces, setExpandedSpaces] = useState<Record<string, boolean>>(
    () => getInitialSidebarExpansionState().expandedSpaces
  );
  const [expandedDbs, setExpandedDbs] = useState<Record<string, boolean>>(
    () => getInitialSidebarExpansionState().expandedDbs
  );
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>(
    () => getInitialSidebarExpansionState().expandedDocs
  );
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilterMode>('all');
  const [showFilter, setShowFilter] = useState(false);
  const [sortPopoverOpen, setSortPopoverOpen] = useState(false);
  const [optionsPopoverOpen, setOptionsPopoverOpen] = useState(false);
  const [moveSubmenuOpen, setMoveSubmenuOpen] = useState(false);
  const [iconPickerTarget, setIconPickerTarget] = useState<{
    kind: 'space' | 'database' | 'document' | 'whiteboard';
    id: string;
    currentIcon?: string;
  } | null>(null);
  const treeScrollRef = useRef<HTMLDivElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  // Synced workspace sidebar prefs
  const sidebarPrefs: Required<SidebarPrefs> = useMemo(() => {
    const p = settings?.sidebarPrefs;
    return {
      showTypeBadges: Boolean(p?.showTypeBadges),
      showItemCounts: p?.showItemCounts !== false,
      showFavoritesSection: p?.showFavoritesSection !== false,
      showHiddenSpaces: Boolean(p?.showHiddenSpaces),
      hiddenSpaceIds: Array.isArray(p?.hiddenSpaceIds) ? p!.hiddenSpaceIds : [],
      spaceSort: p?.spaceSort ?? 'manual',
      itemSort: p?.itemSort ?? 'manual',
    };
  }, [settings?.sidebarPrefs]);

  const updateSidebarPrefs = (patch: Partial<SidebarPrefs>) => {
    updateSettings({
      sidebarPrefs: {
        ...sidebarPrefs,
        ...patch,
      },
    });
  };

  // Persist local UI state per device in localStorage
  useEffect(() => {
    try {
      const payload: LocalSidebarUiState = {
        width: sidebarWidth,
        topCompact,
        favoritesOpen,
        expandedSpaces,
        expandedDbs,
        expandedDocs,
      };
      localStorage.setItem(SIDEBAR_UI_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [sidebarWidth, topCompact, favoritesOpen, expandedSpaces, expandedDbs, expandedDocs]);

  // Desktop right-edge resize handler
  useEffect(() => {
    if (!isResizing) return;
    const onMouseMove = (e: MouseEvent) => {
      const next = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, e.clientX));
      setSidebarWidth(next);
    };
    const onMouseUp = () => setIsResizing(false);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [isResizing]);

  const [creatingSpace, setCreatingSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [creatingDbForSpace, setCreatingDbForSpace] = useState<string | null>(null);
  const [newDbName, setNewDbName] = useState('');

  // Floating Fibery menus (fixed position so they never clip)
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
  const [addMenu, setAddMenu] = useState<AddMenuState>(null);
  const [viewSubmenuOpen, setViewSubmenuOpen] = useState(false);

  // Clamp contextMenu inside viewport using its actual rendered height/width
  useLayoutEffect(() => {
    if (!contextMenu || !contextMenuRef.current) return;
    const el = contextMenuRef.current;
    const pad = 8;
    const maxTop = Math.max(pad, window.innerHeight - el.offsetHeight - pad);
    const maxLeft = Math.max(pad, window.innerWidth - el.offsetWidth - pad);
    const clampedTop = Math.max(pad, Math.min(contextMenu.top, maxTop));
    const clampedLeft = Math.max(pad, Math.min(contextMenu.left, maxLeft));
    if (clampedTop !== contextMenu.top || clampedLeft !== contextMenu.left) {
      setContextMenu((prev) => (prev ? { ...prev, top: clampedTop, left: clampedLeft } : prev));
    }
  }, [contextMenu, moveSubmenuOpen]);

  // Clamp addMenu inside viewport using its actual rendered height/width
  useLayoutEffect(() => {
    if (!addMenu || !addMenuRef.current) return;
    const el = addMenuRef.current;
    const pad = 8;
    const maxTop = Math.max(pad, window.innerHeight - el.offsetHeight - pad);
    const maxLeft = Math.max(pad, window.innerWidth - el.offsetWidth - pad);
    const clampedTop = Math.max(pad, Math.min(addMenu.top, maxTop));
    const clampedLeft = Math.max(pad, Math.min(addMenu.left, maxLeft));
    if (clampedTop !== addMenu.top || clampedLeft !== addMenu.left) {
      setAddMenu((prev) => (prev ? { ...prev, top: clampedTop, left: clampedLeft } : prev));
    }
  }, [addMenu]);

  // Inline rename
  const [renaming, setRenaming] = useState<{
    kind: 'space' | 'database' | 'document' | 'view' | 'whiteboard';
    id: string;
    value: string;
  } | null>(null);

  // Drag & Drop state
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!contextMenu && !addMenu) return;
    const onClose = () => {
      setContextMenu(null);
      setAddMenu(null);
      setViewSubmenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('click', onClose);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onClose);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu, addMenu]);

  if (!state) return null;

  const lang = state.settings?.language ?? 'pt';
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  };

  const unreadCount = state.inbox.filter((i) => !i.read).length;
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const openUnlockModal = useVaultStore((s) => s.openUnlockModal);
  const lockVault = useVaultStore((s) => s.lockVault);
  const toggleSpaceLocked = useVaultStore((s) => s.toggleSpaceLocked);
  const toggleDocumentLocked = useVaultStore((s) => s.toggleDocumentLocked);
  const vaultEnabled = Boolean(state.settings?.vaultConfig?.enabled);
  const trashCount =
    state.documents.filter((d) => Boolean(d.deletedAt)).length +
    state.entities.filter((e) => Boolean(e.deletedAt)).length;
  const query = sidebarFilter.trim().toLowerCase();

  const toggleSpace = (id: string) =>
    setExpandedSpaces((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleDb = (id: string) =>
    setExpandedDbs((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleCreateSpace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpaceName.trim()) return;
    const sp = createSpace(newSpaceName.trim());
    setExpandedSpaces((prev) => ({ ...prev, [sp.id]: true }));
    setNewSpaceName('');
    setCreatingSpace(false);
  };

  const handleCreateDb = (e: React.FormEvent, spaceId: string) => {
    e.preventDefault();
    if (!newDbName.trim()) return;
    const db = createDatabase(spaceId, newDbName.trim());
    setExpandedDbs((prev) => ({ ...prev, [db.id]: true }));
    setNewDbName('');
    setCreatingDbForSpace(null);
  };

  const handleCreateView = (spaceId: string, type: ViewType) => {
    const spaceDbs = state.databases.filter((d) => d.spaceId === spaceId);
    const targetDb = spaceDbs[0] ?? state.databases[0];
    if (!targetDb) {
      const db = createDatabase(spaceId, 'Items');
      createView(spaceId, db.id, `${type} View`, type);
    } else {
      const selectField = targetDb.fields.find((f) => f.type === 'select');
      const label = `${targetDb.name} ${type.charAt(0).toUpperCase() + type.slice(1)}`;
      createView(spaceId, targetDb.id, label, type, type === 'board' ? selectField?.id : undefined);
    }
    setAddMenu(null);
    setViewSubmenuOpen(false);
  };

  const openContext = (
    e: React.MouseEvent,
    kind: 'space' | 'database' | 'document' | 'view' | 'whiteboard',
    id: string,
    atCursor = false
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setAddMenu(null);
    setMoveSubmenuOpen(false);
    const rawTop = atCursor ? e.clientY : rect.top;
    const rawLeft = atCursor ? e.clientX : rect.right + 6;
    setContextMenu({
      kind,
      id,
      top: Math.max(8, Math.min(rawTop, window.innerHeight - 440)),
      left: Math.max(8, Math.min(rawLeft, window.innerWidth - 235)),
    });
  };

  const openAddPopover = (
    e: React.MouseEvent,
    spaceId: string | null,
    parentDocId: string | null = null
  ) => {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setContextMenu(null);
    setViewSubmenuOpen(false);
    setAddMenu({
      spaceId,
      parentDocId,
      top: Math.min(rect.top, window.innerHeight - 260),
      left: Math.min(rect.right + 6, window.innerWidth - 220),
    });
  };

  const commitRename = () => {
    if (!renaming) return;
    const val = renaming.value.trim();
    if (val) {
      if (renaming.kind === 'space') renameSpace(renaming.id, val);
      else if (renaming.kind === 'database') updateDatabase(renaming.id, { name: val });
      else if (renaming.kind === 'document') updateDocument(renaming.id, { title: val });
      else if (renaming.kind === 'view') updateView(renaming.id, { name: val });
      else if (renaming.kind === 'whiteboard') updateWhiteboard(renaming.id, { name: val });
    }
    setRenaming(null);
  };

  const isSpaceHidden = (space: Space): boolean =>
    Boolean(space.isHidden || sidebarPrefs.hiddenSpaceIds.includes(space.id));

  const toggleHideSpace = (spaceId: string) => {
    const sp = state.spaces.find((s) => s.id === spaceId);
    if (!sp) return;
    const currentlyHidden = isSpaceHidden(sp);
    const nextHiddenIds = currentlyHidden
      ? sidebarPrefs.hiddenSpaceIds.filter((id) => id !== spaceId)
      : Array.from(new Set([...sidebarPrefs.hiddenSpaceIds, spaceId]));
    updateSpace(spaceId, { isHidden: !currentlyHidden });
    updateSidebarPrefs({ hiddenSpaceIds: nextHiddenIds });
    showToast(currentlyHidden ? `Espaço "${sp.name}" reexibido` : `Espaço "${sp.name}" ocultado`);
  };

  const expandAllTree = () => {
    const nextSp: Record<string, boolean> = {};
    for (const s of state.spaces) nextSp[s.id] = true;
    const nextDb: Record<string, boolean> = {};
    for (const d of state.databases) nextDb[d.id] = true;
    const nextDoc: Record<string, boolean> = {};
    for (const d of state.documents) if (!d.deletedAt) nextDoc[d.id] = true;
    setExpandedSpaces(nextSp);
    setExpandedDbs(nextDb);
    setExpandedDocs(nextDoc);
  };

  const collapseAllTree = () => {
    const nextSp: Record<string, boolean> = {};
    for (const s of state.spaces) nextSp[s.id] = false;
    setExpandedSpaces(nextSp);
    setExpandedDbs({});
    const nextDoc: Record<string, boolean> = {};
    for (const d of state.documents) if (!d.deletedAt) nextDoc[d.id] = false;
    setExpandedDocs(nextDoc);
  };

  const locateActiveItem = () => {
    const expandSpaceChain = (spaceId: string | null | undefined) => {
      if (!spaceId) return;
      const toOpen: Record<string, boolean> = {};
      let cur = state.spaces.find((s) => s.id === spaceId);
      const seen = new Set<string>();
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        toOpen[cur.id] = true;
        cur = cur.parentSpaceId ? state.spaces.find((s) => s.id === cur!.parentSpaceId) : undefined;
      }
      setExpandedSpaces((prev) => ({ ...prev, ...toOpen }));
    };

    if (route.page === 'document') {
      const doc = state.documents.find((d) => d.id === route.id && !d.deletedAt);
      if (doc) {
        if (doc.isPrivate || !doc.spaceId) {
          setTab('personal');
        } else {
          setTab('workspace');
          expandSpaceChain(doc.spaceId);
        }
        const docChain: Record<string, boolean> = {};
        let pId = doc.parentId;
        const seen = new Set<string>();
        while (pId && !seen.has(pId)) {
          seen.add(pId);
          docChain[pId] = true;
          pId = state.documents.find((d) => d.id === pId)?.parentId ?? null;
        }
        if (Object.keys(docChain).length > 0) {
          setExpandedDocs((prev) => ({ ...prev, ...docChain }));
        }
      }
    } else if (route.page === 'space') {
      setTab('workspace');
      expandSpaceChain(route.id);
    } else if (route.page === 'database') {
      setTab('workspace');
      const db = state.databases.find((d) => d.id === route.id);
      if (db) {
        expandSpaceChain(db.spaceId);
        setExpandedDbs((prev) => ({ ...prev, [db.id]: true }));
      }
    } else if (route.page === 'view') {
      setTab('workspace');
      const v = state.views.find((vw) => vw.id === route.id);
      if (v) expandSpaceChain(v.spaceId);
    } else if (route.page === 'whiteboard') {
      setTab('workspace');
      const w = state.whiteboards.find((wb) => wb.id === route.id);
      if (w) expandSpaceChain(w.spaceId);
    } else if (route.page === 'entity') {
      setTab('workspace');
      const ent = state.entities.find((e) => e.id === route.id && !e.deletedAt);
      const db = ent ? state.databases.find((d) => d.id === ent.databaseId) : null;
      if (db) {
        expandSpaceChain(db.spaceId);
        setExpandedDbs((prev) => ({ ...prev, [db.id]: true }));
      }
    }

    window.setTimeout(() => {
      const el = treeScrollRef.current?.querySelector('[data-sidebar-active="true"]');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const sortSpacesList = (list: Space[]): Space[] => {
    const arr = [...list];
    switch (sidebarPrefs.spaceSort) {
      case 'name-asc':
        return arr.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      case 'name-desc':
        return arr.sort((a, b) => b.name.localeCompare(a.name, 'pt-BR'));
      case 'recent':
        return arr.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      case 'manual':
      default:
        return arr.sort((a, b) => {
          const oa = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
          const ob = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
          return oa - ob;
        });
    }
  };

  const sortDocsList = (list: DocumentItem[]): DocumentItem[] => {
    const arr = [...list];
    switch (sidebarPrefs.itemSort) {
      case 'name-asc':
        return arr.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));
      case 'name-desc':
        return arr.sort((a, b) => (b.title || '').localeCompare(a.title || '', 'pt-BR'));
      case 'updated':
        return arr.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      default:
        return arr;
    }
  };

  const sortNamedItems = <T extends { name: string; updatedAt?: string; createdAt?: string }>(
    list: T[]
  ): T[] => {
    const arr = [...list];
    switch (sidebarPrefs.itemSort) {
      case 'name-asc':
        return arr.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      case 'name-desc':
        return arr.sort((a, b) => b.name.localeCompare(a.name, 'pt-BR'));
      case 'updated':
        return arr.sort((a, b) =>
          (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
        );
      default:
        return arr;
    }
  };

  const moveSpaceUpDown = (spaceId: string, direction: 'up' | 'down') => {
    const target = state.spaces.find((s) => s.id === spaceId);
    if (!target) return;
    const siblings = sortSpacesList(
      state.spaces.filter(
        (s) => (s.parentSpaceId ?? null) === (target.parentSpaceId ?? null) && !isSpaceHidden(s)
      )
    );
    const idx = siblings.findIndex((s) => s.id === spaceId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= siblings.length) return;
    reorderSpaces(spaceId, siblings[swapIdx].id);
    // Persist explicit order numbers & switch to manual sort
    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);
    reordered.forEach((s, i) => updateSpace(s.id, { order: i }));
    if (sidebarPrefs.spaceSort !== 'manual') {
      updateSidebarPrefs({ spaceSort: 'manual' });
    }
  };

  const handleDropOnSpace = (e: React.DragEvent, targetSpaceId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    if (!dragPayload) return;
    if (dragPayload.kind === 'space') {
      if (dragPayload.id !== targetSpaceId) {
        reorderSpaces(dragPayload.id, targetSpaceId);
        if (sidebarPrefs.spaceSort !== 'manual') {
          updateSidebarPrefs({ spaceSort: 'manual' });
        }
      }
    } else if (dragPayload.kind === 'document') {
      moveDocument(dragPayload.id, targetSpaceId, null);
      setExpandedSpaces((p) => ({ ...p, [targetSpaceId]: true }));
    } else if (dragPayload.kind === 'database') {
      updateDatabase(dragPayload.id, { spaceId: targetSpaceId });
      setExpandedSpaces((p) => ({ ...p, [targetSpaceId]: true }));
    } else if (dragPayload.kind === 'view') {
      moveViewToSpace(dragPayload.id, targetSpaceId);
      setExpandedSpaces((p) => ({ ...p, [targetSpaceId]: true }));
    } else if (dragPayload.kind === 'whiteboard') {
      moveWhiteboardToSpace(dragPayload.id, targetSpaceId);
      setExpandedSpaces((p) => ({ ...p, [targetSpaceId]: true }));
    }
    setDragPayload(null);
  };

  const handleDropOnDoc = (e: React.DragEvent, targetDoc: DocumentItem) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    if (!dragPayload || dragPayload.kind !== 'document' || dragPayload.id === targetDoc.id) return;
    moveDocument(dragPayload.id, targetDoc.spaceId, targetDoc.id);
    setExpandedDocs((p) => ({ ...p, [targetDoc.id]: true }));
    setDragPayload(null);
  };

  const renderDocTree = (
    docs: DocumentItem[],
    parentId: string | null = null,
    depth = 0
  ): React.ReactNode => {
    return sortDocsList(docs.filter((d) => (d.parentId ?? null) === parentId)).map((doc) => {
        const active = route.page === 'document' && route.id === doc.id;
        const children = docs.filter((c) => c.parentId === doc.id);
        const hasChildren = children.length > 0;
        const isDocOpen = expandedDocs[doc.id] ?? true;
        const isRenamingThis = renaming?.kind === 'document' && renaming.id === doc.id;
        const isDropOver = dropTarget === `doc:${doc.id}`;

        return (
          <div key={doc.id}>
            <div
              data-sidebar-active={active ? 'true' : undefined}
              draggable={!isRenamingThis}
              onContextMenu={(e) => openContext(e, 'document', doc.id, true)}
              onDragStart={(e) => {
                e.stopPropagation();
                setDragPayload({ kind: 'document', id: doc.id });
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => {
                setDragPayload(null);
                setDropTarget(null);
              }}
              onDragOver={(e) => {
                if (dragPayload?.kind === 'document' && dragPayload.id !== doc.id) {
                  e.preventDefault();
                  e.stopPropagation();
                  setDropTarget(`doc:${doc.id}`);
                }
              }}
              onDragLeave={() => {
                if (dropTarget === `doc:${doc.id}`) setDropTarget(null);
              }}
              onDrop={(e) => handleDropOnDoc(e, doc)}
              style={{ paddingLeft: `${6 + depth * 12}px` }}
              className={`group flex items-center gap-1 pr-1 py-1 rounded-md transition-colors ${
                isDropOver
                  ? 'ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]'
                  : active
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {hasChildren ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedDocs((p) => ({ ...p, [doc.id]: !isDocOpen }));
                  }}
                  className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {isDocOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                </button>
              ) : (
                <span className="w-3 shrink-0" />
              )}

              {isRenamingThis ? (
                <input
                  type="text"
                  value={renaming.value}
                  autoFocus
                  onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setRenaming(null);
                  }}
                  className="flex-1 min-w-0 px-1 py-0.5 text-[12.5px] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none border border-[var(--accent)]"
                />
              ) : (() => {
                const docSealed = isItemLockedAndSealed(doc, state.spaces, isVaultUnlocked);
                return (
                  <button
                    onClick={(e) => {
                      if (docSealed) {
                        openUnlockModal('Desbloqueie o cofre para abrir esta nota protegida.', () => {
                          setRoute({ page: 'document', id: doc.id });
                        });
                        return;
                      }
                      if (e.shiftKey) openInSplit({ page: 'document', id: doc.id });
                      else setRoute({ page: 'document', id: doc.id });
                      onNavigateMobile?.();
                    }}
                    title={
                      docSealed
                        ? 'Nota protegida no Cofre'
                        : `${doc.title || 'Untitled'} (Documento)`
                    }
                    className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                  >
                    {docSealed ? (
                      <Lock size={12.5} style={{ color: 'var(--accent)' }} className="shrink-0" />
                    ) : (
                      <span className="text-[13px] leading-none shrink-0">{doc.icon || '📄'}</span>
                    )}
                    <span className="truncate">
                      {docSealed ? 'Nota bloqueada' : doc.title || 'Untitled'}
                    </span>
                    {doc.isLocked && isVaultUnlocked && (
                      <Unlock size={10.5} className="text-emerald-500 shrink-0" />
                    )}
                  </button>
                );
              })()}

              {!isRenamingThis && (
                <>
                  {sidebarPrefs.showTypeBadges && (
                    <span className="group-hover:hidden text-[9.5px] px-1 py-0.2 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] shrink-0">
                      Doc
                    </span>
                  )}
                  <div className="flex md:hidden md:group-hover:flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={(e) => openContext(e, 'document', doc.id)}
                      title="Mais opções (ou botão direito)"
                      className="p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <MoreHorizontal size={13} />
                    </button>
                    <button
                      onClick={(e) => openAddPopover(e, doc.spaceId, doc.id)}
                      title="Adicionar sub-item"
                      className="p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </>
              )}
            </div>

            {hasChildren && isDocOpen && renderDocTree(docs, doc.id, depth + 1)}
          </div>
        );
      });
  };

  if (collapsed) {
    return (
      <aside
        className="w-12 shrink-0 h-full flex flex-col items-center py-3 gap-2 border-r select-none"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <button
          onClick={onToggleCollapse}
          title="Expandir barra lateral"
          className="p-2 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
        >
          <PanelLeftOpen size={17} />
        </button>
        <button
          onClick={() => setRoute({ page: 'home' })}
          title="Home"
          className={`p-2 rounded-md cursor-pointer ${
            route.page === 'home'
              ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Home size={17} />
        </button>
        <button
          onClick={() => {
            openOrCreateDailyNote(undefined, {
              preferredSpaceId: settings?.dailyNotesSpaceId,
            });
            onNavigateMobile?.();
          }}
          title="Nota de Hoje (Alt+D)"
          className="p-2 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <CalendarCheck size={17} style={{ color: 'var(--accent)' }} />
        </button>
        <button
          onClick={() => setSearchOpen(true)}
          title="Buscar (Ctrl+K)"
          className="p-2 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <Search size={17} />
        </button>
        <button
          onClick={() => setRoute({ page: 'graph' })}
          title="Grafo de Conhecimento"
          className={`p-2 rounded-md cursor-pointer ${
            route.page === 'graph'
              ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Network size={17} />
        </button>
        <button
          onClick={() =>
            openOrCreateDailyNote(undefined, { preferredSpaceId: settings?.dailyNotesSpaceId })
          }
          title="Nota Diária"
          className="p-2 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <CalendarCheck size={17} />
        </button>
        <div className="mt-auto flex flex-col items-center gap-2">
          <button
            onClick={() => setRoute({ page: 'settings' })}
            title="Configurações"
            className="p-2 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Settings size={17} />
          </button>
          <button
            onClick={toggleTheme}
            title="Alternar tema"
            className="p-2 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {state.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      onClickCapture={(e) => {
        if (e.ctrlKey || e.metaKey) {
          markNextNavigationInNewTab();
        }
      }}
      onAuxClickCapture={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          markNextNavigationInNewTab();
          const btn = (e.target as HTMLElement | null)?.closest('button');
          if (btn) btn.click();
        }
      }}
      className="w-full md:w-[var(--sidebar-w)] shrink-0 h-full flex flex-col border-r select-none text-[13px] relative"
      style={{
        background: 'var(--bg-sidebar)',
        borderColor: 'var(--border-subtle)',
        ['--sidebar-w' as string]: `${sidebarWidth}px`,
      }}
    >
      {/* Desktop Resizable Right Border Handle (220px–420px; double-click resets to 260px) */}
      <div
        role="separator"
        aria-orientation="vertical"
        title="Arraste para redimensionar · Duplo clique para restaurar largura padrão"
        onMouseDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        onDoubleClick={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
        className={`hidden md:block absolute top-0 right-0 bottom-0 w-1.5 z-30 cursor-col-resize transition-colors ${
          isResizing ? 'bg-[var(--accent)]/60' : 'hover:bg-[var(--accent)]/40'
        }`}
      />
      {/* Top Workspace Header */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <button
          onClick={() => {
            setRoute({ page: 'home' });
            onNavigateMobile?.();
          }}
          className="flex items-center gap-2 font-semibold text-[14px] text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
        >
          <ZureaLogo size={24} />
          <span className="truncate max-w-[110px]">{state.workspaceName}</span>
        </button>
        <div className="flex items-center gap-0.5">
          {vaultEnabled && (
            <button
              type="button"
              onClick={() => {
                if (isVaultUnlocked) {
                  void lockVault();
                  showToast('Cofre trancado 🔒');
                } else {
                  openUnlockModal('Desbloqueie o cofre para acessar seus espaços e notas protegidas.');
                }
              }}
              title={isVaultUnlocked ? 'Trancar Cofre agora' : 'Desbloquear Cofre'}
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              style={{ color: isVaultUnlocked ? '#10b981' : 'var(--accent)' }}
            >
              {isVaultUnlocked ? <Unlock size={14} /> : <Lock size={14} />}
            </button>
          )}
          <button
            onClick={() => {
              undo();
              showToast('Desfeito (Ctrl+Z)');
            }}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            className={`p-1.5 rounded-md ${
              canUndo
                ? 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                : 'text-[var(--text-muted)] opacity-35 cursor-not-allowed'
            }`}
          >
            <Undo2 size={14} />
          </button>
          <button
            onClick={() => {
              redo();
              showToast('Refeito (Ctrl+Y)');
            }}
            disabled={!canRedo}
            title="Refazer (Ctrl+Y)"
            className={`p-1.5 rounded-md ${
              canRedo
                ? 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                : 'text-[var(--text-muted)] opacity-35 cursor-not-allowed'
            }`}
          >
            <Redo2 size={14} />
          </button>
          <button
            onClick={onToggleCollapse}
            title="Recolher barra lateral"
            className="p-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <PanelLeftClose size={15} />
          </button>
          <button
            onClick={() => createDocument(null, 'New document')}
            title="Novo documento rápido"
            className="p-1.5 rounded-md text-white cursor-pointer transition-colors"
            style={{ background: 'var(--accent)' }}
          >
            <SquarePen size={14} />
          </button>
        </div>
      </div>

      {/* Primary Navigation (with collapsible compact mode) */}
      <div className="px-2 space-y-0.5">
        <div className="flex items-center justify-between px-1.5 pb-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Atalhos
          </span>
          <button
            type="button"
            onClick={() => setTopCompact((c) => !c)}
            title={topCompact ? 'Expandir atalhos superiores' : 'Recolher atalhos superiores'}
            className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {topCompact ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>
        </div>

        {!topCompact && (
          <>
            <button
              onClick={() => {
                setRoute({ page: 'home' });
                onNavigateMobile?.();
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                route.page === 'home'
                  ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Home size={15} />
              <span>{t('home')}</span>
            </button>

            <button
              onClick={() => {
                openOrCreateDailyNote(undefined, {
                  preferredSpaceId: settings?.dailyNotesSpaceId,
                });
                onNavigateMobile?.();
              }}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <CalendarCheck size={15} style={{ color: 'var(--accent)' }} />
                <span>Nota de Hoje</span>
              </span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] font-mono">
                Alt D
              </kbd>
            </button>

            <button
              onClick={() => setSearchOpen(true)}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Search size={15} />
                <span>{t('search')}</span>
              </span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] font-mono">
                Ctrl K
              </kbd>
            </button>

            <button
              onClick={() => {
                setRoute({ page: 'inbox' });
                onNavigateMobile?.();
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                route.page === 'inbox'
                  ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Inbox size={15} />
                <span>{t('inbox')}</span>
              </span>
              {unreadCount > 0 && (
                <span
                  className="text-[11px] font-semibold px-1.5 py-0.2 rounded-full text-white"
                  style={{ background: 'var(--accent)' }}
                >
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent('zurea:open-ai-assistant', { detail: { tab: 'chat' } })
                );
                onNavigateMobile?.();
              }}
              title="Assistente IA Contextual (Alt+I)"
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Sparkles size={15} style={{ color: 'var(--accent)' }} />
                <span className="truncate">Assistente IA</span>
              </span>
              <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">Alt+I</span>
            </button>

            <button
              onClick={() => {
                setRoute({ page: 'flashcards' });
                onNavigateMobile?.();
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                route.page === 'flashcards'
                  ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Brain size={15} />
                <span className="truncate">Revisão (Flashcards)</span>
              </span>
              {(() => {
                const dueCount = extractFlashcardsFromWorkspace(
                  state.documents,
                  state.spaces,
                  {
                    includeAllToggles: true,
                    includeTutorials: false,
                    isVaultUnlocked,
                    schedules: state.settings?.flashcardSchedules,
                  }
                ).filter((c) => c.status === 'due' || c.status === 'new').length;
                if (dueCount <= 0) return null;
                return (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10.5px] font-bold text-white shrink-0"
                    style={{ background: 'var(--accent)' }}
                  >
                    {dueCount > 99 ? '99+' : dueCount}
                  </span>
                );
              })()}
            </button>

            <button
              onClick={() => {
                setRoute({ page: 'investigation' });
                onNavigateMobile?.();
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                route.page === 'investigation'
                  ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FolderLock size={15} />
              <span>Investigação &amp; OSINT</span>
            </button>

            {/* 3 well-distributed quick icons (removed redundant Hoje) */}
            <div className="grid grid-cols-3 gap-1 pt-1">
              <button
                onClick={() => {
                  setRoute({ page: 'graph' });
                  onNavigateMobile?.();
                }}
                title="Grafo de Conhecimento"
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-md text-[10.5px] cursor-pointer ${
                  route.page === 'graph'
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Network size={14} />
                <span>{t('graph')}</span>
              </button>
              <button
                onClick={() => {
                  setRoute({ page: 'reports' });
                  onNavigateMobile?.();
                }}
                title="Gráficos & Relatórios"
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-md text-[10.5px] cursor-pointer ${
                  route.page === 'reports'
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BarChart3 size={14} />
                <span>{t('charts')}</span>
              </button>
              <button
                onClick={() => {
                  setRoute({ page: 'templates' });
                  onNavigateMobile?.();
                }}
                title="Space Templates"
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-md text-[10.5px] cursor-pointer ${
                  route.page === 'templates'
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutTemplate size={14} />
                <span>{t('templates')}</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Workspace / Personal Segmented Switch */}
      <div className="px-2.5 mt-2.5 mb-1 flex items-center justify-between gap-1">
        <div
          className="inline-flex p-0.5 rounded-md border text-[12px]"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            onClick={() => setTab('workspace')}
            className={`px-2.5 py-1 rounded-[5px] transition-colors cursor-pointer ${
              tab === 'workspace'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t('workspace')}
          </button>
          <button
            onClick={() => setTab('personal')}
            className={`px-2.5 py-1 rounded-[5px] transition-colors cursor-pointer ${
              tab === 'personal'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t('personal')}
          </button>
        </div>

        {tab === 'workspace' && (
          <button
            onClick={() => setCreatingSpace((v) => !v)}
            title="Novo Space"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Plus size={13} />
            <span className="hidden sm:inline">Espaço</span>
          </button>
        )}
      </div>

      {/* Compact Space Tree Toolbar */}
      <div className="px-2.5 pb-1.5 flex items-center justify-between gap-0.5 relative">
        <div className="flex items-center gap-0.5">
          {vaultEnabled && (
            <button
              type="button"
              onClick={() => {
                if (isVaultUnlocked) {
                  void lockVault();
                  showToast('Cofre trancado 🔒');
                } else {
                  openUnlockModal('Desbloqueie o cofre para acessar seus espaços e notas protegidas.');
                }
              }}
              title={isVaultUnlocked ? 'Trancar Cofre agora' : 'Desbloquear Cofre'}
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              style={{ color: isVaultUnlocked ? '#10b981' : 'var(--accent)' }}
            >
              {isVaultUnlocked ? <Unlock size={14} /> : <Lock size={14} />}
            </button>
          )}
          <button
            type="button"
            onClick={expandAllTree}
            title="Expandir tudo"
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronsUpDown size={13} />
          </button>
          <button
            type="button"
            onClick={collapseAllTree}
            title="Retrair tudo"
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronsDownUp size={13} />
          </button>
          <button
            type="button"
            onClick={locateActiveItem}
            title="Localizar item ativo na árvore"
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LocateFixed size={13} />
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          {/* Sort Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOptionsPopoverOpen(false);
                setSortPopoverOpen((v) => !v);
              }}
              title="Ordenar espaços e itens"
              className={`p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer ${
                sortPopoverOpen ||
                sidebarPrefs.spaceSort !== 'manual' ||
                sidebarPrefs.itemSort !== 'manual'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowUpDown size={13} />
            </button>
            {sortPopoverOpen && (
              <div
                data-zurea-popover="open"
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-7 z-50 w-56 p-2.5 rounded-xl border space-y-2.5 text-[12px]"
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Ordenar Espaços
                  </div>
                  {(
                    [
                      { id: 'manual', label: 'Manual (arrastar)' },
                      { id: 'name-asc', label: 'Nome (A → Z)' },
                      { id: 'name-desc', label: 'Nome (Z → A)' },
                      { id: 'recent', label: 'Mais recentes' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSidebarPrefs({ spaceSort: opt.id as SidebarSpaceSort })}
                      className={`w-full text-left px-2 py-1 rounded-md cursor-pointer ${
                        sidebarPrefs.spaceSort === opt.id
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="border-t pt-2 space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Ordenar Itens nos Espaços
                  </div>
                  {(
                    [
                      { id: 'manual', label: 'Manual' },
                      { id: 'name-asc', label: 'Nome (A → Z)' },
                      { id: 'name-desc', label: 'Nome (Z → A)' },
                      { id: 'updated', label: 'Última edição' },
                      { id: 'group-by-type', label: 'Agrupar (Docs → Bancos → Quadros)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSidebarPrefs({ itemSort: opt.id as SidebarItemSort })}
                      className={`w-full text-left px-2 py-1 rounded-md cursor-pointer ${
                        sidebarPrefs.itemSort === opt.id
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Filter Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowFilter((v) => !v);
              setSidebarFilter('');
              setTypeFilter('all');
            }}
            title="Filtrar espaços e itens"
            className={`p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer ${
              showFilter || sidebarFilter || typeFilter !== 'all'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Search size={13} />
          </button>

          {/* Sidebar Options Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSortPopoverOpen(false);
                setOptionsPopoverOpen((v) => !v);
              }}
              title="Opções da Sidebar"
              className={`p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer ${
                optionsPopoverOpen
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal size={13} />
            </button>
            {optionsPopoverOpen && (
              <div
                data-zurea-popover="open"
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-7 z-50 w-56 p-2.5 rounded-xl border space-y-1.5 text-[12px]"
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] pb-1">
                  Opções da Sidebar
                </div>
                {(
                  [
                    {
                      key: 'showHiddenSpaces' as const,
                      label: 'Mostrar espaços ocultos',
                      val: sidebarPrefs.showHiddenSpaces,
                    },
                    {
                      key: 'showTypeBadges' as const,
                      label: 'Mostrar etiquetas de tipo',
                      val: sidebarPrefs.showTypeBadges,
                    },
                    {
                      key: 'showItemCounts' as const,
                      label: 'Mostrar contador de itens',
                      val: sidebarPrefs.showItemCounts,
                    },
                    {
                      key: 'showFavoritesSection' as const,
                      label: 'Mostrar seção Favoritos',
                      val: sidebarPrefs.showFavoritesSection,
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer text-[var(--text-primary)]"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={item.val}
                      onChange={(e) => updateSidebarPrefs({ [item.key]: e.target.checked })}
                      className="cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {showFilter && (
        <div className="px-2.5 mb-2 space-y-1.5">
          <input
            type="text"
            value={sidebarFilter}
            onChange={(e) => setSidebarFilter(e.target.value)}
            placeholder="Filtrar espaços, docs, bancos..."
            autoFocus
            className="w-full px-2.5 py-1 text-[12px] rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'docs', label: 'Docs' },
                { id: 'databases', label: 'Bancos' },
                { id: 'whiteboards', label: 'Quadros' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTypeFilter(pill.id)}
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium transition-colors cursor-pointer shrink-0 ${
                  typeFilter === pill.id
                    ? 'bg-[var(--accent-soft)] text-[var(--text-active)] font-semibold'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {creatingSpace && tab === 'workspace' && (
        <form onSubmit={handleCreateSpace} className="px-2.5 mb-2 flex gap-1">
          <input
            type="text"
            value={newSpaceName}
            onChange={(e) => setNewSpaceName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setNewSpaceName('');
                setCreatingSpace(false);
              }
            }}
            onBlur={() => {
              if (!newSpaceName.trim()) {
                setCreatingSpace(false);
              }
            }}
            placeholder="Nome do espaço..."
            autoFocus
            className="flex-1 min-w-0 px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <button
            type="submit"
            className="px-2 py-1 text-[12px] rounded-md text-white font-medium cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            Criar
          </button>
        </form>
      )}

      {/* Tree Content (Draggable!) */}
      <div
        ref={treeScrollRef}
        onClick={() => {
          if (sortPopoverOpen) setSortPopoverOpen(false);
          if (optionsPopoverOpen) setOptionsPopoverOpen(false);
        }}
        className="flex-1 overflow-y-auto px-2 pb-3 space-y-1"
      >
        {tab === 'workspace' ? (
          (() => {
            const visibleFavorites = state.favorites;
            const showFavBlock =
              sidebarPrefs.showFavoritesSection && visibleFavorites.length > 0 && !query;

            const renderSpaceNode = (space: Space, depth: number, mutedHidden = false): React.ReactNode => {
              const childSpaces = sortSpacesList(
                state.spaces.filter(
                  (s) =>
                    (s.parentSpaceId ?? null) === space.id &&
                    (sidebarPrefs.showHiddenSpaces || !isSpaceHidden(s))
                )
              );
              const spaceDocs =
                typeFilter === 'all' || typeFilter === 'docs'
                  ? state.documents.filter(
                      (d) =>
                        !d.deletedAt &&
                        d.spaceId === space.id &&
                        (!query || d.title.toLowerCase().includes(query))
                    )
                  : [];
              const spaceDbs =
                typeFilter === 'all' || typeFilter === 'databases'
                  ? sortNamedItems(
                      state.databases.filter(
                        (db) => db.spaceId === space.id && (!query || db.name.toLowerCase().includes(query))
                      )
                    )
                  : [];
              const spaceViews =
                typeFilter === 'all' || typeFilter === 'databases'
                  ? sortNamedItems(
                      state.views.filter(
                        (v) => v.spaceId === space.id && (!query || v.name.toLowerCase().includes(query))
                      )
                    )
                  : [];
              const spaceWbs =
                typeFilter === 'all' || typeFilter === 'whiteboards'
                  ? sortNamedItems(
                      state.whiteboards.filter(
                        (w) => w.spaceId === space.id && (!query || w.name.toLowerCase().includes(query))
                      )
                    )
                  : [];
              const renderedChildSpaces = childSpaces
                .map((cs) => renderSpaceNode(cs, depth + 1, mutedHidden))
                .filter(Boolean);

              const totalItemsCount =
                spaceDocs.length + spaceDbs.length + spaceViews.length + spaceWbs.length + childSpaces.length;

              if (
                (query || typeFilter !== 'all') &&
                spaceDocs.length === 0 &&
                spaceDbs.length === 0 &&
                spaceViews.length === 0 &&
                spaceWbs.length === 0 &&
                renderedChildSpaces.length === 0 &&
                (!query || !space.name.toLowerCase().includes(query))
              ) {
                return null;
              }

              const isExpanded = query || typeFilter !== 'all' ? true : !!expandedSpaces[space.id];
              const isSpaceDrop = dropTarget === `space:${space.id}`;
              const isSpaceActive = route.page === 'space' && route.id === space.id;

              const renderWhiteboardsBlock = () =>
                spaceWbs.map((wb) => {
                  const active = route.page === 'whiteboard' && route.id === wb.id;
                  const isRenamingThis = renaming?.kind === 'whiteboard' && renaming.id === wb.id;
                  return (
                    <div
                      key={wb.id}
                      data-sidebar-active={active ? 'true' : undefined}
                      draggable={!isRenamingThis}
                      onContextMenu={(e) => openContext(e, 'whiteboard', wb.id, true)}
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setDragPayload({ kind: 'whiteboard', id: wb.id });
                      }}
                      onDragEnd={() => {
                        setDragPayload(null);
                        setDropTarget(null);
                      }}
                      className={`group flex items-center gap-1 px-2 py-1 rounded-md transition-colors ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isRenamingThis ? (
                        <input
                          type="text"
                          value={renaming.value}
                          autoFocus
                          onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename();
                            if (e.key === 'Escape') setRenaming(null);
                          }}
                          className="flex-1 min-w-0 px-1 py-0.5 text-[12.5px] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none border border-[var(--accent)]"
                        />
                      ) : (
                        <button
                          onClick={(e) => {
                            if (e.shiftKey) openInSplit({ page: 'whiteboard', id: wb.id });
                            else setRoute({ page: 'whiteboard', id: wb.id });
                            onNavigateMobile?.();
                          }}
                          title={`${wb.name} (Quadro)`}
                          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                        >
                          <Palette size={13} className="text-amber-500 shrink-0" />
                          <span className="truncate">{wb.name}</span>
                        </button>
                      )}
                      {!isRenamingThis && (
                        <>
                          {sidebarPrefs.showTypeBadges && (
                            <span className="group-hover:hidden text-[9.5px] px-1 py-0.2 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                              {t('badgeCanvas')}
                            </span>
                          )}
                          <button
                            onClick={(e) => openContext(e, 'whiteboard', wb.id)}
                            className="block md:hidden md:group-hover:block p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                          >
                            <MoreHorizontal size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  );
                });

              const renderDatabasesBlock = () =>
                spaceDbs.map((db) => {
                  const dbOpen = !!expandedDbs[db.id];
                  const isRenamingDb = renaming?.kind === 'database' && renaming.id === db.id;
                  const isDbActive = route.page === 'database' && route.id === db.id;
                  return (
                    <div key={db.id} className="space-y-0.5">
                      <div
                        data-sidebar-active={isDbActive ? 'true' : undefined}
                        draggable={!isRenamingDb}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          setDragPayload({ kind: 'database', id: db.id });
                        }}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setDropTarget(null);
                        }}
                        onContextMenu={(e) => openContext(e, 'database', db.id, true)}
                        className="group flex items-center"
                      >
                        <button
                          onClick={() => toggleDb(db.id)}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {dbOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        </button>
                        {isRenamingDb ? (
                          <input
                            type="text"
                            value={renaming.value}
                            autoFocus
                            onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                            onBlur={commitRename}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') setRenaming(null);
                            }}
                            className="flex-1 min-w-0 px-1 py-0.5 text-[12.5px] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none border border-[var(--accent)]"
                          />
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setExpandedDbs((p) => ({ ...p, [db.id]: true }));
                                setRoute({ page: 'database', id: db.id, tab: 'fields' });
                                onNavigateMobile?.();
                              }}
                              title={`${db.name} (Banco de Dados)`}
                              className={`flex-1 min-w-0 flex items-center gap-1.5 px-1.5 py-1 rounded-md transition-colors cursor-pointer ${
                                isDbActive
                                  ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <DbIcon size={13} style={{ color: db.color }} className="shrink-0" />
                              <span className="truncate">{db.name}</span>
                            </button>
                            {sidebarPrefs.showTypeBadges && (
                              <span
                                className="group-hover:hidden text-[9.5px] px-1 py-0.2 rounded shrink-0"
                                style={{ background: `${db.color}20`, color: db.color }}
                              >
                                {t('badgeDb')}
                              </span>
                            )}
                            <button
                              onClick={(e) => openContext(e, 'database', db.id)}
                              className="block md:hidden md:group-hover:block p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                            >
                              <MoreHorizontal size={13} />
                            </button>
                          </>
                        )}
                      </div>

                      {dbOpen && (
                        <div className="pl-5 space-y-0.5">
                          {(
                            [
                              { id: 'fields', label: t('tabFields'), icon: <SlidersHorizontal size={12} /> },
                              { id: 'relations', label: t('tabRelations'), icon: <GitBranch size={12} /> },
                              { id: 'automations', label: t('tabAutomations'), icon: <Zap size={12} /> },
                              { id: 'buttons', label: t('tabButtons'), icon: <MousePointerClick size={12} /> },
                            ] as const
                          ).map((sub) => {
                            const active =
                              route.page === 'database' &&
                              route.id === db.id &&
                              route.tab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                onClick={() => {
                                  setRoute({ page: 'database', id: db.id, tab: sub.id });
                                  onNavigateMobile?.();
                                }}
                                className={`w-full flex items-center gap-2 px-2 py-1 rounded-md text-[12px] cursor-pointer ${
                                  active
                                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                {sub.icon}
                                <span>{sub.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                });

              const renderViewsBlock = () =>
                spaceViews.map((view) => {
                  const active = route.page === 'view' && route.id === view.id;
                  const isRenamingThis = renaming?.kind === 'view' && renaming.id === view.id;
                  return (
                    <div
                      key={view.id}
                      data-sidebar-active={active ? 'true' : undefined}
                      draggable={!isRenamingThis}
                      onContextMenu={(e) => openContext(e, 'view', view.id, true)}
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setDragPayload({ kind: 'view', id: view.id });
                      }}
                      onDragEnd={() => {
                        setDragPayload(null);
                        setDropTarget(null);
                      }}
                      className={`group flex items-center gap-1 px-2 py-1 rounded-md transition-colors ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isRenamingThis ? (
                        <input
                          type="text"
                          value={renaming.value}
                          autoFocus
                          onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename();
                            if (e.key === 'Escape') setRenaming(null);
                          }}
                          className="flex-1 min-w-0 px-1 py-0.5 text-[12.5px] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none border border-[var(--accent)]"
                        />
                      ) : (
                        <button
                          onClick={(e) => {
                            if (e.shiftKey) openInSplit({ page: 'view', id: view.id });
                            else setRoute({ page: 'view', id: view.id });
                            onNavigateMobile?.();
                          }}
                          title={`${view.name} (${viewBadgeLabel(view.type)})`}
                          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                        >
                          {viewIcon(view.type)}
                          <span className="truncate">{view.name}</span>
                        </button>
                      )}
                      {!isRenamingThis && (
                        <>
                          {sidebarPrefs.showTypeBadges && (
                            <span className="group-hover:hidden text-[9.5px] px-1 py-0.2 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] shrink-0">
                              {viewBadgeLabel(view.type)}
                            </span>
                          )}
                          <button
                            onClick={(e) => openContext(e, 'view', view.id)}
                            className="block md:hidden md:group-hover:block p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                          >
                            <MoreHorizontal size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  );
                });

              return (
              <div
                key={space.id}
                className={`space-y-0.5 rounded-lg transition-colors ${
                  mutedHidden ? 'opacity-65' : ''
                } ${isSpaceDrop ? 'ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]/50' : ''}`}
                onDragOver={(e) => {
                  if (dragPayload) {
                    e.preventDefault();
                    setDropTarget(`space:${space.id}`);
                  }
                }}
                onDragLeave={() => {
                  if (dropTarget === `space:${space.id}`) setDropTarget(null);
                }}
                onDrop={(e) => handleDropOnSpace(e, space.id)}
              >
                <div
                  data-sidebar-active={isSpaceActive ? 'true' : undefined}
                  draggable={!(renaming?.kind === 'space' && renaming.id === space.id)}
                  onContextMenu={(e) => openContext(e, 'space', space.id, true)}
                  onDragStart={(e) => {
                    setDragPayload({ kind: 'space', id: space.id });
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', space.id);
                  }}
                  onDragEnd={() => {
                    setDragPayload(null);
                    setDropTarget(null);
                  }}
                  className={`group flex items-center gap-1 px-1.5 py-1.5 rounded-md font-medium transition-colors ${
                    isSpaceActive
                      ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                      : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                  }`}
                >
                  {renaming?.kind === 'space' && renaming.id === space.id ? (
                    <input
                      type="text"
                      value={renaming.value}
                      autoFocus
                      onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setRenaming(null);
                      }}
                      className="flex-1 min-w-0 px-1.5 py-0.5 text-[12.5px] rounded bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none border border-[var(--accent)]"
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isItemLockedAndSealed(space, state.spaces, isVaultUnlocked)) {
                            openUnlockModal(`Desbloqueie o cofre para abrir "${space.name}".`, () => {
                              setExpandedSpaces((prev) => ({ ...prev, [space.id]: true }));
                            });
                            return;
                          }
                          toggleSpace(space.id);
                        }}
                        title={
                          isItemLockedAndSealed(space, state.spaces, isVaultUnlocked)
                            ? 'Espaço bloqueado no Cofre'
                            : isExpanded
                              ? 'Recolher espaço'
                              : 'Expandir espaço'
                        }
                        className="p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-pointer shrink-0"
                      >
                        {isItemLockedAndSealed(space, state.spaces, isVaultUnlocked) ? (
                          <Lock size={12.5} style={{ color: 'var(--accent)' }} />
                        ) : isExpanded ? (
                          <ChevronDown size={13} />
                        ) : (
                          <ChevronRight size={13} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isItemLockedAndSealed(space, state.spaces, isVaultUnlocked)) {
                            openUnlockModal(`Desbloqueie o cofre para acessar "${space.name}".`, () => {
                              setExpandedSpaces((prev) => ({ ...prev, [space.id]: true }));
                              setRoute({ page: 'space', id: space.id, parentDocId: null });
                            });
                            return;
                          }
                          const targetView = space.defaultViewId
                            ? state.views.find((v) => v.id === space.defaultViewId)
                            : null;
                          if (targetView) {
                            setRoute({ page: 'view', id: targetView.id });
                          } else {
                            setRoute({ page: 'space', id: space.id, parentDocId: null });
                          }
                          onNavigateMobile?.();
                        }}
                        title={
                          space.isLocked
                            ? `${space.name} (Protegido no Cofre)`
                            : `${space.name} (Espaço)`
                        }
                        className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                      >
                        <span className="text-[14px] leading-none shrink-0">{space.icon}</span>
                        <span className="truncate">{space.name}</span>
                        {space.isLocked && isVaultUnlocked && (
                          <Unlock size={11} className="text-emerald-500 shrink-0" />
                        )}
                      </button>
                      {!isExpanded && sidebarPrefs.showItemCounts && totalItemsCount > 0 && (
                        <span className="md:group-hover:hidden text-[10px] font-medium text-[var(--text-muted)] tabular-nums shrink-0 px-1">
                          {totalItemsCount}
                        </span>
                      )}
                      {sidebarPrefs.showTypeBadges && (
                        <span className="md:group-hover:hidden text-[9.5px] px-1 py-0.2 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] shrink-0">
                          {t('badgeSpace')}
                        </span>
                      )}
                      <div className="flex md:hidden md:group-hover:flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={(e) => openContext(e, 'space', space.id)}
                          title="Opções do Space (ou botão direito)"
                          className="p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          <MoreHorizontal size={13} />
                        </button>
                        <button
                          onClick={(e) => openAddPopover(e, space.id, null)}
                          title="Novo item neste Space"
                          className="p-0.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {isExpanded && !isItemLockedAndSealed(space, state.spaces, isVaultUnlocked) && (
                  <div className="pl-3 space-y-0.5">
                    {renderedChildSpaces}
                    {renderDocTree(spaceDocs, null, 0)}
                    {sidebarPrefs.itemSort === 'group-by-type' ? (
                      <>
                        {renderDatabasesBlock()}
                        {renderViewsBlock()}
                        {renderWhiteboardsBlock()}
                      </>
                    ) : (
                      <>
                        {renderWhiteboardsBlock()}
                        {renderDatabasesBlock()}
                        {renderViewsBlock()}
                      </>
                    )}
                    {creatingDbForSpace === space.id && (
                      <form onSubmit={(e) => handleCreateDb(e, space.id)} className="flex gap-1 px-1 py-1">
                        <input
                          type="text"
                          value={newDbName}
                          onChange={(e) => setNewDbName(e.target.value)}
                          placeholder="Nome do Database..."
                          autoFocus
                          onKeyDown={(e) => e.key === 'Escape' && setCreatingDbForSpace(null)}
                          className="flex-1 min-w-0 px-2 py-1 text-[12px] rounded border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        />
                        <button
                          type="submit"
                          className="px-2 py-1 text-[11px] rounded text-white cursor-pointer"
                          style={{ background: 'var(--accent)' }}
                        >
                          OK
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
            };

            const rootSpaces = sortSpacesList(state.spaces.filter((s) => !s.parentSpaceId));
            const visibleRootSpaces = rootSpaces.filter(
              (s) => sidebarPrefs.showHiddenSpaces || !isSpaceHidden(s)
            );
            const hiddenSpaces = sortSpacesList(state.spaces.filter((s) => isSpaceHidden(s)));

            return (
              <>
                {/* Collapsible Favorites Section above Spaces */}
                {showFavBlock && (
                  <div className="mb-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => setFavoritesOpen((v) => !v)}
                      className="w-full flex items-center justify-between px-1.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Star size={11.5} className="text-amber-500 fill-amber-500" />
                        <span>Favoritos ({visibleFavorites.length})</span>
                      </span>
                      {favoritesOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                    {favoritesOpen && (
                      <div className="mt-0.5 space-y-0.5">
                        {visibleFavorites.map((fav) => {
                          if (fav.kind === 'space') {
                            const sp = state.spaces.find((s) => s.id === fav.id);
                            if (!sp) return null;
                            return (
                              <button
                                key={`fav-sp-${sp.id}`}
                                onClick={() => {
                                  setRoute({ page: 'space', id: sp.id, parentDocId: null });
                                  onNavigateMobile?.();
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <span className="text-[13px] shrink-0">{sp.icon}</span>
                                <span className="truncate">{sp.name}</span>
                              </button>
                            );
                          }
                          if (fav.kind === 'document') {
                            const doc = state.documents.find((d) => d.id === fav.id && !d.deletedAt);
                            if (!doc) return null;
                            return (
                              <button
                                key={`fav-doc-${doc.id}`}
                                onClick={() => {
                                  setRoute({ page: 'document', id: doc.id });
                                  onNavigateMobile?.();
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <span className="text-[13px] shrink-0">{doc.icon || '📄'}</span>
                                <span className="truncate">{doc.title || 'Sem título'}</span>
                              </button>
                            );
                          }
                          if (fav.kind === 'database') {
                            const db = state.databases.find((d) => d.id === fav.id);
                            if (!db) return null;
                            return (
                              <button
                                key={`fav-db-${db.id}`}
                                onClick={() => {
                                  setRoute({ page: 'database', id: db.id, tab: 'fields' });
                                  onNavigateMobile?.();
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <DbIcon size={13} style={{ color: db.color }} className="shrink-0" />
                                <span className="truncate">{db.name}</span>
                              </button>
                            );
                          }
                          if (fav.kind === 'view') {
                            const v = state.views.find((vw) => vw.id === fav.id);
                            if (!v) return null;
                            return (
                              <button
                                key={`fav-v-${v.id}`}
                                onClick={() => {
                                  setRoute({ page: 'view', id: v.id });
                                  onNavigateMobile?.();
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                {viewIcon(v.type)}
                                <span className="truncate">{v.name}</span>
                              </button>
                            );
                          }
                          if (fav.kind === 'whiteboard') {
                            const wb = state.whiteboards.find((w) => w.id === fav.id);
                            if (!wb) return null;
                            return (
                              <button
                                key={`fav-wb-${wb.id}`}
                                onClick={() => {
                                  setRoute({ page: 'whiteboard', id: wb.id });
                                  onNavigateMobile?.();
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <Palette size={13} className="text-amber-500 shrink-0" />
                                <span className="truncate">{wb.name}</span>
                              </button>
                            );
                          }
                          if (fav.kind === 'entity') {
                            const ent = state.entities.find((e) => e.id === fav.id && !e.deletedAt);
                            if (!ent) return null;
                            return (
                              <button
                                key={`fav-ent-${ent.id}`}
                                onClick={() => {
                                  setRoute({ page: 'entity', id: ent.id });
                                  onNavigateMobile?.();
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <FileText size={13} className="shrink-0" />
                                <span className="truncate">{ent.name}</span>
                              </button>
                            );
                          }
                          return null;
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  {visibleRootSpaces.map((space, idx) => (
                    <div
                      key={`root-wrap-${space.id}`}
                      className={idx > 0 ? 'pt-1.5 border-t' : ''}
                      style={
                        idx > 0
                          ? {
                              borderColor:
                                'color-mix(in srgb, var(--border-subtle) 65%, transparent)',
                            }
                          : undefined
                      }
                    >
                      {renderSpaceNode(space, 0, isSpaceHidden(space))}
                    </div>
                  ))}
                </div>

                {/* Collapsible Hidden Spaces Drawer */}
                {hiddenSpaces.length > 0 && !sidebarPrefs.showHiddenSpaces && (
                  <div className="pt-2 mt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => setHiddenDrawerOpen((v) => !v)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <EyeOff size={12.5} />
                        <span>Espaços ocultos ({hiddenSpaces.length})</span>
                      </span>
                      {hiddenDrawerOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                    {hiddenDrawerOpen && (
                      <div className="mt-1 space-y-0.5 pl-1">
                        {hiddenSpaces.map((sp) => (
                          <div
                            key={`hidden-${sp.id}`}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-md opacity-70 hover:opacity-100 hover:bg-[var(--bg-hover)] transition-all"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setRoute({ page: 'space', id: sp.id, parentDocId: null });
                                onNavigateMobile?.();
                              }}
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-left text-[12.5px] text-[var(--text-secondary)] cursor-pointer"
                            >
                              <span className="text-[13px] shrink-0">{sp.icon}</span>
                              <span className="truncate">{sp.name}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleHideSpace(sp.id)}
                              title="Reexibir espaço na lista principal"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium hover:bg-[var(--bg-elevated)] cursor-pointer shrink-0"
                              style={{ color: 'var(--accent)' }}
                            >
                              <Eye size={11.5} />
                              Mostrar
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            );
          })()
        ) : (
          /* Personal Tab */
          <div className="space-y-4 pt-1">
            <div>
              <div className="flex items-center gap-1.5 px-2 py-1 text-[12px] font-medium text-[var(--text-secondary)]">
                <Star size={13} className="text-amber-500 fill-amber-500" />
                <span>{t('favorites')}</span>
              </div>
              {state.favorites.length === 0 ? (
                <p className="px-3 py-1 text-[11.5px] text-[var(--text-muted)]">
                  {t('favoritesEmpty')}
                </p>
              ) : (
                <div className="space-y-0.5 pl-2 mt-0.5">
                  {state.favorites.map((fav) => {
                    if (fav.kind === 'document') {
                      const doc = state.documents.find((d) => d.id === fav.id && !d.deletedAt);
                      if (!doc) return null;
                      return (
                        <button
                          key={`doc-${doc.id}`}
                          onClick={() => setRoute({ page: 'document', id: doc.id })}
                          className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <span>{doc.icon || '📄'}</span>
                          <span className="truncate">{doc.title}</span>
                        </button>
                      );
                    }
                    if (fav.kind === 'view') {
                      const view = state.views.find((v) => v.id === fav.id);
                      if (!view) return null;
                      return (
                        <button
                          key={`view-${view.id}`}
                          onClick={() => setRoute({ page: 'view', id: view.id })}
                          className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          {viewIcon(view.type)}
                          <span className="truncate">{view.name}</span>
                        </button>
                      );
                    }
                    if (fav.kind === 'whiteboard') {
                      const wb = state.whiteboards.find((w) => w.id === fav.id);
                      if (!wb) return null;
                      return (
                        <button
                          key={`wb-${wb.id}`}
                          onClick={() => setRoute({ page: 'whiteboard', id: wb.id })}
                          className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <Palette size={13} className="text-amber-500" />
                          <span className="truncate">{wb.name}</span>
                        </button>
                      );
                    }
                    if (fav.kind === 'entity') {
                      const ent = state.entities.find((e) => e.id === fav.id && !e.deletedAt);
                      if (!ent) return null;
                      return (
                        <button
                          key={`ent-${ent.id}`}
                          onClick={() => setRoute({ page: 'entity', id: ent.id })}
                          className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <FileText size={13} />
                          <span className="truncate">{ent.name}</span>
                        </button>
                      );
                    }
                    return null;
                  })}
                </div>
              )}
            </div>

            <div
              onDragOver={(e) => {
                if (dragPayload?.kind === 'document') {
                  e.preventDefault();
                  setDropTarget('private');
                }
              }}
              onDragLeave={() => {
                if (dropTarget === 'private') setDropTarget(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDropTarget(null);
                if (dragPayload?.kind === 'document') {
                  moveDocument(dragPayload.id, null, null);
                }
                setDragPayload(null);
              }}
              className={`rounded-lg transition-colors ${
                dropTarget === 'private' ? 'ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]/50' : ''
              }`}
            >
              <div className="flex items-center gap-1.5 px-2 py-1 text-[12px] font-medium text-[var(--text-secondary)]">
                <Lock size={13} />
                <span>{t('privateNotes')}</span>
              </div>
              <div className="space-y-0.5 pl-1 mt-0.5">
                {renderDocTree(
                  state.documents.filter(
                    (d) =>
                      !d.deletedAt &&
                      d.isPrivate &&
                      (!query || d.title.toLowerCase().includes(query))
                  ),
                  null,
                  0
                )}
                <button
                  onClick={() => createDocument(null, 'New document')}
                  className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Plus size={12} />
                  <span>New item</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Cloud Sync & Account Menu (Deslogar / Trocar de Conta / Sincronizar) */}
      <div className="px-2.5 pt-2 pb-1 border-t relative" style={{ borderColor: 'var(--border-subtle)' }}>
        {user ? (
          <>
            {accountMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onMouseDown={() => setAccountMenuOpen(false)}
                />
                <div
                  data-zurea-popover="open"
                  className="zurea-popover-enter absolute left-2.5 right-2.5 bottom-12 z-50 rounded-2xl border p-1.5 space-y-0.5 text-[12.5px]"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <div
                    className="px-2.5 py-2 border-b mb-1"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="font-semibold text-[13px] text-[var(--text-primary)] truncate flex items-center gap-1.5">
                      <span className="truncate">{user.name}</span>
                      {isServerAdmin && (
                        <span
                          className="shrink-0 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wide"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          Master
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {user.email}
                    </div>
                  </div>

                  {isLocalMode ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openAuthModal('login', 'auth');
                          onNavigateMobile?.();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                      >
                        <Cloud size={13.5} style={{ color: 'var(--accent)' }} />
                        <span>Ativar Zurea Sync (Entrar)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openConnectionModal('server');
                          onNavigateMobile?.();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                      >
                        <Globe size={13.5} className="text-[var(--text-secondary)]" />
                        <span>Conectar servidor próprio</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {isServerAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setRoute({ page: 'settings', tab: 'admin' });
                            onNavigateMobile?.();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                        >
                          <Shield size={13.5} style={{ color: 'var(--accent)' }} />
                          <span>Painel Admin</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          void syncNow();
                          showToast('Sincronizando...');
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                      >
                        <RefreshCw size={13.5} style={{ color: 'var(--accent)' }} />
                        <span>Sincronizar agora</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openConnectionModal('server');
                          onNavigateMobile?.();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                      >
                        <Globe size={13.5} className="text-[var(--text-secondary)]" />
                        <span>Trocar servidor</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openAuthModal('change-password');
                          onNavigateMobile?.();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                      >
                        <KeyRound size={13.5} className="text-[var(--text-secondary)]" />
                        <span>Alterar senha</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          setAccountMenuOpen(false);
                          const ok = await showConfirm({
                            title: 'Trocar de conta',
                            message:
                              'Suas alterações sincronizadas estão salvas no servidor. Ao trocar de conta, o cache local deste dispositivo será limpo e você entrará com outro e-mail e senha.',
                            confirmLabel: 'Trocar de conta',
                          });
                          if (ok) {
                            onNavigateMobile?.();
                            await switchAccount();
                          }
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                      >
                        <ArrowLeftRight size={13.5} className="text-[var(--text-secondary)]" />
                        <span>Trocar de conta</span>
                      </button>

                      <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                      <button
                        type="button"
                        onClick={async () => {
                          setAccountMenuOpen(false);
                          const ok = await showConfirm({
                            title: 'Sair da conta',
                            message:
                              'Sua sessão será encerrada, o cofre será trancado e os dados locais serão limpos para sua privacidade. Continuar?',
                            confirmLabel: 'Deslogar',
                            danger: true,
                          });
                          if (ok) {
                            onNavigateMobile?.();
                            await logout();
                          }
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
                      >
                        <LogOut size={13.5} />
                        <span>Deslogar (Sair)</span>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setAccountMenuOpen((o) => !o)}
              title="Opções da conta (Sincronizar, Trocar de conta, Deslogar)"
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11.5px] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              style={{ background: 'var(--bg-subtle)' }}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {syncStatus === 'syncing' ? (
                  <Loader2 size={13} className="animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
                ) : syncStatus === 'synced' ? (
                  <Cloud size={13} className="text-emerald-500 shrink-0" />
                ) : (
                  <CloudOff size={13} className="text-amber-500 shrink-0" />
                )}
                <span className="truncate font-medium text-[var(--text-primary)]">{user.name}</span>
              </span>
              <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                {isLocalMode
                  ? 'Local'
                  : syncStatus === 'syncing'
                    ? 'Sync...'
                    : syncStatus === 'synced'
                      ? 'Online'
                      : 'Offline'}
              </span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-white cursor-pointer transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            <LogIn size={13} />
            <span>Entrar</span>
          </button>
        )}
      </div>

      {/* Ultra-Clean Fibery-Style Footer (Import/Export/Reset moved to Configurações!) */}
      <div
        className="px-2.5 py-2 border-t flex items-center justify-between gap-1"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          onClick={() => {
            setRoute({ page: 'settings' });
            onNavigateMobile?.();
          }}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[12px] cursor-pointer transition-colors ${
            route.page === 'settings'
              ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
          title="Configurações, Backup e Vault Obsidian"
        >
          <Settings size={14} />
          <span>{t('settings')}</span>
        </button>

        <div className="flex items-center gap-0.5">
          {vaultEnabled && (
            <button
              type="button"
              onClick={() => {
                if (isVaultUnlocked) {
                  void lockVault();
                  showToast('Cofre trancado 🔒');
                } else {
                  openUnlockModal('Desbloqueie o cofre para acessar seus espaços e notas protegidas.');
                }
              }}
              title={isVaultUnlocked ? 'Trancar Cofre agora' : 'Desbloquear Cofre'}
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              style={{ color: isVaultUnlocked ? '#10b981' : 'var(--accent)' }}
            >
              {isVaultUnlocked ? <Unlock size={14} /> : <Lock size={14} />}
            </button>
          )}
          <button
            onClick={toggleTheme}
            title={state.theme === 'dark' ? 'Mudar para Claro' : 'Mudar para Escuro'}
            className="p-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {state.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          <button
            onClick={() => setRoute({ page: 'trash' })}
            title="Lixeira (Trash)"
            className={`relative p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
              route.page === 'trash' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Trash2 size={14} />
            {trashCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full text-[9px] flex items-center justify-center text-white bg-[var(--accent)]">
                {trashCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Fibery Fixed-Position "+" Add Popover with View Submenu (Screenshot 1) */}
      {addMenu && (
        <div
          ref={addMenuRef}
          onClick={(e) => e.stopPropagation()}
          style={{
            top: addMenu.top,
            left: addMenu.left,
            background: 'var(--toolbar-bg)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }}
          className="fixed z-50 w-48 max-h-[calc(100dvh-16px)] overflow-y-auto p-1.5 rounded-xl border text-[13px] space-y-0.5"
        >
          {addMenu.spaceId && !addMenu.parentDocId && (
            <button
              onClick={async () => {
                const parentId = addMenu.spaceId!;
                const parentSp = state.spaces.find((s) => s.id === parentId);
                setAddMenu(null);
                const name = await showPrompt({
                  title: 'Novo Sub-espaço',
                  message: parentSp ? `Será criado dentro de "${parentSp.name}".` : undefined,
                  placeholder: 'Ex: PRF, PF, Matérias, Edital...',
                  confirmLabel: 'Criar',
                });
                if (name?.trim()) {
                  const sp = createSpace(name.trim(), '📁', parentSp?.color ?? '#C86D20', parentId);
                  setExpandedSpaces((prev) => ({ ...prev, [parentId]: true, [sp.id]: true }));
                  setRoute({ page: 'space', id: sp.id, parentDocId: null });
                }
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer font-medium"
            >
              <FolderPlus size={14} style={{ color: 'var(--accent)' }} />
              <span>Novo Sub-espaço</span>
            </button>
          )}

          {addMenu.spaceId && (
            <div
              className="relative"
              onMouseEnter={() => setViewSubmenuOpen(true)}
              onMouseLeave={() => setViewSubmenuOpen(false)}
            >
              <button
                onClick={() => setViewSubmenuOpen((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <LayoutGrid size={14} className="text-[var(--text-secondary)]" />
                  <span>{t('menuView')}</span>
                </span>
                <ChevronRight size={13} className="text-[var(--text-muted)]" />
              </button>

              {viewSubmenuOpen && (
                <div
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                  className="absolute left-full top-0 ml-1 w-44 p-1.5 rounded-xl border space-y-0.5"
                >
                  {(
                    [
                      ['table', t('viewTable')],
                      ['board', t('viewBoard')],
                      ['gallery', t('viewGallery')],
                      ['list', t('viewList')],
                      ['timeline', t('viewTimeline')],
                      ['calendar', t('viewCalendar')],
                      ['feed', t('viewFeed')],
                      ['form', t('viewForm')],
                    ] as const
                  ).map(([typeKey, label]) => (
                    <button
                      key={typeKey}
                      onClick={() => handleCreateView(addMenu.spaceId!, typeKey)}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      {viewIcon(typeKey)}
                      <span>{label}</span>
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setRoute({ page: 'reports' });
                      setAddMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <BarChart3 size={13} />
                    <span>{t('viewReport')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            onClick={() => {
              createDocument(addMenu.spaceId, t('newDocument'), '📄', addMenu.parentDocId);
              if (addMenu.parentDocId) {
                setExpandedDocs((p) => ({ ...p, [addMenu.parentDocId!]: true }));
              }
              setAddMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <FileText size={14} className="text-[var(--text-secondary)]" />
            <span>{t('menuDocument')}</span>
          </button>

          {addMenu.spaceId && (
            <button
              onClick={async () => {
                const spaceId = addMenu.spaceId!;
                setAddMenu(null);
                const name = await showPrompt({
                  title: t('newDatabase'),
                  message: 'Crie um banco de dados estruturado neste Space.',
                  placeholder: 'Ex: Notas, Tarefas, Projetos...',
                  defaultValue: 'Itens',
                  confirmLabel: t('create'),
                });
                if (name?.trim()) {
                  const db = createDatabase(spaceId, name.trim());
                  setExpandedDbs((p) => ({ ...p, [db.id]: true }));
                }
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <DbIcon size={14} className="text-indigo-500" />
              <span>{t('menuDatabase')}</span>
            </button>
          )}

          {addMenu.spaceId && (
            <button
              onClick={() => {
                createWhiteboard(addMenu.spaceId!, t('newWhiteboard'));
                setAddMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Palette size={14} className="text-[var(--text-secondary)]" />
              <span>{t('menuWhiteboard')}</span>
            </button>
          )}

          <button
            onClick={async () => {
              const spId = addMenu.spaceId;
              const parentId = addMenu.parentDocId;
              setAddMenu(null);
              const url = await showPrompt({
                title: t('menuEmbed'),
                message: 'Cole a URL do site ou ferramenta que deseja embutir:',
                placeholder: 'https://...',
                defaultValue: 'https://',
                confirmLabel: 'Incorporar',
              });
              if (url && url !== 'https://') {
                const doc = createDocument(spId, 'Embed', '🌐', parentId);
                updateDocument(doc.id, {
                  content: `<div data-embed="true" data-src="${url}" data-provider="Embed" data-height="420" class="zurea-embed"><div class="zurea-embed-header">Embed — ${url}</div><iframe src="${url}" style="width:100%;height:420px;border:0;border-radius:0 0 10px 10px;" allowfullscreen="true" loading="lazy"></iframe></div>`,
                });
              }
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Globe size={14} className="text-[var(--text-secondary)]" />
            <span>{t('menuEmbed')}</span>
          </button>
        </div>
      )}

      {/* Fibery Fixed-Position "..." & Right-Click Context Menu (Desktop popover) */}
      {contextMenu && !isMobile && (() => {
        if (contextMenu.kind === 'space') {
          const sp = state.spaces.find((s) => s.id === contextMenu.id);
          if (!sp) return null;
          return (
            <div
              ref={contextMenuRef}
              onClick={(e) => e.stopPropagation()}
              style={{
                top: contextMenu.top,
                left: contextMenu.left,
                background: 'var(--toolbar-bg)',
                borderColor: 'var(--toolbar-border)',
                boxShadow: 'var(--shadow-float)',
              }}
              className="fixed z-50 w-52 max-h-[calc(100dvh-16px)] overflow-y-auto p-1.5 rounded-xl border text-[13px] space-y-0.5"
            >
              <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Space: {sp.name}
              </div>
              <button
                onClick={() => {
                  createDocument(sp.id, 'New document');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileText size={14} /> <span>Novo Documento</span>
              </button>
              <button
                onClick={async () => {
                  const spId = sp.id;
                  setContextMenu(null);
                  const name = await showPrompt({
                    title: 'Novo Database',
                    placeholder: 'Ex: Tarefas, Projetos, Clientes...',
                    defaultValue: 'Items',
                    confirmLabel: 'Criar',
                  });
                  if (name?.trim()) createDatabase(spId, name.trim());
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <DbIcon size={14} className="text-indigo-500" /> <span>Novo Database</span>
              </button>
              <button
                onClick={() => {
                  handleCreateView(sp.id, 'board');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Kanban size={14} /> <span>Novo Kanban Board</span>
              </button>
              <button
                onClick={() => {
                  createWhiteboard(sp.id, 'New Whiteboard');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Palette size={14} className="text-amber-500" /> <span>Novo Whiteboard</span>
              </button>
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              {(() => {
                const spFav = isFavorite({ kind: 'space', id: sp.id });
                const spExpanded = !!expandedSpaces[sp.id];
                const spHidden = isSpaceHidden(sp);
                return (
                  <>
                    <button
                      onClick={() => {
                        toggleFavorite({ kind: 'space', id: sp.id });
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Star
                        size={14}
                        className={spFav ? 'text-amber-500 fill-amber-500' : 'text-[var(--text-secondary)]'}
                      />
                      <span>{spFav ? 'Remover dos favoritos' : 'Favoritar espaço'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setExpandedSpaces((prev) => ({ ...prev, [sp.id]: !spExpanded }));
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      {spExpanded ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
                      <span>{spExpanded ? 'Retrair filhos' : 'Expandir filhos'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setRenaming({ kind: 'space', id: sp.id, value: sp.name });
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Pencil size={14} /> <span>Renomear Space</span>
                    </button>
                    <button
                      onClick={() => {
                        setIconPickerTarget({
                          kind: 'space',
                          id: sp.id,
                          currentIcon: sp.icon,
                        });
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Palette size={14} /> <span>Alterar ícone</span>
                    </button>
                    <div className="grid grid-cols-2 gap-1 px-1 py-0.5">
                      <button
                        onClick={() => {
                          moveSpaceUpDown(sp.id, 'up');
                          setContextMenu(null);
                        }}
                        className="flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <ArrowUp size={12} /> Subir
                      </button>
                      <button
                        onClick={() => {
                          moveSpaceUpDown(sp.id, 'down');
                          setContextMenu(null);
                        }}
                        className="flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <ArrowDown size={12} /> Descer
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        toggleHideSpace(sp.id);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      {spHidden ? <Eye size={14} /> : <EyeOff size={14} />}
                      <span>{spHidden ? 'Mostrar espaço' : 'Ocultar espaço'}</span>
                    </button>
                    {!sp.isTutorial && (
                      <button
                        onClick={async () => {
                          setContextMenu(null);
                          try {
                            const nextLocked = !sp.isLocked;
                            const done = await toggleSpaceLocked(sp.id, nextLocked);
                            if (done) {
                              if (nextLocked) {
                                setExpandedSpaces((prev) => ({ ...prev, [sp.id]: false }));
                              }
                              showToast(
                                nextLocked
                                  ? 'Espaço protegido e trancado no Cofre 🔒'
                                  : 'Espaço removido do Cofre'
                              );
                            }
                          } catch (err) {
                            showToast((err as Error).message || 'Ative o Cofre nas Configurações primeiro.');
                          }
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        {sp.isLocked ? (
                          <Unlock size={14} className="text-emerald-500" />
                        ) : (
                          <Lock size={14} style={{ color: 'var(--accent)' }} />
                        )}
                        <span>{sp.isLocked ? 'Remover do Cofre' : 'Proteger no Cofre'}</span>
                      </button>
                    )}
                  </>
                );
              })()}
              <button
                onClick={() => {
                  duplicateSpace(sp.id);
                  showToast('Space duplicado!');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Copy size={14} /> <span>Duplicar Space</span>
              </button>
              <button
                onClick={async () => {
                  const spId = sp.id;
                  const spName = sp.name;
                  setContextMenu(null);
                  const ok = await showConfirm({
                    title: 'Excluir Space',
                    message: `Excluir o Space "${spName}" e todo o seu conteúdo?`,
                    confirmLabel: 'Excluir',
                    danger: true,
                  });
                  if (ok) deleteSpace(spId);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 size={14} /> <span>Excluir Space</span>
              </button>
            </div>
          );
        }

        if (contextMenu.kind === 'database') {
          const db = state.databases.find((d) => d.id === contextMenu.id);
          if (!db) return null;
          return (
            <div
              ref={contextMenuRef}
              onClick={(e) => e.stopPropagation()}
              style={{
                top: contextMenu.top,
                left: contextMenu.left,
                background: 'var(--toolbar-bg)',
                borderColor: 'var(--toolbar-border)',
                boxShadow: 'var(--shadow-float)',
              }}
              className="fixed z-50 w-52 max-h-[calc(100dvh-16px)] overflow-y-auto p-1.5 rounded-xl border text-[13px] space-y-0.5"
            >
              <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Database: {db.name}
              </div>
              <button
                onClick={() => {
                  navigateTo({ page: 'database', id: db.id, tab: 'fields' }, { openInNewTab: true });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ExternalLink size={14} /> <span>Abrir em nova aba</span>
              </button>
              <button
                onClick={() => {
                  toggleFavorite({ kind: 'database', id: db.id });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Star
                  size={14}
                  className={
                    isFavorite({ kind: 'database', id: db.id })
                      ? 'text-amber-500 fill-amber-500'
                      : 'text-[var(--text-secondary)]'
                  }
                />
                <span>
                  {isFavorite({ kind: 'database', id: db.id })
                    ? t('removeFromFavorites')
                    : t('addToFavorites')}
                </span>
              </button>
              <button
                onClick={() => {
                  setRoute({ page: 'database', id: db.id, tab: 'fields' });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <SlidersHorizontal size={14} /> <span>Fields & Fórmulas</span>
              </button>
              <button
                onClick={() => {
                  setRoute({ page: 'database', id: db.id, tab: 'relations' });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <GitBranch size={14} /> <span>Relations</span>
              </button>
              <button
                onClick={() => {
                  setRoute({ page: 'database', id: db.id, tab: 'automations' });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Zap size={14} /> <span>Automations</span>
              </button>
              <button
                onClick={() => {
                  setRoute({ page: 'database', id: db.id, tab: 'buttons' });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <MousePointerClick size={14} /> <span>Action Buttons</span>
              </button>
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                onClick={() => {
                  createView(db.spaceId, db.id, `${db.name} Table`, 'table');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Table2 size={14} /> <span>Criar Table View</span>
              </button>
              <button
                onClick={() => {
                  const sf = db.fields.find((f) => f.type === 'select');
                  createView(db.spaceId, db.id, `${db.name} Board`, 'board', sf?.id);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Kanban size={14} /> <span>Criar Kanban Board</span>
              </button>
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                onClick={() => {
                  setRenaming({ kind: 'database', id: db.id, value: db.name });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Pencil size={14} /> <span>Renomear Database</span>
              </button>
              <button
                onClick={() => {
                  duplicateDatabase(db.id);
                  showToast('Database duplicado!');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Copy size={14} /> <span>Duplicar Database</span>
              </button>
              <button
                onClick={async () => {
                  const dbId = db.id;
                  const dbName = db.name;
                  setContextMenu(null);
                  const ok = await showConfirm({
                    title: 'Excluir Database',
                    message: `Excluir o database "${dbName}" e todos os seus registros?`,
                    confirmLabel: 'Excluir',
                    danger: true,
                  });
                  if (ok) deleteDatabase(dbId);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 size={14} /> <span>Excluir Database</span>
              </button>
            </div>
          );
        }

        const itemKind = contextMenu.kind;
        const isFav = isFavorite({ kind: itemKind, id: contextMenu.id });
        const doc =
          contextMenu.kind === 'document'
            ? state.documents.find((d) => d.id === contextMenu.id)
            : null;
        const view =
          contextMenu.kind === 'view' ? state.views.find((v) => v.id === contextMenu.id) : null;
        const wb =
          contextMenu.kind === 'whiteboard'
            ? state.whiteboards.find((w) => w.id === contextMenu.id)
            : null;
        const title = doc?.title || view?.name || wb?.name || 'Item';

        return (
          <div
            ref={contextMenuRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              top: contextMenu.top,
              left: contextMenu.left,
              background: 'var(--toolbar-bg)',
              borderColor: 'var(--toolbar-border)',
              boxShadow: 'var(--shadow-float)',
            }}
            className="fixed z-50 w-52 max-h-[calc(100dvh-16px)] overflow-y-auto p-1.5 rounded-xl border text-[13px] space-y-0.5"
          >
            <button
              onClick={() => {
                if (contextMenu.kind === 'document') {
                  navigateTo({ page: 'document', id: contextMenu.id }, { openInNewTab: true });
                } else if (contextMenu.kind === 'view') {
                  navigateTo({ page: 'view', id: contextMenu.id }, { openInNewTab: true });
                } else {
                  navigateTo({ page: 'whiteboard', id: contextMenu.id }, { openInNewTab: true });
                }
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <ExternalLink size={14} className="text-[var(--text-secondary)]" />
              <span>Abrir em nova aba</span>
            </button>

            <button
              onClick={() => {
                toggleFavorite({ kind: itemKind, id: contextMenu.id });
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Star size={14} className={isFav ? 'text-amber-500 fill-amber-500' : 'text-[var(--text-secondary)]'} />
              <span>{isFav ? t('removeFromFavorites') : t('addToFavorites')}</span>
            </button>

            {/* Move to another Space submenu */}
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setMoveSubmenuOpen((v) => !v);
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FolderInput size={14} className="text-[var(--text-secondary)]" />
                  <span>Mover para espaço...</span>
                </span>
                <ChevronRight size={13} className="text-[var(--text-muted)]" />
              </button>
              {moveSubmenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 max-h-40 overflow-y-auto p-1 rounded-lg border space-y-0.5"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {state.spaces.map((sp) => (
                    <button
                      key={`mv-${sp.id}`}
                      onClick={() => {
                        if (contextMenu.kind === 'document') moveDocument(contextMenu.id, sp.id, null);
                        else if (contextMenu.kind === 'view') moveViewToSpace(contextMenu.id, sp.id);
                        else moveWhiteboardToSpace(contextMenu.id, sp.id);
                        setMoveSubmenuOpen(false);
                        setContextMenu(null);
                        showToast(`Movido para "${sp.name}"`);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-[12px] text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <span>{sp.icon}</span>
                      <span className="truncate">{sp.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => {
                navigator.clipboard?.writeText(`[[${title}]]`);
                showToast(`Link [[${title}]] copiado!`);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Link2 size={14} className="text-[var(--text-secondary)]" />
              <span>{t('copyLink')}</span>
            </button>

            {doc && !doc.isPrivate && (
              <button
                onClick={() => {
                  copyDocumentToPrivate(doc.id);
                  showToast('Copiado para Privado!');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <UserPlus size={14} className="text-[var(--text-secondary)]" />
                <span>{t('copyToPrivate')}</span>
              </button>
            )}

            <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

            <button
              onClick={() => {
                if (contextMenu.kind === 'document') openInSplit({ page: 'document', id: contextMenu.id });
                else if (contextMenu.kind === 'view') openInSplit({ page: 'view', id: contextMenu.id });
                else openInSplit({ page: 'whiteboard', id: contextMenu.id });
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Columns2 size={14} className="text-[var(--text-secondary)]" />
              <span>{t('openInNewPanel')}</span>
            </button>

            <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

            <button
              onClick={() => {
                setRenaming({ kind: contextMenu.kind, id: contextMenu.id, value: title });
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Pencil size={14} className="text-[var(--text-secondary)]" />
              <span>{t('rename')}</span>
            </button>

            <button
              onClick={() => {
                if (contextMenu.kind === 'document') duplicateDocument(contextMenu.id);
                else if (contextMenu.kind === 'view') duplicateView(contextMenu.id);
                else duplicateWhiteboard(contextMenu.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Copy size={14} className="text-[var(--text-secondary)]" />
              <span>{t('duplicate')}</span>
            </button>

            {doc && !doc.isTutorial && (
              <button
                onClick={async () => {
                  setContextMenu(null);
                  try {
                    const nextLocked = !doc.isLocked;
                    const done = await toggleDocumentLocked(doc.id, nextLocked);
                    if (done) {
                      showToast(
                        nextLocked
                          ? 'Nota protegida e trancada no Cofre 🔒'
                          : 'Nota removida do Cofre'
                      );
                    }
                  } catch (err) {
                    showToast((err as Error).message || 'Ative o Cofre nas Configurações primeiro.');
                  }
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {doc.isLocked ? (
                  <Unlock size={14} className="text-emerald-500" />
                ) : (
                  <Lock size={14} style={{ color: 'var(--accent)' }} />
                )}
                <span>{doc.isLocked ? 'Remover do Cofre' : 'Proteger no Cofre'}</span>
              </button>
            )}

            {doc && (
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(htmlToMarkdown(doc.title || 'Untitled', doc.content));
                  showToast('Markdown copiado!');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileCode2 size={14} className="text-[var(--text-secondary)]" />
                <span>{t('copyAsMarkdown')}</span>
              </button>
            )}

            <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

            <button
              onClick={() => {
                if (contextMenu.kind === 'document') deleteDocument(contextMenu.id);
                else if (contextMenu.kind === 'view') deleteView(contextMenu.id);
                else deleteWhiteboard(contextMenu.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 size={14} />
              <span>
                {contextMenu.kind === 'document'
                  ? t('deleteDocument')
                  : contextMenu.kind === 'view'
                    ? t('deleteView')
                    : t('deleteWhiteboard')}
              </span>
            </button>
          </div>
        );
      })()}

      {/* Mobile Sidebar Context Menu Bottom Sheet (Renomear, Mover, Proteger no Cofre, Duplicar, Excluir) */}
      <MobileBottomSheet
        open={Boolean(contextMenu && isMobile)}
        onClose={() => setContextMenu(null)}
        title={(() => {
          if (!contextMenu) return '';
          if (contextMenu.kind === 'space') {
            return state.spaces.find((s) => s.id === contextMenu.id)?.name ?? 'Espaço';
          }
          if (contextMenu.kind === 'document') {
            const d = state.documents.find((x) => x.id === contextMenu.id);
            return d && !isItemLockedAndSealed(d, state.spaces, isVaultUnlocked)
              ? d.title || 'Sem título'
              : 'Nota protegida';
          }
          if (contextMenu.kind === 'database') {
            return state.databases.find((x) => x.id === contextMenu.id)?.name ?? 'Base';
          }
          if (contextMenu.kind === 'view') {
            return state.views.find((x) => x.id === contextMenu.id)?.name ?? 'Visualização';
          }
          return state.whiteboards.find((x) => x.id === contextMenu.id)?.name ?? 'Whiteboard';
        })()}
      >
        {contextMenu && (() => {
          const sp = contextMenu.kind === 'space' ? state.spaces.find((s) => s.id === contextMenu.id) : null;
          const doc = contextMenu.kind === 'document' ? state.documents.find((d) => d.id === contextMenu.id) : null;
          const db = contextMenu.kind === 'database' ? state.databases.find((d) => d.id === contextMenu.id) : null;
          const v = contextMenu.kind === 'view' ? state.views.find((x) => x.id === contextMenu.id) : null;
          const wb = contextMenu.kind === 'whiteboard' ? state.whiteboards.find((x) => x.id === contextMenu.id) : null;
          const docSealed = Boolean(doc && isItemLockedAndSealed(doc, state.spaces, isVaultUnlocked));
          const vaultEnabled = Boolean(settings?.vaultConfig?.enabled);

          return (
            <div className="space-y-2 text-[14px]">
              {sp && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      createDocument(sp.id, 'Sem título');
                      setContextMenu(null);
                      onNavigateMobile?.();
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <FileText size={17} className="text-[var(--accent)]" />
                    <span>Nova Nota neste espaço</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenaming({ kind: 'space', id: sp.id, value: sp.name });
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Pencil size={17} className="text-[var(--text-secondary)]" />
                    <span>Renomear espaço</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setContextMenu(null);
                      if (!vaultEnabled) {
                        setRoute({ page: 'settings', tab: 'security' });
                        onNavigateMobile?.();
                        return;
                      }
                      void useVaultStore.getState().toggleSpaceLocked(sp.id, !sp.isLocked);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    {sp.isLocked ? <Unlock size={17} className="text-emerald-500" /> : <Lock size={17} style={{ color: 'var(--accent)' }} />}
                    <span>{sp.isLocked ? 'Remover do Cofre' : 'Proteger no Cofre'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const spId = sp.id;
                      const spName = sp.name;
                      setContextMenu(null);
                      const ok = await showConfirm({
                        title: `Excluir espaço "${spName}"?`,
                        message: 'Todos os documentos, bases e visualizações dentro deste espaço serão removidos.',
                        confirmLabel: 'Excluir',
                        danger: true,
                      });
                      if (ok) deleteSpace(spId);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-red-500 active:bg-red-500/10 cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Trash2 size={17} />
                    <span>Excluir espaço</span>
                  </button>
                </>
              )}

              {doc && !docSealed && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRenaming({ kind: 'document', id: doc.id, value: doc.title });
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Pencil size={17} className="text-[var(--text-secondary)]" />
                    <span>Renomear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      duplicateDocument(doc.id);
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Copy size={17} className="text-[var(--text-secondary)]" />
                    <span>Duplicar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setContextMenu(null);
                      if (!vaultEnabled) {
                        setRoute({ page: 'settings', tab: 'security' });
                        onNavigateMobile?.();
                        return;
                      }
                      void useVaultStore.getState().toggleDocumentLocked(doc.id, !doc.isLocked);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    {doc.isLocked ? <Unlock size={17} className="text-emerald-500" /> : <Lock size={17} style={{ color: 'var(--accent)' }} />}
                    <span>{doc.isLocked ? 'Remover do Cofre' : 'Proteger no Cofre'}</span>
                  </button>
                  <div className="space-y-1 pt-1">
                    <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Mover para espaço
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          moveDocument(doc.id, null, null);
                          setContextMenu(null);
                        }}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl text-left text-[13px] text-[var(--text-secondary)] active:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ background: 'var(--surface-1)' }}
                      >
                        🔒 Privado (Pessoal)
                      </button>
                      {state.spaces
                        .filter((s) => !s.isTutorial && s.id !== doc.spaceId)
                        .map((targetSp) => (
                          <button
                            key={targetSp.id}
                            type="button"
                            onClick={() => {
                              moveDocument(doc.id, targetSp.id, null);
                              setContextMenu(null);
                            }}
                            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl text-left text-[13px] text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                            style={{ background: 'var(--surface-1)' }}
                          >
                            {targetSp.icon || '📁'} {targetSp.name}
                          </button>
                        ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      deleteDocument(doc.id);
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-red-500 active:bg-red-500/10 cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Trash2 size={17} />
                    <span>Mover para Lixeira</span>
                  </button>
                </>
              )}

              {doc && docSealed && (
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    useVaultStore.getState().openUnlockModal('Desbloqueie o cofre para gerenciar esta nota.');
                  }}
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left font-medium cursor-pointer"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Lock size={17} />
                  <span>Desbloquear Cofre para gerenciar</span>
                </button>
              )}

              {(db || v || wb) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (db) setRenaming({ kind: 'database', id: db.id, value: db.name });
                      else if (v) setRenaming({ kind: 'view', id: v.id, value: v.name });
                      else if (wb) setRenaming({ kind: 'whiteboard', id: wb.id, value: wb.name });
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Pencil size={17} className="text-[var(--text-secondary)]" />
                    <span>Renomear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (db) duplicateDatabase(db.id);
                      else if (v) duplicateView(v.id);
                      else if (wb) duplicateWhiteboard(wb.id);
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Copy size={17} className="text-[var(--text-secondary)]" />
                    <span>Duplicar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (db) deleteDatabase(db.id);
                      else if (v) deleteView(v.id);
                      else if (wb) deleteWhiteboard(wb.id);
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-left text-red-500 active:bg-red-500/10 cursor-pointer"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <Trash2 size={17} />
                    <span>Excluir</span>
                  </button>
                </>
              )}
            </div>
          );
        })()}
      </MobileBottomSheet>

      {/* Mini Toast Notification */}
      {toast && (
        <div
          className="fixed bottom-4 left-4 z-50 px-3 py-1.5 rounded-lg text-[12px] font-medium text-white shadow-lg"
          style={{ background: 'var(--accent)' }}
        >
          {toast}
        </div>
      )}

      {iconPickerTarget && (
        <IconPickerPopover
          currentIcon={iconPickerTarget.currentIcon}
          onSelect={(em) => {
            if (!em) return;
            if (iconPickerTarget.kind === 'space') {
              updateSpace(iconPickerTarget.id, { icon: em });
            } else if (iconPickerTarget.kind === 'database') {
              updateDatabase(iconPickerTarget.id, { icon: em });
            } else if (iconPickerTarget.kind === 'document') {
              updateDocument(iconPickerTarget.id, { icon: em });
            } else if (iconPickerTarget.kind === 'whiteboard') {
              updateWhiteboard(iconPickerTarget.id, { icon: em });
            }
          }}
          onClose={() => setIconPickerTarget(null)}
        />
      )}
    </aside>
  );
};
