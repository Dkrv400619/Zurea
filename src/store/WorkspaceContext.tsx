import React, { createContext, useContext, useEffect, useMemo } from 'react';
import {
  ActionButton,
  AppRoute,
  AutomationRule,
  Database,
  DatabaseView,
  DocumentItem,
  Entity,
  EntityTemplate,
  FavoriteRef,
  FieldDefinition,
  FieldValue,
  InlineCommentThread,
  InvestigationCase,
  Space,
  ThemeMode,
  UserTemplate,
  ViewType,
  Whiteboard,
  WorkspaceSettings,
  WorkspaceState,
} from '../types/workspace';
import { useAuth } from './AuthContext';
import { configureAttachmentSyncAuth, flushPendingAttachments } from './attachmentsDb';
import {
  configureHistorySyncAuth,
  flushPendingDailyVersions,
  runHistoryMaintenance,
  startHistoryMidnightWatcher,
} from './historyDb';
import { useNavigationStore } from './stores/useNavigationStore';
import { useKnowledgeStore } from './stores/useKnowledgeStore';
import { useDatabaseStore } from './stores/useDatabaseStore';
import { applyAppearanceToDom, resolveAppearance, resolveEditorSettings } from '../utils/appearance';
import { isRouteValid } from '../utils/navMeta';
import {
  clearWorkspaceSyncTimers,
  ServerBackupItem,
  setSyncAuthContext,
  SyncStatus,
  TemplateId,
  useWorkspaceSyncStore,
} from './stores/useWorkspaceSyncStore';

export type { SyncStatus, ServerBackupItem, TemplateId };

interface WorkspaceContextValue {
  state: WorkspaceState | null;
  loading: boolean;
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  secondaryRoute: AppRoute | null;
  setSecondaryRoute: (route: AppRoute | null) => void;
  openInSplit: (route: AppRoute) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  // Theme & Workspace
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setWorkspaceName: (name: string) => void;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  exportWorkspace: () => void;
  exportFullBackup: () => Promise<{ fileName: string; attachmentsCount: number; sizeBytes: number } | null>;
  importFullBackup: (file: File) => Promise<{ attachmentsRestored: number }>;
  exportObsidianVault: () => Promise<void>;
  importObsidianVault: (
    input: File | FileList
  ) => Promise<{ spaces: number; documents: number; whiteboards: number }>;
  importWorkspace: (jsonText: string) => boolean;
  importCsvIntoDatabase: (databaseId: string, csvText: string) => number;
  resetWorkspace: () => Promise<void>;
  clearWorkspace: () => Promise<void>;

  // Undo / Redo (structural)
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;

  // Spaces & Templates
  createSpace: (name: string, icon?: string, color?: string, parentSpaceId?: string | null) => Space;
  renameSpace: (spaceId: string, name: string) => void;
  updateSpace: (
    spaceId: string,
    patch: Partial<
      Pick<
        Space,
        | 'name'
        | 'icon'
        | 'color'
        | 'parentSpaceId'
        | 'coverUrl'
        | 'defaultProperties'
        | 'defaultViewMode'
        | 'defaultViewId'
        | 'cardPreview'
        | 'cardSize'
        | 'showPageIcon'
        | 'isHidden'
        | 'order'
        | 'isFavorite'
      >
    >
  ) => void;
  reorderSpaces: (sourceSpaceId: string, targetSpaceId: string) => void;
  duplicateSpace: (spaceId: string) => Space | null;
  deleteSpace: (spaceId: string) => void;
  installTemplate: (templateId: TemplateId) => void;
  createUserTemplate: (tpl: Omit<UserTemplate, 'id' | 'createdAt' | 'updatedAt'>) => UserTemplate;
  updateUserTemplate: (id: string, patch: Partial<Omit<UserTemplate, 'id' | 'createdAt'>>) => void;
  deleteUserTemplate: (id: string) => void;
  applyUserTemplate: (templateId: string, spaceId: string | null) => DocumentItem | null;

  // Documents
  createDocument: (
    spaceId: string | null,
    title?: string,
    icon?: string,
    parentId?: string | null
  ) => DocumentItem;
  moveDocument: (docId: string, targetSpaceId: string | null, targetParentId: string | null) => void;
  duplicateDocument: (docId: string) => DocumentItem | null;
  copyDocumentToPrivate: (docId: string) => DocumentItem | null;
  importMarkdownDocument: (spaceId: string | null, filename: string, mdContent: string) => DocumentItem;
  openOrCreateDailyNote: (dateStr?: string) => void;
  updateDocument: (
    id: string,
    patch: Partial<
      Pick<
        DocumentItem,
        | 'title'
        | 'icon'
        | 'coverUrl'
        | 'cover'
        | 'displayPrefs'
        | 'properties'
        | 'childViewMode'
        | 'cardPreview'
        | 'cardSize'
        | 'content'
        | 'summary'
        | 'mermaidCode'
        | 'aiDisabled'
      >
    >
  ) => void;
  deleteDocument: (id: string) => void;
  saveDocumentVersion: (docId: string, label?: string) => void;
  restoreDocumentVersion: (docId: string, versionId: string) => void;
  restoreDocument: (id: string) => void;
  purgeDocument: (id: string) => void;

  // Databases, Schema, Automations & Buttons
  createDatabase: (spaceId: string, name: string, color?: string) => Database;
  updateDatabase: (id: string, patch: Partial<Pick<Database, 'name' | 'color' | 'icon' | 'spaceId'>>) => void;
  duplicateDatabase: (id: string) => Database | null;
  deleteDatabase: (id: string) => void;
  addField: (databaseId: string, field: Omit<FieldDefinition, 'id'>) => FieldDefinition;
  updateField: (databaseId: string, fieldId: string, patch: Partial<FieldDefinition>) => void;
  deleteField: (databaseId: string, fieldId: string) => void;
  addRelation: (sourceDbId: string, targetDbId: string, sourceFieldName: string, targetFieldName: string) => void;
  addAutomation: (databaseId: string, rule: Omit<AutomationRule, 'id'>) => void;
  toggleAutomation: (databaseId: string, ruleId: string) => void;
  deleteAutomation: (databaseId: string, ruleId: string) => void;
  addButton: (databaseId: string, button: Omit<ActionButton, 'id'>) => void;
  deleteButton: (databaseId: string, buttonId: string) => void;
  runActionButton: (entityId: string, button: ActionButton) => void;
  addDatabaseTemplate: (
    databaseId: string,
    tpl: Omit<EntityTemplate, 'id' | 'createdAt' | 'updatedAt'>
  ) => EntityTemplate;
  updateDatabaseTemplate: (
    databaseId: string,
    templateId: string,
    patch: Partial<Omit<EntityTemplate, 'id' | 'createdAt'>>
  ) => void;
  deleteDatabaseTemplate: (databaseId: string, templateId: string) => void;
  setDefaultDatabaseTemplate: (databaseId: string, templateId: string | null) => void;
  createEntityFromTemplate: (
    databaseId: string,
    templateId: string,
    nameOverride?: string
  ) => Entity | null;

  // Entities
  createEntity: (
    databaseId: string,
    name: string,
    initialValues?: Record<string, FieldValue>,
    options?: { skipDefaultTemplate?: boolean; content?: string; icon?: string }
  ) => Entity;
  updateEntity: (id: string, patch: Partial<Pick<Entity, 'name' | 'content' | 'icon' | 'coverUrl'>>) => void;
  setEntityFieldValue: (entityId: string, fieldId: string, value: FieldValue) => void;
  toggleRelationLink: (entityId: string, fieldId: string, targetEntityId: string) => void;
  deleteEntity: (id: string) => void;
  restoreEntity: (id: string) => void;
  purgeEntity: (id: string) => void;
  emptyTrash: () => void;

  // Views
  createView: (spaceId: string, databaseId: string, name: string, type: ViewType, groupByFieldId?: string) => DatabaseView;
  updateView: (id: string, patch: Partial<DatabaseView>) => void;
  moveViewToSpace: (viewId: string, targetSpaceId: string) => void;
  duplicateView: (viewId: string) => DatabaseView | null;
  deleteView: (id: string) => void;

  // Whiteboards
  createWhiteboard: (spaceId: string, name?: string) => Whiteboard;
  updateWhiteboard: (id: string, patch: Partial<Whiteboard>) => void;
  moveWhiteboardToSpace: (wbId: string, targetSpaceId: string) => void;
  duplicateWhiteboard: (wbId: string) => Whiteboard | null;
  deleteWhiteboard: (id: string) => void;

  // Favorites & Inbox
  isFavorite: (ref: FavoriteRef) => boolean;
  toggleFavorite: (ref: FavoriteRef) => void;
  markInboxRead: (id: string) => void;
  markAllInboxRead: () => void;
  deleteInboxItem: (id: string) => void;

  // Inline Comments
  addCommentThread: (docKey: string, quote: string, firstText: string) => InlineCommentThread;
  addCommentReply: (docKey: string, threadId: string, text: string) => void;
  toggleResolveCommentThread: (docKey: string, threadId: string) => void;
  deleteCommentThread: (docKey: string, threadId: string) => void;

  // Investigation Hub
  createInvestigationCase: (title: string, code?: string) => InvestigationCase;
  updateInvestigationCase: (id: string, patch: Partial<InvestigationCase>) => void;
  deleteInvestigationCase: (id: string) => void;

  // Resilience, Multi-Device Sync & Server Backups
  loadError: string | null;
  retryLoad: () => void;
  syncStatus: SyncStatus;
  syncVersion: number;
  lastSyncedAt: string | null;
  syncError: string | null;
  syncNow: () => Promise<void>;
  listServerBackups: () => Promise<ServerBackupItem[]>;
  createServerBackup: (label?: string) => Promise<ServerBackupItem>;
  restoreServerBackup: (backupId: string) => Promise<string>;
  deleteServerBackup: (backupId: string) => Promise<void>;
}

const globalCtxStore = globalThis as unknown as {
  __zureaWorkspaceMountedCtx?: React.Context<boolean>;
};
const WorkspaceMountedContext =
  globalCtxStore.__zureaWorkspaceMountedCtx ??
  (globalCtxStore.__zureaWorkspaceMountedCtx = createContext<boolean>(false));

/**
 * Thin lifecycle provider: boots IndexedDB, sync polling, attachment sync bridge,
 * theme CSS variables, and global shortcuts without holding mutable domain state in React Context.
 */
export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessToken, refreshSession } = useAuth();
  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const theme = useWorkspaceSyncStore((s) => s.theme);
  const settings = useWorkspaceSyncStore((s) => s.settings);

  // 1. Load workspace from IndexedDB ONLY when authenticated + history maintenance
  useEffect(() => {
    if (!user?.id) return;
    useWorkspaceSyncStore.getState().loadInitial();
    void runHistoryMaintenance();
    const stopMidnightWatcher = startHistoryMidnightWatcher();
    return () => {
      stopMidnightWatcher();
      clearWorkspaceSyncTimers();
    };
  }, [user?.id]);

  // 2. Hash route synchronization
  useEffect(() => {
    const onHashChange = () => {
      useNavigationStore.getState().syncRouteFromHash();
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);

  // 3. Auth bridge for workspace sync & binary attachments + 15s polling
  useEffect(() => {
    setSyncAuthContext({
      userId: user?.id ?? null,
      accessToken: accessToken ?? null,
      refreshSession,
    });

    if (!user || !accessToken) {
      configureAttachmentSyncAuth(null);
      configureHistorySyncAuth(null);
      useWorkspaceSyncStore.getState().setOfflineStatus();
      return;
    }

    configureAttachmentSyncAuth({
      getAccessToken: () => accessToken,
      onUnauthorized: refreshSession,
    });
    configureHistorySyncAuth({
      getAccessToken: () => accessToken,
      onUnauthorized: refreshSession,
    });

    let cancelled = false;
    const bootSync = async () => {
      if (cancelled) return;
      await useWorkspaceSyncStore.getState().pullAndSyncOnLogin();
      if (!cancelled) {
        flushPendingAttachments().catch(() => {});
        flushPendingDailyVersions().catch(() => {});
      }
    };
    bootSync();

    const onOnline = () => {
      useWorkspaceSyncStore.getState().pullIfNewer();
      flushPendingAttachments().catch(() => {});
      flushPendingDailyVersions().catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        useWorkspaceSyncStore.getState().pullIfNewer();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);

    // Lightweight polling every 15s
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        useWorkspaceSyncStore.getState().pullIfNewer();
      }
    }, 15000);

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(pollTimer);
    };
  }, [user, accessToken, refreshSession, initialized]);

  // 4. Theme, Accent, Density, Surface Style & Editor CSS variables (plus system theme listener)
  useEffect(() => {
    if (!initialized) return;
    const apply = () => {
      const appearance = resolveAppearance(theme, settings);
      const editor = resolveEditorSettings(settings);
      applyAppearanceToDom(appearance, {
        borderRadius: settings?.borderRadius,
        reduceMotion: settings?.reduceMotion,
        editor,
      });
    };
    apply();

    if (
      settings?.appearance?.followSystemTheme &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
    ) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      mql.addEventListener?.('change', apply);
      return () => mql.removeEventListener?.('change', apply);
    }
  }, [
    initialized,
    theme,
    settings?.appearance,
    settings?.editor,
    settings?.visualTheme,
    settings?.uiDensity,
    settings?.borderRadius,
    settings?.reduceMotion,
    settings?.fontFamily,
    settings?.accentColor,
    settings?.editorFontSize,
    settings?.defaultWideDocs,
  ]);

  // 5. Global Ctrl+K (Search), Ctrl+\ (Focus Mode), Esc (Exit Focus Mode), Alt+D (Daily Note), Alt+Shift+N (Quick Capture), and Ctrl+Z/Y
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useNavigationStore.getState().toggleSearchOpen();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && (e.key === '\\' || e.code === 'Backslash')) {
        e.preventDefault();
        useNavigationStore.getState().toggleFocusMode();
        return;
      }

      if (e.key === 'Escape') {
        const nav = useNavigationStore.getState();
        if (nav.focusMode && !nav.searchOpen && !nav.quickCaptureOpen) {
          const hasOpenDialog = Boolean(document.querySelector('[role="dialog"], [data-zurea-popover="open"]'));
          if (!hasOpenDialog) {
            nav.setFocusMode(false);
            return;
          }
        }
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const preferredSpaceId = useWorkspaceSyncStore.getState().settings?.dailyNotesSpaceId;
        useKnowledgeStore.getState().openOrCreateDailyNote(undefined, { preferredSpaceId });
        return;
      }

      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        useNavigationStore.getState().toggleQuickCapture();
        return;
      }

      // Browser/Obsidian-style navigation shortcuts (Alt+← / Alt+→ / Alt+W / Alt+Shift+T / Alt+1..9)
      const getNavData = () => {
        const k = useKnowledgeStore.getState();
        const d = useDatabaseStore.getState();
        return {
          spaces: k.spaces,
          documents: k.documents,
          whiteboards: k.whiteboards,
          databases: d.databases,
          entities: d.entities,
          views: d.views,
        };
      };

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        const data = getNavData();
        useNavigationStore.getState().goBack((r) => isRouteValid(r, data));
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        const data = getNavData();
        useNavigationStore.getState().goForward((r) => isRouteValid(r, data));
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        const nav = useNavigationStore.getState();
        nav.closeTab(nav.activeTabId);
        return;
      }

      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        useNavigationStore.getState().reopenClosedTab();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^[1-9]$/.test(e.key)) {
        if (useWorkspaceSyncStore.getState().settings?.showTabBar) {
          e.preventDefault();
          useNavigationStore.getState().activateTabByNumber(Number(e.key));
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTextInput) return;

      const sync = useWorkspaceSyncStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (sync.canUndo) {
          e.preventDefault();
          sync.undo();
        }
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (sync.canRedo) {
          e.preventDefault();
          sync.redo();
        }
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault();
      const k = useKnowledgeStore.getState();
      const d = useDatabaseStore.getState();
      const data = {
        spaces: k.spaces,
        documents: k.documents,
        whiteboards: k.whiteboards,
        databases: d.databases,
        entities: d.entities,
        views: d.views,
      };
      if (e.button === 3) {
        useNavigationStore.getState().goBack((r) => isRouteValid(r, data));
      } else if (e.button === 4) {
        useNavigationStore.getState().goForward((r) => isRouteValid(r, data));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  return (
    <WorkspaceMountedContext.Provider value={true}>
      {children}
    </WorkspaceMountedContext.Provider>
  );
};

/**
 * Compatibility facade delegating to modular Zustand stores.
 * Secondary components can keep calling `useWorkspace()` with zero breaking changes,
 * while performance-critical components subscribe directly to granular Zustand selectors.
 */
export function useWorkspace(): WorkspaceContextValue {
  const mounted = useContext(WorkspaceMountedContext);
  if (!mounted) throw new Error('useWorkspace must be used inside WorkspaceProvider');

  const nav = useNavigationStore();
  const knowledge = useKnowledgeStore();
  const dbStore = useDatabaseStore();
  const sync = useWorkspaceSyncStore();

  const state: WorkspaceState | null = useMemo(() => {
    if (!sync.initialized) return null;
    return {
      workspaceName: sync.workspaceName,
      theme: sync.theme,
      settings: sync.settings,
      spaces: knowledge.spaces,
      databases: dbStore.databases,
      entities: dbStore.entities,
      views: dbStore.views,
      documents: knowledge.documents,
      whiteboards: knowledge.whiteboards,
      customTemplates: knowledge.customTemplates,
      comments: knowledge.comments,
      investigations: dbStore.investigations,
      favorites: knowledge.favorites,
      inbox: knowledge.inbox,
    };
  }, [
    sync.initialized,
    sync.workspaceName,
    sync.theme,
    sync.settings,
    knowledge.spaces,
    knowledge.documents,
    knowledge.whiteboards,
    knowledge.customTemplates,
    knowledge.comments,
    knowledge.favorites,
    knowledge.inbox,
    dbStore.databases,
    dbStore.entities,
    dbStore.views,
    dbStore.investigations,
  ]);

  return {
    state,
    loading: sync.loading,
    route: nav.route,
    setRoute: nav.setRoute,
    secondaryRoute: nav.secondaryRoute,
    setSecondaryRoute: nav.setSecondaryRoute,
    openInSplit: nav.openInSplit,
    searchOpen: nav.searchOpen,
    setSearchOpen: nav.setSearchOpen,

    setTheme: sync.setTheme,
    toggleTheme: sync.toggleTheme,
    setWorkspaceName: sync.setWorkspaceName,
    updateSettings: sync.updateSettings,
    exportWorkspace: sync.exportWorkspace,
    exportFullBackup: sync.exportFullBackup,
    importFullBackup: sync.importFullBackup,
    exportObsidianVault: sync.exportObsidianVault,
    importObsidianVault: sync.importObsidianVault,
    importWorkspace: sync.importWorkspace,
    importCsvIntoDatabase: dbStore.importCsvIntoDatabase,
    resetWorkspace: sync.resetWorkspace,
    clearWorkspace: sync.clearWorkspace,

    canUndo: sync.canUndo,
    canRedo: sync.canRedo,
    undo: sync.undo,
    redo: sync.redo,

    createSpace: knowledge.createSpace,
    renameSpace: knowledge.renameSpace,
    updateSpace: knowledge.updateSpace,
    reorderSpaces: knowledge.reorderSpaces,
    duplicateSpace: sync.duplicateSpace,
    deleteSpace: sync.deleteSpace,
    installTemplate: sync.installTemplate,
    createUserTemplate: knowledge.createUserTemplate,
    updateUserTemplate: knowledge.updateUserTemplate,
    deleteUserTemplate: knowledge.deleteUserTemplate,
    applyUserTemplate: knowledge.applyUserTemplate,

    createDocument: knowledge.createDocument,
    moveDocument: knowledge.moveDocument,
    duplicateDocument: knowledge.duplicateDocument,
    copyDocumentToPrivate: knowledge.copyDocumentToPrivate,
    importMarkdownDocument: knowledge.importMarkdownDocument,
    openOrCreateDailyNote: (dateStr?: string) => {
      knowledge.openOrCreateDailyNote(dateStr, {
        preferredSpaceId: sync.settings?.dailyNotesSpaceId,
      });
    },
    updateDocument: knowledge.updateDocument,
    deleteDocument: knowledge.deleteDocument,
    saveDocumentVersion: knowledge.saveDocumentVersion,
    restoreDocumentVersion: knowledge.restoreDocumentVersion,
    restoreDocument: knowledge.restoreDocument,
    purgeDocument: knowledge.purgeDocument,

    createDatabase: dbStore.createDatabase,
    updateDatabase: dbStore.updateDatabase,
    duplicateDatabase: dbStore.duplicateDatabase,
    deleteDatabase: dbStore.deleteDatabase,
    addField: dbStore.addField,
    updateField: dbStore.updateField,
    deleteField: dbStore.deleteField,
    addRelation: dbStore.addRelation,
    addAutomation: dbStore.addAutomation,
    toggleAutomation: dbStore.toggleAutomation,
    deleteAutomation: dbStore.deleteAutomation,
    addButton: dbStore.addButton,
    deleteButton: dbStore.deleteButton,
    runActionButton: dbStore.runActionButton,
    addDatabaseTemplate: dbStore.addDatabaseTemplate,
    updateDatabaseTemplate: dbStore.updateDatabaseTemplate,
    deleteDatabaseTemplate: dbStore.deleteDatabaseTemplate,
    setDefaultDatabaseTemplate: dbStore.setDefaultDatabaseTemplate,
    createEntityFromTemplate: dbStore.createEntityFromTemplate,

    createEntity: dbStore.createEntity,
    updateEntity: dbStore.updateEntity,
    setEntityFieldValue: dbStore.setEntityFieldValue,
    toggleRelationLink: dbStore.toggleRelationLink,
    deleteEntity: dbStore.deleteEntity,
    restoreEntity: dbStore.restoreEntity,
    purgeEntity: dbStore.purgeEntity,
    emptyTrash: dbStore.emptyTrash,

    createView: dbStore.createView,
    updateView: dbStore.updateView,
    moveViewToSpace: dbStore.moveViewToSpace,
    duplicateView: dbStore.duplicateView,
    deleteView: dbStore.deleteView,

    createWhiteboard: knowledge.createWhiteboard,
    updateWhiteboard: knowledge.updateWhiteboard,
    moveWhiteboardToSpace: knowledge.moveWhiteboardToSpace,
    duplicateWhiteboard: knowledge.duplicateWhiteboard,
    deleteWhiteboard: knowledge.deleteWhiteboard,

    isFavorite: knowledge.isFavorite,
    toggleFavorite: knowledge.toggleFavorite,
    markInboxRead: knowledge.markInboxRead,
    markAllInboxRead: knowledge.markAllInboxRead,
    deleteInboxItem: knowledge.deleteInboxItem,

    addCommentThread: (docKey, quote, firstText) =>
      knowledge.addCommentThread(docKey, quote, firstText, sync.workspaceName || 'Você'),
    addCommentReply: (docKey, threadId, text) =>
      knowledge.addCommentReply(docKey, threadId, text, sync.workspaceName || 'Você'),
    toggleResolveCommentThread: knowledge.toggleResolveCommentThread,
    deleteCommentThread: knowledge.deleteCommentThread,

    createInvestigationCase: dbStore.createInvestigationCase,
    updateInvestigationCase: dbStore.updateInvestigationCase,
    deleteInvestigationCase: dbStore.deleteInvestigationCase,

    loadError: sync.loadError,
    retryLoad: () => {
      sync.loadInitial();
    },
    syncStatus: sync.syncStatus,
    syncVersion: sync.syncVersion,
    lastSyncedAt: sync.lastSyncedAt,
    syncError: sync.syncError,
    syncNow: sync.syncNow,
    listServerBackups: sync.listServerBackups,
    createServerBackup: sync.createServerBackup,
    restoreServerBackup: sync.restoreServerBackup,
    deleteServerBackup: sync.deleteServerBackup,
  };
}
