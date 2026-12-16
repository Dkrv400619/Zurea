import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  ActionButton,
  AppRoute,
  AutomationRule,
  Database,
  DatabaseView,
  DocProperty,
  DocumentItem,
  DocumentVersion,
  Entity,
  FavoriteRef,
  FieldDefinition,
  FieldValue,
  InboxItem,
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
import { clearWorkspaceState, loadWorkspaceState, resetWorkspaceState, saveWorkspaceState } from './db';
import { uid } from '../utils/id';
import { markdownToHtml } from '../utils/backlinks';
import { parseCsv } from '../utils/csv';
import {
  exportObsidianVaultZip,
  parseObsidianVaultFolder,
  parseObsidianVaultZip,
} from '../utils/obsidianVault';
import { useAuth } from './AuthContext';
import { httpRequest } from '../core/http/httpClient';
import { toAppFailure } from '../core/errors/AppFailure';
import { reportFailure } from '../core/errors/globalErrorHandler';

export type SyncStatus = 'offline' | 'syncing' | 'synced' | 'error';

export interface ServerBackupItem {
  id: string;
  label: string;
  version: number;
  sizeBytes: number;
  createdAt: string;
}

export type TemplateId = 'crm' | 'product' | 'study' | 'second-brain';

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
  exportObsidianVault: () => Promise<void>;
  importObsidianVault: (
    input: File | FileList
  ) => Promise<{ spaces: number; documents: number; whiteboards: number }>;
  importWorkspace: (jsonText: string) => boolean;
  importCsvIntoDatabase: (databaseId: string, csvText: string) => number;
  resetWorkspace: () => Promise<void>;
  clearWorkspace: () => Promise<void>;

  // Undo / Redo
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
      >
    >
  ) => void;
  reorderSpaces: (sourceSpaceId: string, targetSpaceId: string) => void;
  deleteSpace: (spaceId: string) => void;
  installTemplate: (templateId: TemplateId) => void;
  createUserTemplate: (tpl: Omit<UserTemplate, 'id' | 'createdAt' | 'updatedAt'>) => UserTemplate;
  updateUserTemplate: (id: string, patch: Partial<Omit<UserTemplate, 'id' | 'createdAt'>>) => void;
  deleteUserTemplate: (id: string) => void;
  applyUserTemplate: (templateId: string, spaceId: string | null) => DocumentItem | null;

  // Documents (with nested docs, Daily Notes, Markdown import, soft delete)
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
  openOrCreateDailyNote: () => void;
  updateDocument: (
    id: string,
    patch: Partial<
      Pick<
        DocumentItem,
        | 'title'
        | 'icon'
        | 'coverUrl'
        | 'properties'
        | 'childViewMode'
        | 'cardPreview'
        | 'cardSize'
        | 'content'
        | 'mermaidCode'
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
  updateDatabase: (id: string, patch: Partial<Pick<Database, 'name' | 'color' | 'icon'>>) => void;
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

  // Entities
  createEntity: (databaseId: string, name: string, initialValues?: Record<string, FieldValue>) => Entity;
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

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function coerceRuleValue(raw: string | undefined, fieldType: string | undefined): FieldValue {
  if (raw === undefined) return null;
  if (fieldType === 'checkbox') return raw === 'true' || raw === '1' || raw.toLowerCase() === 'sim';
  if (fieldType === 'number') {
    const n = Number(raw);
    return Number.isNaN(n) ? 0 : n;
  }
  return raw;
}

function applyAutomations(
  prev: WorkspaceState,
  db: Database,
  entity: Entity,
  trigger: 'entity_created' | 'field_changed',
  changedFieldId?: string,
  newValue?: FieldValue
): { entity: Entity; newInbox: InboxItem[] } {
  const rules = (db.automations ?? []).filter((r) => r.enabled && r.triggerType === trigger);
  let updatedEntity = entity;
  const newInbox: InboxItem[] = [];
  const now = new Date().toISOString();

  for (const rule of rules) {
    if (trigger === 'field_changed') {
      if (rule.triggerFieldId && rule.triggerFieldId !== changedFieldId) continue;
      if (
        rule.triggerEqualsValue !== undefined &&
        rule.triggerEqualsValue !== '' &&
        String(newValue ?? '') !== rule.triggerEqualsValue
      ) {
        continue;
      }
    }

    if (rule.actionType === 'set_field' && rule.actionFieldId) {
      const targetField = db.fields.find((f) => f.id === rule.actionFieldId);
      const val = coerceRuleValue(rule.actionValue, targetField?.type);
      updatedEntity = {
        ...updatedEntity,
        values: { ...updatedEntity.values, [rule.actionFieldId]: val },
        updatedAt: now,
      };
    } else if (rule.actionType === 'notify_inbox') {
      newInbox.push({
        id: uid('inbox'),
        title: `⚡ Automação: ${rule.name}`,
        description: rule.actionMessage || `Regra disparada em "${updatedEntity.name}" (${db.name}).`,
        targetRoute: { page: 'entity', id: updatedEntity.id },
        read: false,
        createdAt: now,
      });
    }
  }

  return { entity: updatedEntity, newInbox };
}

function routeToHash(r: AppRoute): string {
  switch (r.page) {
    case 'space':
      return r.parentDocId
        ? `#/space/${encodeURIComponent(r.id)}/${encodeURIComponent(r.parentDocId)}`
        : `#/space/${encodeURIComponent(r.id)}`;
    case 'document':
      return `#/document/${encodeURIComponent(r.id)}`;
    case 'entity':
      return `#/entity/${encodeURIComponent(r.id)}`;
    case 'view':
      return `#/view/${encodeURIComponent(r.id)}`;
    case 'whiteboard':
      return `#/whiteboard/${encodeURIComponent(r.id)}`;
    case 'database':
      return `#/database/${encodeURIComponent(r.id)}/${r.tab}`;
    default:
      return `#/${r.page}`;
  }
}

function hashToRoute(hash: string): AppRoute | null {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean) return null;
  const parts = clean.split('/').map((p) => decodeURIComponent(p));
  const [page, id, tab] = parts;
  switch (page) {
    case 'home':
    case 'inbox':
    case 'graph':
    case 'reports':
    case 'investigation':
    case 'tutorial':
    case 'settings':
    case 'trash':
    case 'templates':
      return { page };
    case 'space':
      return id ? { page: 'space', id, parentDocId: tab || null } : null;
    case 'document':
      return id ? { page: 'document', id } : null;
    case 'entity':
      return id ? { page: 'entity', id } : null;
    case 'view':
      return id ? { page: 'view', id } : null;
    case 'whiteboard':
      return id ? { page: 'whiteboard', id } : null;
    case 'database':
      if (!id) return null;
      return {
        page: 'database',
        id,
        tab:
          tab === 'relations' || tab === 'automations' || tab === 'buttons'
            ? tab
            : 'fields',
      };
    default:
      return null;
  }
}

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessToken, refreshSession } = useAuth();
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [route, setRouteState] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      const fromHash = hashToRoute(window.location.hash);
      if (fromHash) return fromHash;
    }
    return { page: 'document', id: 'doc-getting-started' };
  });

  const setRoute = useCallback((next: AppRoute) => {
    setRouteState(next);
    if (typeof window !== 'undefined') {
      const targetHash = routeToHash(next);
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = hashToRoute(window.location.hash);
      if (parsed) setRouteState(parsed);
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);
  const [secondaryRoute, setSecondaryRoute] = useState<AppRoute | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [syncVersion, setSyncVersion] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const syncVersionRef = useRef<number>(0);
  const stateRef = useRef<WorkspaceState | null>(null);
  const lastPersistedStateRef = useRef<WorkspaceState | null>(null);
  const syncInFlightRef = useRef<boolean>(false);
  const hasPendingLocalChangesRef = useRef<boolean>(false);
  const pastRef = useRef<WorkspaceState[]>([]);
  const futureRef = useRef<WorkspaceState[]>([]);
  const lastSnapTimeRef = useRef<number>(0);

  stateRef.current = state;
  syncVersionRef.current = syncVersion;

  const persistWorkspace = useCallback(
    (next: WorkspaceState, options?: { forceFullRewrite?: boolean }) => {
      const prev = options?.forceFullRewrite ? null : lastPersistedStateRef.current;
      return saveWorkspaceState(next, {
        prevState: prev,
        forceFullRewrite: options?.forceFullRewrite,
      }).then(() => {
        lastPersistedStateRef.current = next;
      });
    },
    []
  );

  const loadInitial = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    loadWorkspaceState()
      .then((loaded) => {
        lastPersistedStateRef.current = loaded;
        setState(loaded);
        setLoading(false);
        const existingHashRoute =
          typeof window !== 'undefined' ? hashToRoute(window.location.hash) : null;
        if (!existingHashRoute) {
          if (!loaded.documents.some((d) => d.id === 'doc-getting-started' && !d.deletedAt)) {
            const firstDoc = loaded.documents.find((d) => !d.deletedAt);
            setRoute(firstDoc ? { page: 'document', id: firstDoc.id } : { page: 'home' });
          }
        }
      })
      .catch((err) => {
        const f = reportFailure(err, 'WorkspaceProvider.loadInitial', true);
        setLoadError(f.userMessage);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadInitial();
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [loadInitial]);

  // Pull latest from server when another device (Mobile/PC) updated the workspace
  const pullIfNewer = useCallback(async () => {
    if (!user || !accessToken || syncInFlightRef.current) return;
    try {
      const ver = await httpRequest<{ version: number; updatedAt: string | null }>(
        '/workspace/version',
        {
          method: 'GET',
          accessToken,
          onUnauthorized: refreshSession,
          maxRetries: 0,
          timeoutMs: 6000,
        }
      );
      if (ver.version > syncVersionRef.current) {
        if (hasPendingLocalChangesRef.current) {
          // Local edits pending -> do conflict-safe merge via syncNow
          await syncNow();
          return;
        }
        syncInFlightRef.current = true;
        setSyncStatus('syncing');
        try {
          const remote = await httpRequest<{
            version: number;
            updatedAt: string | null;
            state: WorkspaceState | null;
          }>('/workspace', {
            method: 'GET',
            accessToken,
            onUnauthorized: refreshSession,
          });
          if (remote.state && remote.version > syncVersionRef.current) {
            setSyncVersion(remote.version);
            syncVersionRef.current = remote.version;
            setLastSyncedAt(remote.updatedAt);
            setSyncStatus('synced');
            setState(remote.state);
            persistWorkspace(remote.state).catch(() => {});
          } else {
            setSyncStatus('synced');
          }
        } finally {
          syncInFlightRef.current = false;
        }
      }
    } catch {
      // ignore transient poll failures
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, accessToken, refreshSession]);

  // Conflict-safe sync with backend (never overwrites concurrent edits from PC/Mobile)
  const syncNow = useCallback(async () => {
    if (!user || !accessToken || !stateRef.current || syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const res = await httpRequest<{
        version: number;
        merged: boolean;
        updatedAt: string;
        state: WorkspaceState;
      }>('/workspace/sync', {
        method: 'PUT',
        body: {
          baseVersion: syncVersionRef.current,
          state: stateRef.current,
        },
        accessToken,
        onUnauthorized: refreshSession,
      });

      hasPendingLocalChangesRef.current = false;
      setSyncVersion(res.version);
      syncVersionRef.current = res.version;
      setLastSyncedAt(res.updatedAt);
      setSyncStatus('synced');

      if (res.merged && res.state) {
        setState(res.state);
        persistWorkspace(res.state).catch(() => {});
      }
    } catch (err) {
      const f = toAppFailure(err);
      setSyncStatus('error');
      setSyncError(f.userMessage);
    } finally {
      syncInFlightRef.current = false;
    }
  }, [user, accessToken, refreshSession]);

  // Initial pull/merge when user logs in, plus re-sync on online / tab focus (PC <-> Mobile)
  useEffect(() => {
    if (!user || !accessToken) {
      setSyncStatus('offline');
      setSyncError(null);
      return;
    }

    let cancelled = false;
    const pullAndSync = async () => {
      if (!stateRef.current) return;
      setSyncStatus('syncing');
      try {
        const remote = await httpRequest<{
          version: number;
          updatedAt: string | null;
          state: WorkspaceState | null;
        }>('/workspace', {
          method: 'GET',
          accessToken,
          onUnauthorized: refreshSession,
        });
        if (cancelled) return;

        if (remote.version === 0 || !remote.state) {
          // First time syncing this account -> push local workspace to server
          await syncNow();
        } else {
          // Push with baseVersion=0 if never synced locally so server merges cleanly without overwriting!
          const res = await httpRequest<{
            version: number;
            merged: boolean;
            updatedAt: string;
            state: WorkspaceState;
          }>('/workspace/sync', {
            method: 'PUT',
            body: {
              baseVersion: syncVersionRef.current,
              state: stateRef.current,
            },
            accessToken,
            onUnauthorized: refreshSession,
          });
          if (cancelled) return;
          setSyncVersion(res.version);
          syncVersionRef.current = res.version;
          setLastSyncedAt(res.updatedAt);
          setSyncStatus('synced');
          if (res.state) {
            setState(res.state);
            persistWorkspace(res.state).catch(() => {});
          }
        }
      } catch (err) {
        if (!cancelled) {
          setSyncStatus('error');
          setSyncError(toAppFailure(err).userMessage);
        }
      }
    };

    pullAndSync();

    const onOnline = () => {
      pullIfNewer();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        pullIfNewer();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);

    // Lightweight polling (every 15s) so PC <-> Mobile stay in sync automatically
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pullIfNewer();
      }
    }, 15000);

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(pollTimer);
    };
  }, [user, accessToken, refreshSession, syncNow, pullIfNewer]);

  const listServerBackups = useCallback(async (): Promise<ServerBackupItem[]> => {
    const res = await httpRequest<{ backups: ServerBackupItem[] }>('/backups', {
      method: 'GET',
      accessToken,
      onUnauthorized: refreshSession,
    });
    return res.backups;
  }, [accessToken, refreshSession]);

  const createServerBackup = useCallback(
    async (label?: string): Promise<ServerBackupItem> => {
      await syncNow();
      const res = await httpRequest<{ backup: ServerBackupItem }>('/backups', {
        method: 'POST',
        body: label ? { label } : {},
        accessToken,
        onUnauthorized: refreshSession,
      });
      return res.backup;
    },
    [accessToken, refreshSession, syncNow]
  );

  const restoreServerBackup = useCallback(
    async (backupId: string): Promise<string> => {
      const res = await httpRequest<{
        version: number;
        updatedAt: string;
        restoredFrom: string;
        state: WorkspaceState;
      }>(`/backups/${encodeURIComponent(backupId)}/restore`, {
        method: 'POST',
        accessToken,
        onUnauthorized: refreshSession,
      });
      setSyncVersion(res.version);
      syncVersionRef.current = res.version;
      setLastSyncedAt(res.updatedAt);
      setState(res.state);
      await persistWorkspace(res.state, { forceFullRewrite: true });
      return res.restoredFrom;
    },
    [accessToken, refreshSession]
  );

  const deleteServerBackup = useCallback(
    async (backupId: string): Promise<void> => {
      await httpRequest(`/backups/${encodeURIComponent(backupId)}`, {
        method: 'DELETE',
        accessToken,
        onUnauthorized: refreshSession,
      });
    },
    [accessToken, refreshSession]
  );

  useEffect(() => {
    if (!state) return;
    const root = document.documentElement;
    const isDarkAny = state.theme === 'dark' || state.theme === 'dark-deep';
    root.classList.toggle('dark', isDarkAny);
    root.classList.toggle('dark-deep', state.theme === 'dark-deep');
    root.classList.toggle('theme-neutral', state.settings?.visualTheme === 'neutral');
    root.classList.toggle('density-compact', state.settings?.uiDensity === 'compact');
    root.classList.toggle('density-comfortable', state.settings?.uiDensity === 'comfortable');
    root.classList.toggle('radius-sharp', state.settings?.borderRadius === 'sharp');
    root.classList.toggle('radius-round', state.settings?.borderRadius === 'round');
    root.classList.toggle('reduce-motion', Boolean(state.settings?.reduceMotion));

    // Font family
    const ff = state.settings?.fontFamily ?? 'inter';
    const fontMap: Record<string, string> = {
      inter: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      serif: "Georgia, 'Cambria', 'Times New Roman', serif",
      mono: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
    };
    root.style.setProperty('--app-font-family', fontMap[ff] ?? fontMap.inter);

    // Derive full Accent CSS palette (--accent, --accent-hover, --accent-soft, --bg-active, --text-active)
    const accent = state.settings?.accentColor || (isDarkAny ? '#d97a2b' : '#c86d20');
    const cleanHex = accent.replace('#', '');
    const fullHex =
      cleanHex.length === 3
        ? cleanHex
            .split('')
            .map((c) => c + c)
            .join('')
        : cleanHex;
    const num = parseInt(fullHex, 16);
    if (!Number.isNaN(num) && fullHex.length === 6) {
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      const mix = (target: number, ratio: number) => {
        const mr = Math.round(r + (target - r) * ratio);
        const mg = Math.round(g + (target - g) * ratio);
        const mb = Math.round(b + (target - b) * ratio);
        return `rgb(${mr}, ${mg}, ${mb})`;
      };
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--accent-hover', isDarkAny ? mix(255, 0.14) : mix(0, 0.14));
      root.style.setProperty(
        '--accent-soft',
        `rgba(${r}, ${g}, ${b}, ${isDarkAny ? 0.22 : 0.13})`
      );
      root.style.setProperty(
        '--bg-active',
        `rgba(${r}, ${g}, ${b}, ${isDarkAny ? 0.22 : 0.13})`
      );
      root.style.setProperty('--text-active', isDarkAny ? mix(255, 0.34) : mix(0, 0.22));
    } else {
      root.style.setProperty('--accent', accent);
    }

    const fontSize =
      state.settings?.editorFontSize === 'sm'
        ? '13.5px'
        : state.settings?.editorFontSize === 'lg'
          ? '17px'
          : '15px';
    root.style.setProperty('--editor-font-size', fontSize);
  }, [
    state?.theme,
    state?.settings?.visualTheme,
    state?.settings?.accentColor,
    state?.settings?.editorFontSize,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateState = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState, recordHistory = true) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next === prev) return prev;

        if (recordHistory) {
          const nowMs = Date.now();
          if (nowMs - lastSnapTimeRef.current > 650 || pastRef.current.length === 0) {
            pastRef.current = [...pastRef.current.slice(-39), prev];
            lastSnapTimeRef.current = nowMs;
          }
          futureRef.current = [];
          setCanUndo(pastRef.current.length > 0);
          setCanRedo(false);
        }

        hasPendingLocalChangesRef.current = true;
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          persistWorkspace(next).catch(() => {});
        }, 250);

        if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = window.setTimeout(() => {
          syncNow();
        }, 900);
        return next;
      });
    },
    [syncNow, persistWorkspace]
  );

  const undo = useCallback(() => {
    setState((curr) => {
      if (!curr || pastRef.current.length === 0) return curr;
      const previous = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [curr, ...futureRef.current.slice(0, 39)];
      setCanUndo(pastRef.current.length > 0);
      setCanRedo(futureRef.current.length > 0);
      persistWorkspace(previous).catch(() => {});
      return previous;
    });
  }, [persistWorkspace]);

  const redo = useCallback(() => {
    setState((curr) => {
      if (!curr || futureRef.current.length === 0) return curr;
      const next = futureRef.current[0];
      futureRef.current = futureRef.current.slice(1);
      pastRef.current = [...pastRef.current.slice(-39), curr];
      setCanUndo(pastRef.current.length > 0);
      setCanRedo(futureRef.current.length > 0);
      persistWorkspace(next).catch(() => {});
      return next;
    });
  }, [persistWorkspace]);

  // Global Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z (when not inside a text field/editor)
  useEffect(() => {
    const onUndoKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTextInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (pastRef.current.length > 0) {
          e.preventDefault();
          undo();
        }
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (futureRef.current.length > 0) {
          e.preventDefault();
          redo();
        }
      }
    };
    window.addEventListener('keydown', onUndoKey);
    return () => window.removeEventListener('keydown', onUndoKey);
  }, [undo, redo]);

  const openInSplit = useCallback((target: AppRoute) => {
    setSecondaryRoute(target);
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => updateState((prev) => ({ ...prev, theme })),
    [updateState]
  );

  const toggleTheme = useCallback(
    () =>
      updateState((prev) => ({
        ...prev,
        theme:
          prev.theme === 'light'
            ? 'dark'
            : prev.theme === 'dark'
              ? 'dark-deep'
              : 'light',
      })),
    [updateState]
  );

  const setWorkspaceName = useCallback(
    (workspaceName: string) => updateState((prev) => ({ ...prev, workspaceName })),
    [updateState]
  );

  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) =>
      updateState((prev) => ({
        ...prev,
        settings: {
          accentColor: prev.settings?.accentColor ?? '#c86d20',
          editorFontSize: prev.settings?.editorFontSize ?? 'md',
          defaultWideDocs: prev.settings?.defaultWideDocs ?? false,
          ...prev.settings,
          ...patch,
        },
      })),
    [updateState]
  );

  const exportWorkspace = useCallback(() => {
    if (!state) return;
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zurea-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [state]);

  const exportObsidianVault = useCallback(async () => {
    if (!state) return;
    await exportObsidianVaultZip(state);
  }, [state]);

  const importObsidianVault = useCallback(
    async (
      input: File | FileList
    ): Promise<{ spaces: number; documents: number; whiteboards: number }> => {
      if (!state) return { spaces: 0, documents: 0, whiteboards: 0 };
      const payload =
        input instanceof File
          ? await parseObsidianVaultZip(input, state.spaces)
          : await parseObsidianVaultFolder(input, state.spaces);

      if (payload.documents.length === 0 && payload.whiteboards.length === 0) {
        return { spaces: 0, documents: 0, whiteboards: 0 };
      }

      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        spaces: [...prev.spaces, ...payload.spaces],
        documents: [...prev.documents, ...payload.documents],
        whiteboards: [...prev.whiteboards, ...payload.whiteboards],
        inbox: [
          {
            id: uid('inbox'),
            title: 'Vault Obsidian importado',
            description: `${payload.documents.length} notas, ${payload.whiteboards.length} canvas e ${payload.spaces.length} novos Spaces adicionados.`,
            targetRoute: payload.documents[0]
              ? { page: 'document' as const, id: payload.documents[0].id }
              : { page: 'graph' as const },
            read: false,
            createdAt: now,
          },
          ...prev.inbox,
        ].slice(0, 50),
      }));

      if (payload.documents[0]) {
        setRoute({ page: 'document', id: payload.documents[0].id });
      } else if (payload.whiteboards[0]) {
        setRoute({ page: 'whiteboard', id: payload.whiteboards[0].id });
      }

      return {
        spaces: payload.spaces.length,
        documents: payload.documents.length,
        whiteboards: payload.whiteboards.length,
      };
    },
    [state, updateState]
  );

  const importCsvIntoDatabase = useCallback(
    (databaseId: string, csvText: string): number => {
      if (!state) return 0;
      const parsed = parseCsv(csvText);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) return 0;

      const db = state.databases.find((d) => d.id === databaseId);
      if (!db) return 0;

      const now = new Date().toISOString();
      const nameColIdx = Math.max(
        0,
        parsed.headers.findIndex((h) => ['name', 'nome', 'title', 'titulo', 'título'].includes(h.toLowerCase()))
      );

      // Map or create fields for other columns
      const existingFields = [...db.fields];
      const colToFieldId: Record<number, string> = {};

      parsed.headers.forEach((header, idx) => {
        if (idx === nameColIdx || !header.trim()) return;
        const match = existingFields.find((f) => f.name.toLowerCase() === header.toLowerCase());
        if (match) {
          colToFieldId[idx] = match.id;
        } else {
          const sample = parsed.rows.map((r) => r[idx]).find((v) => v && v.trim() !== '') ?? '';
          const isDate = /^\d{4}-\d{2}-\d{2}$/.test(sample);
          const isNum = sample !== '' && !Number.isNaN(Number(sample));
          const isBool = ['true', 'false', 'sim', 'não', 'nao'].includes(sample.toLowerCase());
          const newField: FieldDefinition = {
            id: uid('f'),
            name: header.trim(),
            type: isDate ? 'date' : isBool ? 'checkbox' : isNum ? 'number' : 'text',
          };
          existingFields.push(newField);
          colToFieldId[idx] = newField.id;
        }
      });

      const newEntities: Entity[] = parsed.rows.map((row) => {
        const values: Record<string, FieldValue> = {};
        for (const [colIdxStr, fieldId] of Object.entries(colToFieldId)) {
          const colIdx = Number(colIdxStr);
          const raw = row[colIdx] ?? '';
          const field = existingFields.find((f) => f.id === fieldId);
          if (!field || raw === '') continue;
          if (field.type === 'number') {
            const n = Number(raw.replace(',', '.'));
            values[fieldId] = Number.isNaN(n) ? null : n;
          } else if (field.type === 'checkbox') {
            values[fieldId] = ['true', '1', 'sim', 'yes'].includes(raw.toLowerCase());
          } else if (field.type === 'select') {
            const opt = field.options?.find((o) => o.label.toLowerCase() === raw.toLowerCase());
            if (opt) values[fieldId] = opt.id;
          } else {
            values[fieldId] = raw;
          }
        }
        return {
          id: uid('ent'),
          databaseId,
          name: row[nameColIdx]?.trim() || 'Imported Item',
          values,
          content: '<p></p>',
          createdAt: now,
          updatedAt: now,
        };
      });

      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((d) =>
          d.id === databaseId ? { ...d, fields: existingFields } : d
        ),
        entities: [...prev.entities, ...newEntities],
        inbox: [
          {
            id: uid('inbox'),
            title: `CSV importado em ${db.name}`,
            description: `${newEntities.length} registros importados com sucesso.`,
            targetRoute: { page: 'database' as const, id: db.id, tab: 'fields' as const },
            read: false,
            createdAt: now,
          },
          ...prev.inbox,
        ].slice(0, 50),
      }));

      return newEntities.length;
    },
    [state, updateState]
  );

  const importWorkspace = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as WorkspaceState;
      if (!Array.isArray(parsed.spaces) || !Array.isArray(parsed.databases)) return false;
      const migrated: WorkspaceState = {
        ...parsed,
        whiteboards: Array.isArray(parsed.whiteboards) ? parsed.whiteboards : [],
      };
      setState(migrated);
      persistWorkspace(migrated, { forceFullRewrite: true }).catch(() => {});
      setRoute({ page: 'home' });
      return true;
    } catch {
      return false;
    }
  }, [persistWorkspace]);

  const resetWorkspace = useCallback(async () => {
    const fresh = await resetWorkspaceState();
    lastPersistedStateRef.current = fresh;
    setState(fresh);
    setSecondaryRoute(null);
    setRoute({ page: 'space', id: 'space-concurso', parentDocId: null });
  }, []);

  const clearWorkspace = useCallback(async () => {
    const empty = await clearWorkspaceState();
    lastPersistedStateRef.current = empty;
    setState(empty);
    setSecondaryRoute(null);
    setRoute({ page: 'home' });
  }, []);

  const createSpace = useCallback(
    (
      name: string,
      icon = '📁',
      color = '#C86D20',
      parentSpaceId: string | null = null
    ): Space => {
      const space: Space = {
        id: uid('space'),
        parentSpaceId: parentSpaceId ?? null,
        name: name.trim() || 'New Space',
        icon,
        color,
        createdAt: new Date().toISOString(),
      };
      updateState((prev) => ({ ...prev, spaces: [...prev.spaces, space] }));
      return space;
    },
    [updateState]
  );

  const renameSpace = useCallback(
    (spaceId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      updateState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((s) => (s.id === spaceId ? { ...s, name: clean } : s)),
      }));
    },
    [updateState]
  );

  const updateSpace = useCallback(
    (
      spaceId: string,
      patch: Partial<
        Pick<
          Space,
          | 'name'
          | 'icon'
          | 'color'
          | 'parentSpaceId'
          | 'coverUrl'
          | 'defaultViewMode'
          | 'defaultViewId'
          | 'cardPreview'
          | 'cardSize'
          | 'showPageIcon'
        >
      >
    ) => {
      updateState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((s) => (s.id === spaceId ? { ...s, ...patch } : s)),
      }));
    },
    [updateState]
  );

  const reorderSpaces = useCallback(
    (sourceSpaceId: string, targetSpaceId: string) => {
      if (sourceSpaceId === targetSpaceId) return;
      updateState((prev) => {
        const list = [...prev.spaces];
        const fromIdx = list.findIndex((s) => s.id === sourceSpaceId);
        const toIdx = list.findIndex((s) => s.id === targetSpaceId);
        if (fromIdx < 0 || toIdx < 0) return prev;
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        return { ...prev, spaces: list };
      });
    },
    [updateState]
  );

  const deleteSpace = useCallback(
    (spaceId: string) => {
      updateState((prev) => {
        // Collect spaceId and all nested descendant sub-spaces
        const toDelete = new Set<string>([spaceId]);
        let added = true;
        while (added) {
          added = false;
          for (const s of prev.spaces) {
            if (s.parentSpaceId && toDelete.has(s.parentSpaceId) && !toDelete.has(s.id)) {
              toDelete.add(s.id);
              added = true;
            }
          }
        }
        const dbIds = new Set(
          prev.databases.filter((d) => toDelete.has(d.spaceId)).map((d) => d.id)
        );
        return {
          ...prev,
          spaces: prev.spaces.filter((s) => !toDelete.has(s.id)),
          databases: prev.databases.filter((d) => !toDelete.has(d.spaceId)),
          entities: prev.entities.filter((e) => !dbIds.has(e.databaseId)),
          views: prev.views.filter((v) => !toDelete.has(v.spaceId) && !dbIds.has(v.databaseId)),
          documents: prev.documents.filter((doc) => !doc.spaceId || !toDelete.has(doc.spaceId)),
          whiteboards: prev.whiteboards.filter((wb) => !toDelete.has(wb.spaceId)),
        };
      });
      setRoute({ page: 'home' });
    },
    [updateState]
  );

  const installTemplate = useCallback(
    (templateId: TemplateId) => {
      const now = new Date().toISOString();
      const spaceId = uid('space');

      if (templateId === 'crm') {
        const dbCompanyId = uid('db');
        const dbDealId = uid('db');
        const fStage = uid('f');
        const fValue = uid('f');
        const fDealComp = uid('f');
        const fCompDeals = uid('f');
        const optLead = uid('opt');
        const optProp = uid('opt');
        const optWon = uid('opt');
        const viewId = uid('view');

        const comp1 = uid('ent');
        const deal1 = uid('ent');

        updateState((prev) => ({
          ...prev,
          spaces: [...prev.spaces, { id: spaceId, name: 'CRM & Vendas', icon: '💼', color: '#3B82F6', createdAt: now }],
          databases: [
            ...prev.databases,
            {
              id: dbCompanyId,
              spaceId,
              name: 'Empresa',
              icon: 'database',
              color: '#3B82F6',
              createdAt: now,
              fields: [
                { id: uid('f'), name: 'Site', type: 'url' },
                { id: fCompDeals, name: 'Negócios', type: 'relation', targetDatabaseId: dbDealId, reverseFieldId: fDealComp },
                { id: uid('f'), name: 'Qtd. Negócios', type: 'formula', formulaExpression: 'count(Negócios)' },
              ],
              automations: [],
              buttons: [],
            },
            {
              id: dbDealId,
              spaceId,
              name: 'Negócio',
              icon: 'database',
              color: '#10B981',
              createdAt: now,
              fields: [
                {
                  id: fStage,
                  name: 'Etapa',
                  type: 'select',
                  options: [
                    { id: optLead, label: 'Lead', color: '#94A3B8' },
                    { id: optProp, label: 'Proposta', color: '#F59E0B' },
                    { id: optWon, label: 'Ganho', color: '#10B981' },
                  ],
                },
                { id: fValue, name: 'Valor (R$)', type: 'number' },
                { id: fDealComp, name: 'Empresa', type: 'relation', targetDatabaseId: dbCompanyId, reverseFieldId: fCompDeals },
              ],
              automations: [],
              buttons: [],
            },
          ],
          entities: [
            ...prev.entities,
            { id: comp1, databaseId: dbCompanyId, name: 'Acme Tech', values: { [fCompDeals]: [deal1] }, content: '<p>Cliente potencial de alto valor.</p>', createdAt: now, updatedAt: now },
            { id: deal1, databaseId: dbDealId, name: 'Plano Enterprise Anual', values: { [fStage]: optProp, [fValue]: 24000, [fDealComp]: [comp1] }, content: '<p>Negociação em fase de proposta comercial.</p>', createdAt: now, updatedAt: now },
          ],
          views: [
            ...prev.views,
            { id: viewId, spaceId, databaseId: dbDealId, name: 'Pipeline de Vendas', type: 'board', groupByFieldId: fStage, createdAt: now },
            { id: uid('view'), spaceId, databaseId: dbDealId, name: 'Formulário de Lead', type: 'form', createdAt: now },
          ],
        }));
        setRoute({ page: 'view', id: viewId });
      } else if (templateId === 'product') {
        const dbFeatId = uid('db');
        const fStatus = uid('f');
        const fImpact = uid('f');
        const fEffort = uid('f');
        const optIdea = uid('opt');
        const optBuild = uid('opt');
        const optShip = uid('opt');
        const viewId = uid('view');

        updateState((prev) => ({
          ...prev,
          spaces: [...prev.spaces, { id: spaceId, name: 'Product Roadmap', icon: '🗺️', color: '#8B5CF6', createdAt: now }],
          databases: [
            ...prev.databases,
            {
              id: dbFeatId,
              spaceId,
              name: 'Feature',
              icon: 'database',
              color: '#8B5CF6',
              createdAt: now,
              fields: [
                {
                  id: fStatus,
                  name: 'Status',
                  type: 'select',
                  options: [
                    { id: optIdea, label: 'Ideia', color: '#94A3B8' },
                    { id: optBuild, label: 'Construindo', color: '#F59E0B' },
                    { id: optShip, label: 'Lançado', color: '#10B981' },
                  ],
                },
                { id: fImpact, name: 'Impacto', type: 'number' },
                { id: fEffort, name: 'Esforço', type: 'number' },
                { id: uid('f'), name: 'Score (Fórmula)', type: 'formula', formulaExpression: 'Impacto / Esforço' },
              ],
              automations: [],
              buttons: [],
            },
          ],
          entities: [
            ...prev.entities,
            { id: uid('ent'), databaseId: dbFeatId, name: 'Modo Offline Completo', values: { [fStatus]: optShip, [fImpact]: 10, [fEffort]: 2 }, content: '<p>Persistência local em IndexedDB.</p>', createdAt: now, updatedAt: now },
            { id: uid('ent'), databaseId: dbFeatId, name: 'Sincronização P2P', values: { [fStatus]: optIdea, [fImpact]: 9, [fEffort]: 5 }, content: '<p>Sincronizar dispositivos na rede local.</p>', createdAt: now, updatedAt: now },
          ],
          views: [
            ...prev.views,
            { id: viewId, spaceId, databaseId: dbFeatId, name: 'Roadmap Board', type: 'board', groupByFieldId: fStatus, createdAt: now },
            { id: uid('view'), spaceId, databaseId: dbFeatId, name: 'Priorização', type: 'table', createdAt: now },
          ],
        }));
        setRoute({ page: 'view', id: viewId });
      } else if (templateId === 'study') {
        const dbSubjId = uid('db');
        const fDate = uid('f');
        const fDone = uid('f');
        const viewId = uid('view');
        updateState((prev) => ({
          ...prev,
          spaces: [...prev.spaces, { id: spaceId, name: 'Study Hub', icon: '🎓', color: '#10B981', createdAt: now }],
          databases: [
            ...prev.databases,
            {
              id: dbSubjId,
              spaceId,
              name: 'Tópico de Estudo',
              icon: 'database',
              color: '#10B981',
              createdAt: now,
              fields: [
                { id: fDate, name: 'Revisão', type: 'date' },
                { id: fDone, name: 'Dominado', type: 'checkbox' },
                { id: uid('f'), name: 'Status Revisão', type: 'formula', formulaExpression: 'daysUntil(Revisão)' },
              ],
              automations: [],
              buttons: [],
            },
          ],
          entities: [
            ...prev.entities,
            { id: uid('ent'), databaseId: dbSubjId, name: 'Estruturas de Dados & Grafos', values: { [fDate]: now.slice(0, 10), [fDone]: false }, content: '<p>Revisar BFS, DFS e Dijkstra.</p>', createdAt: now, updatedAt: now },
          ],
          views: [
            ...prev.views,
            { id: viewId, spaceId, databaseId: dbSubjId, name: 'Calendário de Revisões', type: 'calendar', dateFieldId: fDate, createdAt: now },
          ],
        }));
        setRoute({ page: 'view', id: viewId });
      } else {
        // second-brain
        const docId = uid('doc');
        const wbId = uid('wb');
        updateState((prev) => ({
          ...prev,
          spaces: [...prev.spaces, { id: spaceId, name: 'Second Brain (Zettelkasten)', icon: '🧠', color: '#EC4899', createdAt: now }],
          documents: [
            ...prev.documents,
            {
              id: docId,
              spaceId,
              title: 'MOC — Mapa de Conteúdo',
              icon: '🧠',
              isPrivate: false,
              createdAt: now,
              updatedAt: now,
              content: '<h2>Mapa Central de Ideias</h2><p>Conecte suas notas permanentes usando <code>[[Nome da Nota]]</code> e visualize tudo no <strong>Grafo de Conhecimento</strong>.</p>',
            },
          ],
          whiteboards: [
            ...prev.whiteboards,
            {
              id: wbId,
              spaceId,
              name: 'Mapa Mental',
              icon: '🎨',
              createdAt: now,
              updatedAt: now,
              nodes: [
                { id: uid('wn'), type: 'card', x: 140, y: 120, width: 220, height: 110, text: '🧠 Segundo Cérebro\nConecte notas com [[Wiki-links]]', color: '#FCE7F3' },
              ],
              edges: [],
            },
          ],
        }));
        setRoute({ page: 'document', id: docId });
      }
    },
    [updateState]
  );

  const createUserTemplate = useCallback(
    (tpl: Omit<UserTemplate, 'id' | 'createdAt' | 'updatedAt'>): UserTemplate => {
      const now = new Date().toISOString();
      const created: UserTemplate = {
        ...tpl,
        id: uid('utpl'),
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => ({
        ...prev,
        customTemplates: [...(prev.customTemplates ?? []), created],
      }));
      return created;
    },
    [updateState]
  );

  const updateUserTemplate = useCallback(
    (id: string, patch: Partial<Omit<UserTemplate, 'id' | 'createdAt'>>) => {
      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        customTemplates: (prev.customTemplates ?? []).map((t) =>
          t.id === id ? { ...t, ...patch, updatedAt: now } : t
        ),
      }));
    },
    [updateState]
  );

  const deleteUserTemplate = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        customTemplates: (prev.customTemplates ?? []).filter((t) => t.id !== id),
      }));
    },
    [updateState]
  );

  const applyUserTemplate = useCallback(
    (templateId: string, spaceId: string | null): DocumentItem | null => {
      if (!state) return null;
      const tpl = (state.customTemplates ?? []).find((t) => t.id === templateId);
      if (!tpl) return null;
      const now = new Date().toISOString();
      const doc: DocumentItem = {
        id: uid('doc'),
        spaceId,
        title: tpl.name,
        icon: tpl.icon || '📄',
        content: tpl.content || '<p></p>',
        isPrivate: spaceId === null,
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => ({
        ...prev,
        documents: [...prev.documents, doc],
      }));
      setRoute({ page: 'document', id: doc.id });
      return doc;
    },
    [state, updateState]
  );

  const createDocument = useCallback(
    (spaceId: string | null, title = 'New document', icon = '📄', parentId: string | null = null): DocumentItem => {
      const now = new Date().toISOString();
      const docId = uid('doc');

      const buildInheritedProps = (prev: WorkspaceState): DocProperty[] => {
        const result: DocProperty[] = [];
        const seenNames = new Set<string>();
        const pushFrom = (props: DocProperty[] | undefined, sourceLabel: string) => {
          if (!props || props.length === 0) return;
          for (const p of props) {
            const key = p.name.trim().toLowerCase();
            if (!key || seenNames.has(key)) continue;
            seenNames.add(key);
            result.push({
              id: uid('dprop'),
              name: p.name,
              type: p.type,
              value: p.type === 'multi-select' ? [] : p.type === 'checkbox' ? false : null,
              options: p.options ? p.options.map((o) => ({ ...o })) : undefined,
              inheritedFrom: p.inheritedFrom ?? sourceLabel,
            });
          }
        };

        // 1. Inherit from parent document if present
        if (parentId) {
          const parentDoc = prev.documents.find((d) => d.id === parentId && !d.deletedAt);
          if (parentDoc) {
            pushFrom(parentDoc.properties, parentDoc.title || 'Página pai');
          }
        }

        // 2. Walk up Space ancestry (closest Space first, then parent Spaces)
        if (spaceId) {
          let cur = prev.spaces.find((s) => s.id === spaceId);
          const guard = new Set<string>();
          while (cur && !guard.has(cur.id)) {
            guard.add(cur.id);
            pushFrom(cur.defaultProperties, cur.name);
            cur = cur.parentSpaceId
              ? prev.spaces.find((s) => s.id === cur!.parentSpaceId)
              : undefined;
          }
        }

        return result;
      };

      const doc: DocumentItem = {
        id: docId,
        spaceId,
        parentId,
        title,
        icon,
        content: '<p></p>',
        isPrivate: spaceId === null,
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => {
        const inherited = buildInheritedProps(prev);
        const finalDoc: DocumentItem =
          inherited.length > 0 ? { ...doc, properties: inherited } : doc;
        return {
          ...prev,
          documents: [...prev.documents, finalDoc],
          inbox: [
            {
              id: uid('inbox'),
              title: `Documento criado: ${title}`,
              description: spaceId
                ? 'Adicionado ao Space do workspace.'
                : 'Adicionado aos seus documentos privados.',
              targetRoute: { page: 'document' as const, id: finalDoc.id },
              read: true,
              createdAt: now,
            },
            ...prev.inbox,
          ].slice(0, 50),
        };
      });
      setRoute({ page: 'document', id: doc.id });
      return doc;
    },
    [updateState]
  );

  const moveDocument = useCallback(
    (docId: string, targetSpaceId: string | null, targetParentId: string | null) => {
      if (docId === targetParentId) return;
      updateState((prev) => {
        // Prevent nesting a parent inside its own descendant
        let cursor = targetParentId;
        while (cursor) {
          if (cursor === docId) return prev;
          cursor = prev.documents.find((d) => d.id === cursor)?.parentId ?? null;
        }
        const now = new Date().toISOString();
        return {
          ...prev,
          documents: prev.documents.map((d) =>
            d.id === docId
              ? {
                  ...d,
                  spaceId: targetSpaceId,
                  parentId: targetParentId,
                  isPrivate: targetSpaceId === null,
                  updatedAt: now,
                }
              : d
          ),
        };
      });
    },
    [updateState]
  );

  const duplicateDocument = useCallback(
    (docId: string): DocumentItem | null => {
      if (!state) return null;
      const orig = state.documents.find((d) => d.id === docId);
      if (!orig) return null;
      const now = new Date().toISOString();
      const copy: DocumentItem = {
        ...orig,
        id: uid('doc'),
        title: `${orig.title} (copy)`,
        createdAt: now,
        updatedAt: now,
        deletedAt: undefined,
      };
      updateState((prev) => ({ ...prev, documents: [...prev.documents, copy] }));
      setRoute({ page: 'document', id: copy.id });
      return copy;
    },
    [state, updateState]
  );

  const copyDocumentToPrivate = useCallback(
    (docId: string): DocumentItem | null => {
      if (!state) return null;
      const orig = state.documents.find((d) => d.id === docId);
      if (!orig) return null;
      const now = new Date().toISOString();
      const copy: DocumentItem = {
        ...orig,
        id: uid('doc'),
        spaceId: null,
        parentId: null,
        isPrivate: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: undefined,
      };
      updateState((prev) => ({ ...prev, documents: [...prev.documents, copy] }));
      setRoute({ page: 'document', id: copy.id });
      return copy;
    },
    [state, updateState]
  );

  const importMarkdownDocument = useCallback(
    (spaceId: string | null, filename: string, mdContent: string): DocumentItem => {
      const now = new Date().toISOString();
      const title = filename.replace(/\.md$/i, '') || 'Imported Note';
      const doc: DocumentItem = {
        id: uid('doc'),
        spaceId,
        title,
        icon: '📝',
        content: markdownToHtml(mdContent),
        isPrivate: spaceId === null,
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => ({
        ...prev,
        documents: [...prev.documents, doc],
      }));
      setRoute({ page: 'document', id: doc.id });
      return doc;
    },
    [updateState]
  );

  const openOrCreateDailyNote = useCallback(() => {
    if (!state) return;
    const today = new Date().toISOString().slice(0, 10);
    const existing = state.documents.find((d) => !d.deletedAt && d.isDailyNote && d.dailyDate === today);
    if (existing) {
      setRoute({ page: 'document', id: existing.id });
      return;
    }
    const now = new Date().toISOString();
    const formatted = new Date().toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const doc: DocumentItem = {
      id: uid('doc'),
      spaceId: null,
      title: `Daily — ${today}`,
      icon: '📅',
      isPrivate: true,
      isDailyNote: true,
      dailyDate: today,
      createdAt: now,
      updatedAt: now,
      content: `<h2>📅 ${formatted}</h2><h3>🎯 Prioridades de Hoje</h3><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Definir foco principal do dia</p></div></li></ul><h3>📝 Notas & Reflexões</h3><p>Use <code>[[</code> para conectar tarefas ou documentos de hoje.</p>`,
    };
    updateState((prev) => ({
      ...prev,
      documents: [...prev.documents, doc],
    }));
    setRoute({ page: 'document', id: doc.id });
  }, [state, updateState]);

  const updateDocument = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          DocumentItem,
          | 'title'
          | 'icon'
          | 'coverUrl'
          | 'properties'
          | 'childViewMode'
          | 'cardPreview'
          | 'cardSize'
          | 'content'
          | 'mermaidCode'
        >
      >
    ) => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const isContentEdit =
        patch.title !== undefined ||
        patch.content !== undefined ||
        patch.properties !== undefined;

      updateState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => {
          if (d.id !== id) return d;
          const nextDoc: DocumentItem = { ...d, ...patch, updatedAt: now };
          if (!isContentEdit) return nextDoc;

          let versions: DocumentVersion[] = [...(d.versions ?? [])];

          // If editing on a new day, preserve the previous day's state before overwriting
          const prevDate = (d.updatedAt || d.createdAt || now).slice(0, 10);
          if (prevDate !== today && !versions.some((v) => v.date === prevDate && !v.manual)) {
            versions.unshift({
              id: uid('ver'),
              date: prevDate,
              savedAt: d.updatedAt || now,
              title: d.title,
              content: d.content,
              properties: d.properties ? d.properties.map((p) => ({ ...p })) : undefined,
            });
          }

          // Upsert today's daily snapshot
          const todayIdx = versions.findIndex((v) => v.date === today && !v.manual);
          const todaySnap: DocumentVersion = {
            id: todayIdx >= 0 ? versions[todayIdx].id : uid('ver'),
            date: today,
            savedAt: now,
            title: nextDoc.title,
            content: nextDoc.content,
            properties: nextDoc.properties ? nextDoc.properties.map((p) => ({ ...p })) : undefined,
          };
          if (todayIdx >= 0) {
            versions[todayIdx] = todaySnap;
          } else {
            versions.unshift(todaySnap);
          }

          versions = versions
            .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
            .slice(0, 15);

          return { ...nextDoc, versions };
        }),
      }));
    },
    [updateState]
  );

  const saveDocumentVersion = useCallback(
    (docId: string, label?: string) => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      updateState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => {
          if (d.id !== docId) return d;
          const snap: DocumentVersion = {
            id: uid('ver'),
            date: today,
            savedAt: now,
            title: d.title,
            content: d.content,
            properties: d.properties ? d.properties.map((p) => ({ ...p })) : undefined,
            manual: true,
            label: label?.trim() || 'Ponto de restauração',
          };
          const versions = [snap, ...(d.versions ?? [])].slice(0, 15);
          return { ...d, versions };
        }),
      }));
    },
    [updateState]
  );

  const restoreDocumentVersion = useCallback(
    (docId: string, versionId: string) => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      updateState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => {
          if (d.id !== docId) return d;
          const target = (d.versions ?? []).find((v) => v.id === versionId);
          if (!target) return d;
          // Save automatic safety backup of current state before reverting
          const backupSnap: DocumentVersion = {
            id: uid('ver'),
            date: today,
            savedAt: now,
            title: d.title,
            content: d.content,
            properties: d.properties ? d.properties.map((p) => ({ ...p })) : undefined,
            manual: true,
            label: 'Backup antes de restaurar',
          };
          const versions = [backupSnap, ...(d.versions ?? [])].slice(0, 15);
          return {
            ...d,
            title: target.title,
            content: target.content,
            properties: target.properties
              ? target.properties.map((p) => ({ ...p }))
              : d.properties,
            updatedAt: now,
            versions,
          };
        }),
      }));
    },
    [updateState]
  );

  const deleteDocument = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => (d.id === id ? { ...d, deletedAt: now } : d)),
        favorites: prev.favorites.filter((f) => !(f.kind === 'document' && f.id === id)),
      }));
      setRoute({ page: 'home' });
    },
    [updateState]
  );

  const restoreDocument = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => (d.id === id ? { ...d, deletedAt: undefined } : d)),
      }));
    },
    [updateState]
  );

  const purgeDocument = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        documents: prev.documents.filter((d) => d.id !== id),
      }));
    },
    [updateState]
  );

  const createDatabase = useCallback(
    (spaceId: string, name: string, color = '#6366F1'): Database => {
      const now = new Date().toISOString();
      const db: Database = {
        id: uid('db'),
        spaceId,
        name: name.trim() || 'New Database',
        icon: 'database',
        color,
        createdAt: now,
        fields: [
          {
            id: uid('f'),
            name: 'Status',
            type: 'select',
            options: [
              { id: uid('opt'), label: 'Novo', color: '#94A3B8' },
              { id: uid('opt'), label: 'Em andamento', color: '#D97706' },
              { id: uid('opt'), label: 'Concluído', color: '#10B981' },
            ],
          },
        ],
        automations: [],
        buttons: [],
      };
      const defaultView: DatabaseView = {
        id: uid('view'),
        spaceId,
        databaseId: db.id,
        name: `All ${db.name}s`,
        type: 'table',
        createdAt: now,
      };
      updateState((prev) => ({
        ...prev,
        databases: [...prev.databases, db],
        views: [...prev.views, defaultView],
      }));
      setRoute({ page: 'database', id: db.id, tab: 'fields' });
      return db;
    },
    [updateState]
  );

  const updateDatabase = useCallback(
    (id: string, patch: Partial<Pick<Database, 'name' | 'color' | 'icon'>>) => {
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      }));
    },
    [updateState]
  );

  const deleteDatabase = useCallback(
    (id: string) => {
      updateState((prev) => {
        const removedEntityIds = new Set(
          prev.entities.filter((e) => e.databaseId === id).map((e) => e.id)
        );
        const removedRelationFieldIds = new Set<string>();
        const nextDatabases = prev.databases
          .filter((d) => d.id !== id)
          .map((d) => {
            const hasBrokenRel = d.fields.some(
              (f) => f.type === 'relation' && f.targetDatabaseId === id
            );
            if (!hasBrokenRel) return d;
            for (const f of d.fields) {
              if (f.type === 'relation' && f.targetDatabaseId === id) {
                removedRelationFieldIds.add(f.id);
              }
            }
            return {
              ...d,
              fields: d.fields.filter(
                (f) => !(f.type === 'relation' && f.targetDatabaseId === id)
              ),
            };
          });

        const nextEntities = prev.entities
          .filter((e) => e.databaseId !== id)
          .map((e) => {
            let changed = false;
            const nextValues = { ...e.values };
            for (const fId of removedRelationFieldIds) {
              if (fId in nextValues) {
                delete nextValues[fId];
                changed = true;
              }
            }
            if (removedEntityIds.size > 0) {
              for (const [k, v] of Object.entries(nextValues)) {
                if (Array.isArray(v) && v.some((refId) => removedEntityIds.has(refId))) {
                  nextValues[k] = v.filter((refId) => !removedEntityIds.has(refId));
                  changed = true;
                }
              }
            }
            return changed ? { ...e, values: nextValues } : e;
          });

        const nextWhiteboards =
          removedEntityIds.size === 0
            ? prev.whiteboards
            : prev.whiteboards.map((wb) => {
                const removedNodeIds = new Set(
                  wb.nodes
                    .filter((n) => n.entityId && removedEntityIds.has(n.entityId))
                    .map((n) => n.id)
                );
                if (removedNodeIds.size === 0) return wb;
                return {
                  ...wb,
                  nodes: wb.nodes.filter((n) => !removedNodeIds.has(n.id)),
                  edges: wb.edges.filter(
                    (edge) =>
                      !removedNodeIds.has(edge.fromNodeId) && !removedNodeIds.has(edge.toNodeId)
                  ),
                };
              });

        return {
          ...prev,
          databases: nextDatabases,
          entities: nextEntities,
          views: prev.views.filter((v) => v.databaseId !== id),
          whiteboards: nextWhiteboards,
          favorites: prev.favorites.filter(
            (f) =>
              !(f.kind === 'database' && f.id === id) &&
              !(f.kind === 'entity' && removedEntityIds.has(f.id))
          ),
        };
      });
      setRoute({ page: 'home' });
    },
    [updateState]
  );

  const addField = useCallback(
    (databaseId: string, fieldInput: Omit<FieldDefinition, 'id'>): FieldDefinition => {
      const field: FieldDefinition = {
        ...fieldInput,
        id: uid('f'),
      };
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) =>
          db.id === databaseId ? { ...db, fields: [...db.fields, field] } : db
        ),
      }));
      return field;
    },
    [updateState]
  );

  const updateField = useCallback(
    (databaseId: string, fieldId: string, patch: Partial<FieldDefinition>) => {
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) =>
          db.id === databaseId
            ? {
                ...db,
                fields: db.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)),
              }
            : db
        ),
      }));
    },
    [updateState]
  );

  const deleteField = useCallback(
    (databaseId: string, fieldId: string) => {
      updateState((prev) => {
        const sourceDb = prev.databases.find((d) => d.id === databaseId);
        const field = sourceDb?.fields.find((f) => f.id === fieldId);
        return {
          ...prev,
          databases: prev.databases.map((db) => {
            if (db.id === databaseId) {
              return { ...db, fields: db.fields.filter((f) => f.id !== fieldId) };
            }
            if (field?.type === 'relation' && field.targetDatabaseId === db.id && field.reverseFieldId) {
              return { ...db, fields: db.fields.filter((f) => f.id !== field.reverseFieldId) };
            }
            return db;
          }),
        };
      });
    },
    [updateState]
  );

  const addRelation = useCallback(
    (sourceDbId: string, targetDbId: string, sourceFieldName: string, targetFieldName: string) => {
      const sourceFieldId = uid('f');
      const targetFieldId = uid('f');
      const isSelf = sourceDbId === targetDbId;
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) => {
          if (isSelf && db.id === sourceDbId) {
            return {
              ...db,
              fields: [
                ...db.fields,
                {
                  id: sourceFieldId,
                  name: sourceFieldName,
                  type: 'relation',
                  targetDatabaseId: targetDbId,
                },
              ],
            };
          }
          if (db.id === sourceDbId) {
            return {
              ...db,
              fields: [
                ...db.fields,
                {
                  id: sourceFieldId,
                  name: sourceFieldName,
                  type: 'relation',
                  targetDatabaseId: targetDbId,
                  reverseFieldId: targetFieldId,
                },
              ],
            };
          }
          if (db.id === targetDbId) {
            return {
              ...db,
              fields: [
                ...db.fields,
                {
                  id: targetFieldId,
                  name: targetFieldName,
                  type: 'relation',
                  targetDatabaseId: sourceDbId,
                  reverseFieldId: sourceFieldId,
                },
              ],
            };
          }
          return db;
        }),
      }));
    },
    [updateState]
  );

  const addAutomation = useCallback(
    (databaseId: string, rule: Omit<AutomationRule, 'id'>) => {
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) =>
          db.id === databaseId
            ? { ...db, automations: [...(db.automations ?? []), { ...rule, id: uid('auto') }] }
            : db
        ),
      }));
    },
    [updateState]
  );

  const toggleAutomation = useCallback(
    (databaseId: string, ruleId: string) => {
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) =>
          db.id === databaseId
            ? {
                ...db,
                automations: (db.automations ?? []).map((r) =>
                  r.id === ruleId ? { ...r, enabled: !r.enabled } : r
                ),
              }
            : db
        ),
      }));
    },
    [updateState]
  );

  const deleteAutomation = useCallback(
    (databaseId: string, ruleId: string) => {
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) =>
          db.id === databaseId
            ? { ...db, automations: (db.automations ?? []).filter((r) => r.id !== ruleId) }
            : db
        ),
      }));
    },
    [updateState]
  );

  const addButton = useCallback(
    (databaseId: string, button: Omit<ActionButton, 'id'>) => {
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) =>
          db.id === databaseId
            ? { ...db, buttons: [...(db.buttons ?? []), { ...button, id: uid('btn') }] }
            : db
        ),
      }));
    },
    [updateState]
  );

  const deleteButton = useCallback(
    (databaseId: string, buttonId: string) => {
      updateState((prev) => ({
        ...prev,
        databases: prev.databases.map((db) =>
          db.id === databaseId
            ? { ...db, buttons: (db.buttons ?? []).filter((b) => b.id !== buttonId) }
            : db
        ),
      }));
    },
    [updateState]
  );

  const createEntity = useCallback(
    (databaseId: string, name: string, initialValues: Record<string, FieldValue> = {}): Entity => {
      const now = new Date().toISOString();
      const baseEntity: Entity = {
        id: uid('ent'),
        databaseId,
        name: name.trim() || 'Untitled',
        values: initialValues,
        content: '<p></p>',
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => {
        const db = prev.databases.find((d) => d.id === databaseId);
        const { entity: finalEntity, newInbox } = db
          ? applyAutomations(prev, db, baseEntity, 'entity_created')
          : { entity: baseEntity, newInbox: [] };
        return {
          ...prev,
          entities: [...prev.entities, finalEntity],
          inbox: [
            ...newInbox,
            {
              id: uid('inbox'),
              title: `Novo registro: ${finalEntity.name}`,
              description: `Criado no banco ${db?.name ?? 'Database'}.`,
              targetRoute: { page: 'entity' as const, id: finalEntity.id },
              read: false,
              createdAt: now,
            },
            ...prev.inbox,
          ].slice(0, 50),
        };
      });
      return baseEntity;
    },
    [updateState]
  );

  const updateEntity = useCallback(
    (id: string, patch: Partial<Pick<Entity, 'name' | 'content' | 'icon' | 'coverUrl'>>) => {
      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        entities: prev.entities.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: now } : e)),
      }));
    },
    [updateState]
  );

  const setEntityFieldValue = useCallback(
    (entityId: string, fieldId: string, value: FieldValue) => {
      const now = new Date().toISOString();
      updateState((prev) => {
        const target = prev.entities.find((e) => e.id === entityId);
        if (!target) return prev;
        const db = prev.databases.find((d) => d.id === target.databaseId);
        const updatedBase: Entity = {
          ...target,
          values: { ...target.values, [fieldId]: value },
          updatedAt: now,
        };
        const { entity: finalEntity, newInbox } = db
          ? applyAutomations(prev, db, updatedBase, 'field_changed', fieldId, value)
          : { entity: updatedBase, newInbox: [] };

        return {
          ...prev,
          entities: prev.entities.map((e) => (e.id === entityId ? finalEntity : e)),
          inbox: newInbox.length ? [...newInbox, ...prev.inbox].slice(0, 50) : prev.inbox,
        };
      });
    },
    [updateState]
  );

  const runActionButton = useCallback(
    (entityId: string, button: ActionButton) => {
      const now = new Date().toISOString();
      updateState((prev) => {
        const ent = prev.entities.find((e) => e.id === entityId);
        if (!ent) return prev;
        const db = prev.databases.find((d) => d.id === ent.databaseId);

        if (button.actionType === 'duplicate') {
          const copy: Entity = {
            ...ent,
            id: uid('ent'),
            name: `${ent.name} (cópia)`,
            values: { ...ent.values },
            createdAt: now,
            updatedAt: now,
          };
          return {
            ...prev,
            entities: [...prev.entities, copy],
          };
        }

        if (button.actionType === 'set_field' && button.targetFieldId) {
          const field = db?.fields.find((f) => f.id === button.targetFieldId);
          const coerced = coerceRuleValue(button.targetValue, field?.type);
          const updatedBase: Entity = {
            ...ent,
            values: { ...ent.values, [button.targetFieldId]: coerced },
            updatedAt: now,
          };
          const { entity: finalEntity, newInbox } = db
            ? applyAutomations(prev, db, updatedBase, 'field_changed', button.targetFieldId, coerced)
            : { entity: updatedBase, newInbox: [] };
          return {
            ...prev,
            entities: prev.entities.map((e) => (e.id === entityId ? finalEntity : e)),
            inbox: newInbox.length ? [...newInbox, ...prev.inbox].slice(0, 50) : prev.inbox,
          };
        }

        if (button.actionType === 'notify_inbox') {
          return {
            ...prev,
            inbox: [
              {
                id: uid('inbox'),
                title: `${button.icon} ${button.name}: ${ent.name}`,
                description: button.message || `Botão acionado em ${ent.name}.`,
                targetRoute: { page: 'entity' as const, id: ent.id },
                read: false,
                createdAt: now,
              },
              ...prev.inbox,
            ].slice(0, 50),
          };
        }

        return prev;
      });
    },
    [updateState]
  );

  const toggleRelationLink = useCallback(
    (entityId: string, fieldId: string, targetEntityId: string) => {
      const now = new Date().toISOString();
      updateState((prev) => {
        const entity = prev.entities.find((e) => e.id === entityId);
        if (!entity) return prev;
        const db = prev.databases.find((d) => d.id === entity.databaseId);
        const field = db?.fields.find((f) => f.id === fieldId);
        if (!field || field.type !== 'relation') return prev;

        const currentLinks = Array.isArray(entity.values[fieldId]) ? (entity.values[fieldId] as string[]) : [];
        const exists = currentLinks.includes(targetEntityId);
        const nextLinks = exists
          ? currentLinks.filter((id) => id !== targetEntityId)
          : [...currentLinks, targetEntityId];

        return {
          ...prev,
          entities: prev.entities.map((e) => {
            if (e.id === entityId) {
              return { ...e, values: { ...e.values, [fieldId]: nextLinks }, updatedAt: now };
            }
            if (e.id === targetEntityId && field.reverseFieldId) {
              const revLinks = Array.isArray(e.values[field.reverseFieldId])
                ? (e.values[field.reverseFieldId] as string[])
                : [];
              const nextRev = exists
                ? revLinks.filter((id) => id !== entityId)
                : revLinks.includes(entityId)
                  ? revLinks
                  : [...revLinks, entityId];
              return {
                ...e,
                values: { ...e.values, [field.reverseFieldId]: nextRev },
                updatedAt: now,
              };
            }
            return e;
          }),
        };
      });
    },
    [updateState]
  );

  const stripEntityReferences = (
    prev: WorkspaceState,
    removedIds: Set<string>,
    entitiesAfterAction: Entity[]
  ): { entities: Entity[]; whiteboards: Whiteboard[] } => {
    if (removedIds.size === 0) {
      return { entities: entitiesAfterAction, whiteboards: prev.whiteboards };
    }
    const relationFieldsByDb = new Map<string, string[]>();
    for (const db of prev.databases) {
      const relIds = db.fields.filter((f) => f.type === 'relation').map((f) => f.id);
      if (relIds.length > 0) relationFieldsByDb.set(db.id, relIds);
    }

    const cleanedEntities = entitiesAfterAction.map((e) => {
      if (removedIds.has(e.id)) return e;
      const relFieldIds = relationFieldsByDb.get(e.databaseId);
      if (!relFieldIds) return e;
      let changed = false;
      let nextValues = e.values;
      for (const fId of relFieldIds) {
        const val = e.values[fId];
        if (Array.isArray(val) && val.some((refId) => removedIds.has(refId))) {
          if (!changed) {
            nextValues = { ...e.values };
            changed = true;
          }
          nextValues[fId] = val.filter((refId) => !removedIds.has(refId));
        }
      }
      return changed ? { ...e, values: nextValues } : e;
    });

    const cleanedWhiteboards = prev.whiteboards.map((wb) => {
      const removedNodeIds = new Set(
        wb.nodes.filter((n) => n.entityId && removedIds.has(n.entityId)).map((n) => n.id)
      );
      if (removedNodeIds.size === 0) return wb;
      return {
        ...wb,
        nodes: wb.nodes.filter((n) => !removedNodeIds.has(n.id)),
        edges: wb.edges.filter(
          (edge) => !removedNodeIds.has(edge.fromNodeId) && !removedNodeIds.has(edge.toNodeId)
        ),
      };
    });

    return { entities: cleanedEntities, whiteboards: cleanedWhiteboards };
  };

  const deleteEntity = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      updateState((prev) => {
        const marked = prev.entities.map((e) => (e.id === id ? { ...e, deletedAt: now } : e));
        const { entities, whiteboards } = stripEntityReferences(prev, new Set([id]), marked);
        return {
          ...prev,
          entities,
          whiteboards,
          favorites: prev.favorites.filter((f) => !(f.kind === 'entity' && f.id === id)),
        };
      });
    },
    [updateState]
  );

  const restoreEntity = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        entities: prev.entities.map((e) => (e.id === id ? { ...e, deletedAt: undefined } : e)),
      }));
    },
    [updateState]
  );

  const purgeEntity = useCallback(
    (id: string) => {
      updateState((prev) => {
        const remaining = prev.entities.filter((e) => e.id !== id);
        const { entities, whiteboards } = stripEntityReferences(prev, new Set([id]), remaining);
        return {
          ...prev,
          entities,
          whiteboards,
          favorites: prev.favorites.filter((f) => !(f.kind === 'entity' && f.id === id)),
        };
      });
    },
    [updateState]
  );

  const emptyTrash = useCallback(() => {
    updateState((prev) => {
      const purgedEntityIds = new Set(
        prev.entities.filter((e) => Boolean(e.deletedAt)).map((e) => e.id)
      );
      const remainingEntities = prev.entities.filter((e) => !e.deletedAt);
      const { entities, whiteboards } = stripEntityReferences(
        prev,
        purgedEntityIds,
        remainingEntities
      );
      return {
        ...prev,
        documents: prev.documents.filter((d) => !d.deletedAt),
        entities,
        whiteboards,
      };
    });
  }, [updateState]);

  const createView = useCallback(
    (spaceId: string, databaseId: string, name: string, type: ViewType, groupByFieldId?: string): DatabaseView => {
      const view: DatabaseView = {
        id: uid('view'),
        spaceId,
        databaseId,
        name: name.trim() || 'New View',
        type,
        groupByFieldId,
        createdAt: new Date().toISOString(),
      };
      updateState((prev) => ({ ...prev, views: [...prev.views, view] }));
      setRoute({ page: 'view', id: view.id });
      return view;
    },
    [updateState]
  );

  const updateView = useCallback(
    (id: string, patch: Partial<DatabaseView>) => {
      updateState((prev) => ({
        ...prev,
        views: prev.views.map((v) => (v.id === id ? { ...v, ...patch } : v)),
      }));
    },
    [updateState]
  );

  const moveViewToSpace = useCallback(
    (viewId: string, targetSpaceId: string) => {
      updateState((prev) => ({
        ...prev,
        views: prev.views.map((v) => (v.id === viewId ? { ...v, spaceId: targetSpaceId } : v)),
      }));
    },
    [updateState]
  );

  const duplicateView = useCallback(
    (viewId: string): DatabaseView | null => {
      if (!state) return null;
      const orig = state.views.find((v) => v.id === viewId);
      if (!orig) return null;
      const copy: DatabaseView = {
        ...orig,
        id: uid('view'),
        name: `${orig.name} (copy)`,
        createdAt: new Date().toISOString(),
      };
      updateState((prev) => ({ ...prev, views: [...prev.views, copy] }));
      setRoute({ page: 'view', id: copy.id });
      return copy;
    },
    [state, updateState]
  );

  const deleteView = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        views: prev.views.filter((v) => v.id !== id),
        favorites: prev.favorites.filter((f) => !(f.kind === 'view' && f.id === id)),
      }));
      setRoute({ page: 'home' });
    },
    [updateState]
  );

  const createWhiteboard = useCallback(
    (spaceId: string, name = 'New Whiteboard'): Whiteboard => {
      const now = new Date().toISOString();
      const wb: Whiteboard = {
        id: uid('wb'),
        spaceId,
        name,
        icon: '🎨',
        nodes: [
          {
            id: uid('wn'),
            type: 'sticky',
            x: 120,
            y: 120,
            width: 210,
            height: 120,
            text: '💡 Arraste este bloco ou adicione novos cartões acima!',
            color: '#FEF3C7',
          },
        ],
        edges: [],
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => ({ ...prev, whiteboards: [...prev.whiteboards, wb] }));
      setRoute({ page: 'whiteboard', id: wb.id });
      return wb;
    },
    [updateState]
  );

  const updateWhiteboard = useCallback(
    (id: string, patch: Partial<Whiteboard>) => {
      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        whiteboards: prev.whiteboards.map((w) => (w.id === id ? { ...w, ...patch, updatedAt: now } : w)),
      }));
    },
    [updateState]
  );

  const moveWhiteboardToSpace = useCallback(
    (wbId: string, targetSpaceId: string) => {
      updateState((prev) => ({
        ...prev,
        whiteboards: prev.whiteboards.map((w) =>
          w.id === wbId ? { ...w, spaceId: targetSpaceId } : w
        ),
      }));
    },
    [updateState]
  );

  const duplicateWhiteboard = useCallback(
    (wbId: string): Whiteboard | null => {
      if (!state) return null;
      const orig = state.whiteboards.find((w) => w.id === wbId);
      if (!orig) return null;
      const now = new Date().toISOString();
      const copy: Whiteboard = {
        ...orig,
        id: uid('wb'),
        name: `${orig.name} (copy)`,
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => ({ ...prev, whiteboards: [...prev.whiteboards, copy] }));
      setRoute({ page: 'whiteboard', id: copy.id });
      return copy;
    },
    [state, updateState]
  );

  const deleteWhiteboard = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        whiteboards: prev.whiteboards.filter((w) => w.id !== id),
        favorites: prev.favorites.filter((f) => !(f.kind === 'whiteboard' && f.id === id)),
      }));
      setRoute({ page: 'home' });
    },
    [updateState]
  );

  const isFavorite = useCallback(
    (ref: FavoriteRef) => {
      if (!state) return false;
      return state.favorites.some((f) => f.kind === ref.kind && f.id === ref.id);
    },
    [state]
  );

  const toggleFavorite = useCallback(
    (ref: FavoriteRef) => {
      updateState((prev) => {
        const exists = prev.favorites.some((f) => f.kind === ref.kind && f.id === ref.id);
        return {
          ...prev,
          favorites: exists
            ? prev.favorites.filter((f) => !(f.kind === ref.kind && f.id === ref.id))
            : [...prev.favorites, ref],
        };
      });
    },
    [updateState]
  );

  const markInboxRead = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        inbox: prev.inbox.map((item) => (item.id === id ? { ...item, read: true } : item)),
      }));
    },
    [updateState]
  );

  const markAllInboxRead = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((item) => ({ ...item, read: true })),
    }));
  }, [updateState]);

  const deleteInboxItem = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        inbox: prev.inbox.filter((item) => item.id !== id),
      }));
    },
    [updateState]
  );

  const addCommentThread = useCallback(
    (docKey: string, quote: string, firstText: string): InlineCommentThread => {
      const now = new Date().toISOString();
      const author = state?.workspaceName || 'Você';
      const initials = author
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('') || 'VC';
      const thread: InlineCommentThread = {
        id: uid('cmt'),
        docKey,
        quote: quote.trim().slice(0, 260) || 'Bloco comentado',
        resolved: false,
        replies: [
          {
            id: uid('rep'),
            author,
            initials,
            text: firstText.trim(),
            createdAt: now,
          },
        ],
        createdAt: now,
      };
      updateState((prev) => {
        const existing = prev.comments?.[docKey] ?? [];
        return {
          ...prev,
          comments: {
            ...(prev.comments ?? {}),
            [docKey]: [thread, ...existing],
          },
        };
      });
      return thread;
    },
    [state?.workspaceName, updateState]
  );

  const addCommentReply = useCallback(
    (docKey: string, threadId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      const author = state?.workspaceName || 'Você';
      const initials = author
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('') || 'VC';
      updateState((prev) => {
        const list = prev.comments?.[docKey] ?? [];
        return {
          ...prev,
          comments: {
            ...(prev.comments ?? {}),
            [docKey]: list.map((t) =>
              t.id === threadId
                ? {
                    ...t,
                    replies: [
                      ...t.replies,
                      { id: uid('rep'), author, initials, text: trimmed, createdAt: now },
                    ],
                  }
                : t
            ),
          },
        };
      });
    },
    [state?.workspaceName, updateState]
  );

  const toggleResolveCommentThread = useCallback(
    (docKey: string, threadId: string) => {
      updateState((prev) => {
        const list = prev.comments?.[docKey] ?? [];
        return {
          ...prev,
          comments: {
            ...(prev.comments ?? {}),
            [docKey]: list.map((t) =>
              t.id === threadId ? { ...t, resolved: !t.resolved } : t
            ),
          },
        };
      });
    },
    [updateState]
  );

  const deleteCommentThread = useCallback(
    (docKey: string, threadId: string) => {
      updateState((prev) => {
        const list = prev.comments?.[docKey] ?? [];
        return {
          ...prev,
          comments: {
            ...(prev.comments ?? {}),
            [docKey]: list.filter((t) => t.id !== threadId),
          },
        };
      });
    },
    [updateState]
  );

  const createInvestigationCase = useCallback(
    (title: string, code?: string): InvestigationCase => {
      const now = new Date().toISOString();
      const newCase: InvestigationCase = {
        id: uid('inv'),
        title: title.trim() || 'Novo Caso Investigativo',
        code: code?.trim() || `CASO-${String((stateRef.current?.investigations?.length ?? 0) + 1).padStart(3, '0')}`,
        status: 'Em andamento',
        summary: '',
        nodes: [],
        edges: [],
        timeline: [],
        evidences: [],
        hypotheses: [
          { id: uid('hyp'), title: 'H1 — Hipótese Principal' },
          { id: uid('hyp'), title: 'H2 — Hipótese Alternativa' },
        ],
        achMatrix: {},
        createdAt: now,
        updatedAt: now,
      };
      updateState((prev) => ({
        ...prev,
        investigations: [newCase, ...(prev.investigations ?? [])],
      }));
      return newCase;
    },
    [updateState]
  );

  const updateInvestigationCase = useCallback(
    (id: string, patch: Partial<InvestigationCase>) => {
      updateState((prev) => ({
        ...prev,
        investigations: (prev.investigations ?? []).map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
        ),
      }));
    },
    [updateState]
  );

  const deleteInvestigationCase = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        investigations: (prev.investigations ?? []).filter((c) => c.id !== id),
      }));
    },
    [updateState]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        state,
        loading,
        route,
        setRoute,
        secondaryRoute,
        setSecondaryRoute,
        openInSplit,
        searchOpen,
        setSearchOpen,
        setTheme,
        toggleTheme,
        setWorkspaceName,
        updateSettings,
        exportWorkspace,
        exportObsidianVault,
        importObsidianVault,
        importWorkspace,
        importCsvIntoDatabase,
        resetWorkspace,
        clearWorkspace,
        canUndo,
        canRedo,
        undo,
        redo,
        createSpace,
        renameSpace,
        updateSpace,
        reorderSpaces,
        deleteSpace,
        installTemplate,
        createUserTemplate,
        updateUserTemplate,
        deleteUserTemplate,
        applyUserTemplate,
        createDocument,
        moveDocument,
        duplicateDocument,
        copyDocumentToPrivate,
        importMarkdownDocument,
        openOrCreateDailyNote,
        updateDocument,
        deleteDocument,
        saveDocumentVersion,
        restoreDocumentVersion,
        restoreDocument,
        purgeDocument,
        createDatabase,
        updateDatabase,
        deleteDatabase,
        addField,
        updateField,
        deleteField,
        addRelation,
        addAutomation,
        toggleAutomation,
        deleteAutomation,
        addButton,
        deleteButton,
        runActionButton,
        createEntity,
        updateEntity,
        setEntityFieldValue,
        toggleRelationLink,
        deleteEntity,
        restoreEntity,
        purgeEntity,
        emptyTrash,
        createView,
        updateView,
        moveViewToSpace,
        duplicateView,
        deleteView,
        createWhiteboard,
        updateWhiteboard,
        moveWhiteboardToSpace,
        duplicateWhiteboard,
        deleteWhiteboard,
        isFavorite,
        toggleFavorite,
        markInboxRead,
        markAllInboxRead,
        deleteInboxItem,
        addCommentThread,
        addCommentReply,
        toggleResolveCommentThread,
        deleteCommentThread,
        createInvestigationCase,
        updateInvestigationCase,
        deleteInvestigationCase,
        loadError,
        retryLoad: loadInitial,
        syncStatus,
        syncVersion,
        lastSyncedAt,
        syncError,
        syncNow,
        listServerBackups,
        createServerBackup,
        restoreServerBackup,
        deleteServerBackup,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
