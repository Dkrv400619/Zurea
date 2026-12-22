import { create } from 'zustand';
import {
  Database,
  DatabaseView,
  DocumentItem,
  Entity,
  FieldValue,
  Space,
  ThemeMode,
  Whiteboard,
  WorkspaceSettings,
  WorkspaceState,
} from '../../types/workspace';
import {
  clearLocalEncryptedCache,
  clearWorkspaceState,
  loadWorkspaceState,
  resetWorkspaceState,
  saveWorkspaceState,
} from '../db';
import { uid } from '../../utils/id';
import {
  exportObsidianVaultZip,
  parseObsidianVaultFolder,
  parseObsidianVaultZip,
} from '../../utils/obsidianVault';
import {
  clampEditorFontSizePx,
  fontSizePxToLegacy,
  legacyFontSizeToPx,
  normalizeSurfaceTheme,
  normalizeUiDensity,
  resolveAppearance,
  resolveEditorSettings,
} from '../../utils/appearance';
import {
  applyTutorialSeedToWorkspace,
  removeTutorialItemsFromWorkspace,
  setTutorialsDismissedLocal,
  stripTutorialItemsForSync,
  TUTORIAL_SPACE_ID,
} from '../../core/tutorials/tutorialSeed';
import {
  exportFullAppBackupZip,
  FullBackupExportResult,
  parseAndRestoreFullBackupFile,
} from '../../utils/fullBackup';
import { flushPendingAttachments, listAllAttachmentBlobs } from '../attachmentsDb';
import { flushPendingDailyVersions } from '../historyDb';
import {
  loadWorkspaceFromDesktopMirror,
  mirrorWorkspaceToDesktop,
  saveSafetyBackup,
} from '../../core/storage/desktopMirror';
import { registerPendingFlush } from '../../core/storage/flushOnExit';
import {
  evaluateSyncHandshake,
  executeSyncResolution,
  getLastSyncedUserId,
  inspectWorkspaceContent,
  setLastSyncedUserId,
  SyncHandshakeDecision,
  SyncResolutionChoice,
} from '../../core/sync/syncHandshake';
import { httpRequest } from '../../core/http/httpClient';
import { toAppFailure } from '../../core/errors/AppFailure';
import { reportFailure } from '../../core/errors/globalErrorHandler';
import { registerWorkspaceSyncBridge } from './syncBridge';
import { hashToRoute, useNavigationStore } from './useNavigationStore';
import { useKnowledgeStore } from './useKnowledgeStore';
import { useDatabaseStore } from './useDatabaseStore';
import {
  applyVaultStateToWorkspace,
  sealWorkspaceForPersistence,
} from './useVaultStore';

export type SyncStatus = 'offline' | 'syncing' | 'synced' | 'error';

export interface ServerBackupItem {
  id: string;
  label: string;
  version: number;
  sizeBytes: number;
  createdAt: string;
}

export type TemplateId = 'crm' | 'product' | 'study' | 'second-brain';

export interface SyncAuthContext {
  userId: string | null;
  accessToken: string | null;
  refreshSession: () => Promise<string | null>;
}

// Module-level timers & mutable refs (kept outside React render cycle)
let saveTimer: number | null = null;
let syncTimer: number | null = null;
let lastPersistedState: WorkspaceState | null = null;
let syncInFlight = false;
let syncQueuedWhileInFlight = false;
let localMutationSeq = 0;
let hasPendingLocalChanges = false;
let pastStack: WorkspaceState[] = [];
let futureStack: WorkspaceState[] = [];
let lastSnapTime = 0;
let authCtx: SyncAuthContext = {
  userId: null,
  accessToken: null,
  refreshSession: async () => null,
};

export function setSyncAuthContext(next: SyncAuthContext): void {
  authCtx = next;
}

export function clearUndoRedoHistory(): void {
  pastStack = [];
  futureStack = [];
  useWorkspaceSyncStore.setState({ canUndo: false, canRedo: false });
}

export function assembleWorkspaceSnapshot(): WorkspaceState | null {
  const syncState = useWorkspaceSyncStore.getState();
  if (!syncState.initialized) return null;
  const knowledge = useKnowledgeStore.getState();
  const dbStore = useDatabaseStore.getState();
  return {
    workspaceName: syncState.workspaceName,
    theme: syncState.theme,
    settings: syncState.settings,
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
}

function hydrateAllStores(ws: WorkspaceState): void {
  useKnowledgeStore.getState().hydrateKnowledge({
    spaces: [...(ws.spaces ?? [])],
    documents: [...(ws.documents ?? [])],
    whiteboards: [...(ws.whiteboards ?? [])],
    comments: { ...(ws.comments ?? {}) },
    customTemplates: [...(ws.customTemplates ?? [])],
    favorites: [...(ws.favorites ?? [])],
    inbox: [...(ws.inbox ?? [])],
  });
  useDatabaseStore.getState().hydrateDatabase({
    databases: [...(ws.databases ?? [])],
    entities: [...(ws.entities ?? [])],
    views: [...(ws.views ?? [])],
    investigations: [...(ws.investigations ?? [])],
  });
  useWorkspaceSyncStore.setState({
    initialized: true,
    workspaceName: ws.workspaceName,
    theme: ws.theme,
    settings: ws.settings ? { ...ws.settings } : undefined,
  });
}

async function persistWorkspaceSnapshot(
  next: WorkspaceState,
  options?: { forceFullRewrite?: boolean }
): Promise<void> {
  const sealed = await sealWorkspaceForPersistence(next);
  const prev = options?.forceFullRewrite ? null : lastPersistedState;
  await saveWorkspaceState(sealed, {
    prevState: prev,
    forceFullRewrite: options?.forceFullRewrite,
  });
  lastPersistedState = sealed;
  // Atomic disk mirror on Tauri Desktop (no-op on Web/PWA/Android)
  void mirrorWorkspaceToDesktop(sealed);
}

async function flushPendingPersistNow(): Promise<void> {
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  const snap = assembleWorkspaceSnapshot();
  if (snap) {
    await persistWorkspaceSnapshot(snap);
  }
}

function schedulePersistAndSync(): void {
  localMutationSeq += 1;
  hasPendingLocalChanges = true;
  useWorkspaceSyncStore.setState({ hasPendingUpload: true });
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    const snap = assembleWorkspaceSnapshot();
    if (snap) {
      persistWorkspaceSnapshot(snap).catch(() => {});
    }
  }, 250);

  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    useWorkspaceSyncStore.getState().syncNow();
  }, 900);
}

export function clearWorkspaceSyncTimers(): void {
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (syncTimer) {
    window.clearTimeout(syncTimer);
    syncTimer = null;
  }
}

export interface WorkspaceSyncStoreState {
  initialized: boolean;
  loading: boolean;
  loadError: string | null;
  workspaceName: string;
  theme: ThemeMode;
  settings?: WorkspaceSettings;

  canUndo: boolean;
  canRedo: boolean;

  syncStatus: SyncStatus;
  syncVersion: number;
  lastSyncedAt: string | null;
  syncError: string | null;
  hasPendingUpload: boolean;
  syncToast: string | null;
  pendingHandshake: {
    decision: SyncHandshakeDecision;
    serverState: WorkspaceState;
    serverVersion: number;
    serverUpdatedAt: string | null;
  } | null;

  clearSyncToast: () => void;
  resolveSyncHandshake: (choice: SyncResolutionChoice) => Promise<void>;
  cancelSyncHandshake: () => void;
  restoreSafetySnapshot: (snapshotState: WorkspaceState) => Promise<void>;

  loadInitial: () => Promise<void>;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setWorkspaceName: (name: string) => void;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;

  undo: () => void;
  redo: () => void;

  // Cross-store operations
  duplicateSpace: (spaceId: string) => Space | null;
  deleteSpace: (spaceId: string) => void;
  installTemplate: (templateId: TemplateId) => void;

  // Export / Import / Reset
  exportWorkspace: () => void;
  exportFullBackup: () => Promise<FullBackupExportResult | null>;
  importFullBackup: (file: File) => Promise<{ attachmentsRestored: number }>;
  exportObsidianVault: () => Promise<void>;
  importObsidianVault: (
    input: File | FileList
  ) => Promise<{ spaces: number; documents: number; whiteboards: number }>;
  importWorkspace: (jsonText: string) => boolean;
  resetWorkspace: () => Promise<void>;
  clearWorkspace: () => Promise<void>;
  resetForLogout: () => Promise<void>;
  restoreTutorialWorkspace: () => void;
  removeTutorialWorkspace: () => void;
  applyOnboardingChoice: (mode: 'demo' | 'empty', includeTutorials: boolean) => Promise<void>;

  // Sync & Server Backups
  setOfflineStatus: () => void;
  applyRemoteWorkspace: (
    remoteState: WorkspaceState,
    version: number,
    updatedAt: string | null,
    options?: { forceFullRewrite?: boolean }
  ) => void;
  pullIfNewer: () => Promise<void>;
  syncNow: () => Promise<void>;
  pullAndSyncOnLogin: () => Promise<void>;
  listServerBackups: () => Promise<ServerBackupItem[]>;
  createServerBackup: (label?: string) => Promise<ServerBackupItem>;
  restoreServerBackup: (backupId: string) => Promise<string>;
  deleteServerBackup: (backupId: string) => Promise<void>;
}

export const useWorkspaceSyncStore = create<WorkspaceSyncStoreState>((set, get) => ({
  initialized: false,
  loading: false,
  loadError: null,
  workspaceName: 'Zurea',
  theme: 'light',
  settings: undefined,

  canUndo: false,
  canRedo: false,

  syncStatus: 'offline',
  syncVersion: 0,
  lastSyncedAt: null,
  syncError: null,
  hasPendingUpload: false,
  syncToast: null,
  pendingHandshake: null,

  clearSyncToast: () => set({ syncToast: null }),

  loadInitial: async () => {
    set({ loading: true, loadError: null });
    try {
      let loadedRaw = await loadWorkspaceState();
      // On Tauri Desktop: if IndexedDB opened without real user data, automatically recover from atomic local mirror
      if (!inspectWorkspaceContent(loadedRaw).hasRealData) {
        const mirrored = await loadWorkspaceFromDesktopMirror();
        if (mirrored && inspectWorkspaceContent(mirrored).hasRealData) {
          loadedRaw = mirrored;
        }
      }
      const loaded = await applyVaultStateToWorkspace(applyTutorialSeedToWorkspace(loadedRaw));
      lastPersistedState = loadedRaw;
      hydrateAllStores(loaded);
      // Persist restored tutorial sandbox cleanly to IndexedDB without triggering remote sync
      persistWorkspaceSnapshot(loaded).catch(() => {});
      set({ loading: false });

      const existingHashRoute =
        typeof window !== 'undefined' ? hashToRoute(window.location.hash) : null;
      if (!existingHashRoute) {
        if (!loaded.documents.some((d) => d.id === 'doc-getting-started' && !d.deletedAt)) {
          const firstDoc = loaded.documents.find((d) => !d.deletedAt);
          useNavigationStore
            .getState()
            .setRoute(firstDoc ? { page: 'document', id: firstDoc.id } : { page: 'home' });
        }
      }
    } catch (err) {
      const f = reportFailure(err, 'WorkspaceProvider.loadInitial', true);
      set({ loadError: f.userMessage, loading: false });
    }
  },

  setTheme: (theme) => {
    const normalized = normalizeSurfaceTheme(theme);
    set((s) => {
      const currentAp = resolveAppearance(s.theme, s.settings);
      return {
        theme: normalized,
        settings: {
          accentColor: s.settings?.accentColor ?? currentAp.accentColor,
          editorFontSize: s.settings?.editorFontSize ?? currentAp.fontSize,
          defaultWideDocs: s.settings?.defaultWideDocs ?? currentAp.pageWidth === 'full',
          ...s.settings,
          appearance: {
            ...currentAp,
            theme: normalized,
          },
        },
      };
    });
    schedulePersistAndSync();
  },

  toggleTheme: () => {
    const curr = normalizeSurfaceTheme(get().theme);
    const order: readonly import('../../types/workspace').SurfaceTheme[] = [
      'pure',
      'warm-paper',
      'graphite',
      'amoled',
    ];
    const idx = order.indexOf(curr);
    const next = order[(idx + 1) % order.length];
    get().setTheme(next);
  },

  setWorkspaceName: (workspaceName) => {
    set({ workspaceName });
    schedulePersistAndSync();
  },

  updateSettings: (patch) => {
    set((s) => {
      const currentAp = resolveAppearance(s.theme, s.settings);
      const currentEditor = resolveEditorSettings(s.settings);
      const nextEditor = {
        ...currentEditor,
        ...(patch.editor ?? {}),
        ...(patch.editor?.fontSizePx !== undefined
          ? { fontSizePx: clampEditorFontSizePx(patch.editor.fontSizePx, currentEditor.fontSizePx) }
          : patch.editorFontSize && !patch.editor
            ? { fontSizePx: legacyFontSizeToPx(patch.editorFontSize) }
            : patch.appearance?.fontSize && !patch.editor
              ? { fontSizePx: legacyFontSizeToPx(patch.appearance.fontSize) }
              : {}),
        ...(patch.appearance?.pageWidth && !patch.editor?.desktopWidth
          ? { desktopWidth: patch.appearance.pageWidth }
          : typeof patch.defaultWideDocs === 'boolean' && !patch.editor?.desktopWidth
            ? { desktopWidth: patch.defaultWideDocs ? ('full' as const) : ('standard' as const) }
            : {}),
      };

      const nextAppearance = patch.appearance
        ? {
            ...currentAp,
            ...patch.appearance,
            pageWidth: patch.editor?.desktopWidth ?? patch.appearance.pageWidth ?? currentAp.pageWidth,
            fontSize: patch.editor?.fontSizePx !== undefined
              ? fontSizePxToLegacy(nextEditor.fontSizePx)
              : (patch.appearance.fontSize ?? currentAp.fontSize),
          }
        : {
            ...currentAp,
            ...(patch.accentColor ? { accentColor: patch.accentColor } : {}),
            ...(patch.editor?.fontSizePx !== undefined
              ? { fontSize: fontSizePxToLegacy(nextEditor.fontSizePx) }
              : patch.editorFontSize
                ? { fontSize: patch.editorFontSize }
                : {}),
            ...(patch.uiDensity ? { uiDensity: normalizeUiDensity(patch.uiDensity) } : {}),
            ...(patch.fontFamily
              ? {
                  fontFamily:
                    patch.fontFamily === 'serif'
                      ? ('serif' as const)
                      : patch.fontFamily === 'mono'
                        ? ('mono' as const)
                        : ('sans' as const),
                }
              : {}),
            ...(patch.editor?.desktopWidth
              ? { pageWidth: patch.editor.desktopWidth }
              : typeof patch.defaultWideDocs === 'boolean'
                ? { pageWidth: patch.defaultWideDocs ? ('full' as const) : ('standard' as const) }
                : {}),
          };
      const nextTheme = patch.appearance?.theme ? normalizeSurfaceTheme(patch.appearance.theme) : s.theme;
      return {
        theme: nextTheme,
        settings: {
          accentColor: nextAppearance.accentColor,
          editorFontSize: nextAppearance.fontSize,
          defaultWideDocs: nextAppearance.pageWidth === 'full',
          ...s.settings,
          ...patch,
          appearance: nextAppearance,
          editor: nextEditor,
        },
      };
    });
    schedulePersistAndSync();
  },

  undo: () => {
    const curr = assembleWorkspaceSnapshot();
    if (!curr || pastStack.length === 0) return;
    const previous = pastStack[pastStack.length - 1];
    pastStack = pastStack.slice(0, -1);
    futureStack = [curr, ...futureStack.slice(0, 39)];
    hydrateAllStores(previous);
    set({ canUndo: pastStack.length > 0, canRedo: futureStack.length > 0 });
    persistWorkspaceSnapshot(previous).catch(() => {});
  },

  redo: () => {
    const curr = assembleWorkspaceSnapshot();
    if (!curr || futureStack.length === 0) return;
    const next = futureStack[0];
    futureStack = futureStack.slice(1);
    pastStack = [...pastStack.slice(-39), curr];
    hydrateAllStores(next);
    set({ canUndo: pastStack.length > 0, canRedo: futureStack.length > 0 });
    persistWorkspaceSnapshot(next).catch(() => {});
  },

  duplicateSpace: (spaceId) => {
    const prevSnap = assembleWorkspaceSnapshot();
    const knowledge = useKnowledgeStore.getState();
    const dbStore = useDatabaseStore.getState();

    const rootSpace = knowledge.spaces.find((s) => s.id === spaceId);
    if (!rootSpace) return null;

    const now = new Date().toISOString();

    // 1. Collect spaceId and all descendant sub-spaces
    const toCloneIds = new Set<string>([spaceId]);
    let added = true;
    while (added) {
      added = false;
      for (const sp of knowledge.spaces) {
        if (sp.parentSpaceId && toCloneIds.has(sp.parentSpaceId) && !toCloneIds.has(sp.id)) {
          toCloneIds.add(sp.id);
          added = true;
        }
      }
    }

    const spaceIdMap = new Map<string, string>();
    for (const oldId of toCloneIds) {
      spaceIdMap.set(oldId, uid('space'));
    }

    // 2. Clone Documents (remapping spaceId & parentId)
    const origDocs = knowledge.documents.filter(
      (d) => !d.deletedAt && d.spaceId && toCloneIds.has(d.spaceId)
    );
    const docIdMap = new Map<string, string>();
    for (const d of origDocs) docIdMap.set(d.id, uid('doc'));

    const clonedDocs: DocumentItem[] = origDocs.map((d) => ({
      ...d,
      id: docIdMap.get(d.id)!,
      spaceId: d.spaceId ? (spaceIdMap.get(d.spaceId) ?? d.spaceId) : null,
      parentId: d.parentId ? (docIdMap.get(d.parentId) ?? null) : null,
      properties: d.properties
        ? d.properties.map((p) => ({
            ...p,
            id: uid('dprop'),
            value: Array.isArray(p.value) ? [...p.value] : p.value,
            options: p.options ? p.options.map((o) => ({ ...o })) : undefined,
          }))
        : undefined,
      versions: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: undefined,
    }));

    // 3. Clone Databases (remapping spaceId, internal relations, fields, templates)
    const origDbs = dbStore.databases.filter((d) => toCloneIds.has(d.spaceId));
    const dbIdMap = new Map<string, string>();
    const fieldIdMap = new Map<string, string>();
    for (const d of origDbs) {
      dbIdMap.set(d.id, uid('db'));
      for (const f of d.fields) fieldIdMap.set(f.id, uid('f'));
    }

    const clonedDbs: Database[] = origDbs.map((d) => ({
      ...d,
      id: dbIdMap.get(d.id)!,
      spaceId: spaceIdMap.get(d.spaceId) ?? d.spaceId,
      fields: d.fields.map((f) => {
        const isInternalRel =
          f.type === 'relation' && f.targetDatabaseId && dbIdMap.has(f.targetDatabaseId);
        return {
          ...f,
          id: fieldIdMap.get(f.id)!,
          options: f.options ? f.options.map((o) => ({ ...o })) : undefined,
          targetDatabaseId: isInternalRel
            ? dbIdMap.get(f.targetDatabaseId!)
            : f.targetDatabaseId,
          reverseFieldId:
            isInternalRel && f.reverseFieldId
              ? fieldIdMap.get(f.reverseFieldId)
              : undefined,
          rollupConfig: f.rollupConfig
            ? {
                ...f.rollupConfig,
                relationPropertyId:
                  fieldIdMap.get(f.rollupConfig.relationPropertyId) ??
                  f.rollupConfig.relationPropertyId,
                targetPropertyId: f.rollupConfig.targetPropertyId
                  ? (fieldIdMap.get(f.rollupConfig.targetPropertyId) ??
                    f.rollupConfig.targetPropertyId)
                  : undefined,
              }
            : undefined,
        };
      }),
      templates: (d.templates ?? []).map((tpl) => {
        const nextProps: Record<string, FieldValue> = {};
        for (const [k, v] of Object.entries(tpl.defaultProperties ?? {})) {
          nextProps[fieldIdMap.get(k) ?? k] = Array.isArray(v) ? [...v] : v;
        }
        return {
          ...tpl,
          id: uid('dtpl'),
          defaultProperties: nextProps,
          createdAt: now,
          updatedAt: now,
        };
      }),
      automations: (d.automations ?? []).map((r) => ({
        ...r,
        id: uid('auto'),
        triggerFieldId: r.triggerFieldId
          ? (fieldIdMap.get(r.triggerFieldId) ?? r.triggerFieldId)
          : undefined,
        actionFieldId: r.actionFieldId
          ? (fieldIdMap.get(r.actionFieldId) ?? r.actionFieldId)
          : undefined,
      })),
      buttons: (d.buttons ?? []).map((b) => ({
        ...b,
        id: uid('btn'),
        targetFieldId: b.targetFieldId
          ? (fieldIdMap.get(b.targetFieldId) ?? b.targetFieldId)
          : undefined,
      })),
      createdAt: now,
    }));

    // 4. Clone Entities
    const origEntities = dbStore.entities.filter(
      (e) => !e.deletedAt && dbIdMap.has(e.databaseId)
    );
    const entityIdMap = new Map<string, string>();
    for (const e of origEntities) entityIdMap.set(e.id, uid('ent'));

    const clonedEntities: Entity[] = origEntities.map((e) => {
      const nextValues: Record<string, FieldValue> = {};
      for (const [k, v] of Object.entries(e.values ?? {})) {
        const mappedKey = fieldIdMap.get(k) ?? k;
        if (Array.isArray(v)) {
          nextValues[mappedKey] = v.map((item) => entityIdMap.get(item) ?? item);
        } else {
          nextValues[mappedKey] = v;
        }
      }
      return {
        ...e,
        id: entityIdMap.get(e.id)!,
        databaseId: dbIdMap.get(e.databaseId)!,
        values: nextValues,
        createdAt: now,
        updatedAt: now,
        deletedAt: undefined,
      };
    });

    // 5. Clone Views
    const origViews = dbStore.views.filter(
      (v) => toCloneIds.has(v.spaceId) || dbIdMap.has(v.databaseId)
    );
    const viewIdMap = new Map<string, string>();
    for (const v of origViews) viewIdMap.set(v.id, uid('view'));

    const clonedViews: DatabaseView[] = origViews.map((v) => ({
      ...v,
      id: viewIdMap.get(v.id)!,
      spaceId: spaceIdMap.get(v.spaceId) ?? v.spaceId,
      databaseId: dbIdMap.get(v.databaseId) ?? v.databaseId,
      groupByFieldId: v.groupByFieldId
        ? (fieldIdMap.get(v.groupByFieldId) ?? v.groupByFieldId)
        : undefined,
      dateFieldId: v.dateFieldId ? (fieldIdMap.get(v.dateFieldId) ?? v.dateFieldId) : undefined,
      startDateFieldId: v.startDateFieldId
        ? (fieldIdMap.get(v.startDateFieldId) ?? v.startDateFieldId)
        : undefined,
      endDateFieldId: v.endDateFieldId
        ? (fieldIdMap.get(v.endDateFieldId) ?? v.endDateFieldId)
        : undefined,
      sortFieldId: v.sortFieldId ? (fieldIdMap.get(v.sortFieldId) ?? v.sortFieldId) : undefined,
      filterFieldId: v.filterFieldId
        ? (fieldIdMap.get(v.filterFieldId) ?? v.filterFieldId)
        : undefined,
      hiddenFieldIds: v.hiddenFieldIds
        ? v.hiddenFieldIds.map((fid) => fieldIdMap.get(fid) ?? fid)
        : undefined,
      createdAt: now,
    }));

    // 6. Clone Whiteboards
    const origWbs = knowledge.whiteboards.filter((wb) => toCloneIds.has(wb.spaceId));
    const clonedWbs: Whiteboard[] = origWbs.map((wb) => {
      const nodeIdMap = new Map<string, string>();
      for (const n of wb.nodes) nodeIdMap.set(n.id, uid('wn'));
      return {
        ...wb,
        id: uid('wb'),
        spaceId: spaceIdMap.get(wb.spaceId) ?? wb.spaceId,
        nodes: wb.nodes.map((n) => ({
          ...n,
          id: nodeIdMap.get(n.id)!,
          entityId: n.entityId ? (entityIdMap.get(n.entityId) ?? n.entityId) : undefined,
        })),
        edges: wb.edges.map((ed) => ({
          ...ed,
          id: uid('we'),
          fromNodeId: nodeIdMap.get(ed.fromNodeId) ?? ed.fromNodeId,
          toNodeId: nodeIdMap.get(ed.toNodeId) ?? ed.toNodeId,
        })),
        createdAt: now,
        updatedAt: now,
      };
    });

    // 7. Build cloned Spaces (remapping parentSpaceId & defaultViewId)
    const clonedSpaces: Space[] = knowledge.spaces
      .filter((sp) => toCloneIds.has(sp.id))
      .map((sp) => ({
        ...sp,
        id: spaceIdMap.get(sp.id)!,
        name: sp.id === rootSpace.id ? `${sp.name} (cópia)` : sp.name,
        parentSpaceId:
          sp.id === rootSpace.id
            ? sp.parentSpaceId ?? null
            : sp.parentSpaceId
              ? (spaceIdMap.get(sp.parentSpaceId) ?? sp.parentSpaceId)
              : null,
        defaultViewId: sp.defaultViewId
          ? (viewIdMap.get(sp.defaultViewId) ?? sp.defaultViewId)
          : undefined,
        defaultProperties: sp.defaultProperties
          ? sp.defaultProperties.map((p) => ({
              ...p,
              id: uid('dprop'),
              options: p.options ? p.options.map((o) => ({ ...o })) : undefined,
            }))
          : undefined,
        createdAt: now,
      }));

    const newRootSpace = clonedSpaces.find((s) => s.id === spaceIdMap.get(rootSpace.id))!;

    useKnowledgeStore.setState({
      spaces: [...knowledge.spaces, ...clonedSpaces],
      documents: [...knowledge.documents, ...clonedDocs],
      whiteboards: [...knowledge.whiteboards, ...clonedWbs],
    });
    useDatabaseStore.setState({
      databases: [...dbStore.databases, ...clonedDbs],
      entities: [...dbStore.entities, ...clonedEntities],
      views: [...dbStore.views, ...clonedViews],
    });

    if (prevSnap) pushStructuralHistory(prevSnap);
    schedulePersistAndSync();
    useNavigationStore.getState().setRoute({ page: 'space', id: newRootSpace.id, parentDocId: null });
    return newRootSpace;
  },

  deleteSpace: (spaceId) => {
    if (spaceId === TUTORIAL_SPACE_ID) {
      get().removeTutorialWorkspace();
      return;
    }
    const prevSnap = assembleWorkspaceSnapshot();
    const knowledge = useKnowledgeStore.getState();
    const dbStore = useDatabaseStore.getState();

    const toDelete = new Set<string>([spaceId]);
    let added = true;
    while (added) {
      added = false;
      for (const sp of knowledge.spaces) {
        if (sp.parentSpaceId && toDelete.has(sp.parentSpaceId) && !toDelete.has(sp.id)) {
          toDelete.add(sp.id);
          added = true;
        }
      }
    }

    const dbIds = new Set(
      dbStore.databases.filter((d) => toDelete.has(d.spaceId)).map((d) => d.id)
    );

    useKnowledgeStore.setState({
      spaces: knowledge.spaces.filter((s) => !toDelete.has(s.id)),
      documents: knowledge.documents.filter((doc) => !doc.spaceId || !toDelete.has(doc.spaceId)),
      whiteboards: knowledge.whiteboards.filter((wb) => !toDelete.has(wb.spaceId)),
    });
    useDatabaseStore.setState({
      databases: dbStore.databases.filter((d) => !toDelete.has(d.spaceId)),
      entities: dbStore.entities.filter((e) => !dbIds.has(e.databaseId)),
      views: dbStore.views.filter((v) => !toDelete.has(v.spaceId) && !dbIds.has(v.databaseId)),
    });

    if (prevSnap) {
      pushStructuralHistory(prevSnap);
    }
    schedulePersistAndSync();
    useNavigationStore.getState().setRoute({ page: 'home' });
  },

  installTemplate: (templateId) => {
    const prevSnap = assembleWorkspaceSnapshot();
    const now = new Date().toISOString();
    const spaceId = uid('space');
    const knowledge = useKnowledgeStore.getState();
    const dbStore = useDatabaseStore.getState();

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

      useKnowledgeStore.setState({
        spaces: [
          ...knowledge.spaces,
          { id: spaceId, name: 'CRM & Vendas', icon: '💼', color: '#3B82F6', createdAt: now },
        ],
      });
      useDatabaseStore.setState({
        databases: [
          ...dbStore.databases,
          {
            id: dbCompanyId,
            spaceId,
            name: 'Empresa',
            icon: 'database',
            color: '#3B82F6',
            createdAt: now,
            fields: [
              { id: uid('f'), name: 'Site', type: 'url' },
              {
                id: fCompDeals,
                name: 'Negócios',
                type: 'relation',
                targetDatabaseId: dbDealId,
                reverseFieldId: fDealComp,
              },
              {
                id: uid('f'),
                name: 'Qtd. Negócios',
                type: 'formula',
                formulaExpression: 'count(Negócios)',
              },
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
              {
                id: fDealComp,
                name: 'Empresa',
                type: 'relation',
                targetDatabaseId: dbCompanyId,
                reverseFieldId: fCompDeals,
              },
            ],
            automations: [],
            buttons: [],
          },
        ],
        entities: [
          ...dbStore.entities,
          {
            id: comp1,
            databaseId: dbCompanyId,
            name: 'Acme Tech',
            values: { [fCompDeals]: [deal1] },
            content: '<p>Cliente potencial de alto valor.</p>',
            createdAt: now,
            updatedAt: now,
          },
          {
            id: deal1,
            databaseId: dbDealId,
            name: 'Plano Enterprise Anual',
            values: { [fStage]: optProp, [fValue]: 24000, [fDealComp]: [comp1] },
            content: '<p>Negociação em fase de proposta comercial.</p>',
            createdAt: now,
            updatedAt: now,
          },
        ],
        views: [
          ...dbStore.views,
          {
            id: viewId,
            spaceId,
            databaseId: dbDealId,
            name: 'Pipeline de Vendas',
            type: 'board',
            groupByFieldId: fStage,
            createdAt: now,
          },
          {
            id: uid('view'),
            spaceId,
            databaseId: dbDealId,
            name: 'Formulário de Lead',
            type: 'form',
            createdAt: now,
          },
        ],
      });
      useNavigationStore.getState().setRoute({ page: 'view', id: viewId });
    } else if (templateId === 'product') {
      const dbFeatId = uid('db');
      const fStatus = uid('f');
      const fImpact = uid('f');
      const fEffort = uid('f');
      const optIdea = uid('opt');
      const optBuild = uid('opt');
      const optShip = uid('opt');
      const viewId = uid('view');

      useKnowledgeStore.setState({
        spaces: [
          ...knowledge.spaces,
          { id: spaceId, name: 'Product Roadmap', icon: '🗺️', color: '#8B5CF6', createdAt: now },
        ],
      });
      useDatabaseStore.setState({
        databases: [
          ...dbStore.databases,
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
              {
                id: uid('f'),
                name: 'Score (Fórmula)',
                type: 'formula',
                formulaExpression: 'Impacto / Esforço',
              },
            ],
            automations: [],
            buttons: [],
          },
        ],
        entities: [
          ...dbStore.entities,
          {
            id: uid('ent'),
            databaseId: dbFeatId,
            name: 'Modo Offline Completo',
            values: { [fStatus]: optShip, [fImpact]: 10, [fEffort]: 2 },
            content: '<p>Persistência local em IndexedDB.</p>',
            createdAt: now,
            updatedAt: now,
          },
          {
            id: uid('ent'),
            databaseId: dbFeatId,
            name: 'Sincronização P2P',
            values: { [fStatus]: optIdea, [fImpact]: 9, [fEffort]: 5 },
            content: '<p>Sincronizar dispositivos na rede local.</p>',
            createdAt: now,
            updatedAt: now,
          },
        ],
        views: [
          ...dbStore.views,
          {
            id: viewId,
            spaceId,
            databaseId: dbFeatId,
            name: 'Roadmap Board',
            type: 'board',
            groupByFieldId: fStatus,
            createdAt: now,
          },
          {
            id: uid('view'),
            spaceId,
            databaseId: dbFeatId,
            name: 'Priorização',
            type: 'table',
            createdAt: now,
          },
        ],
      });
      useNavigationStore.getState().setRoute({ page: 'view', id: viewId });
    } else if (templateId === 'study') {
      const dbSubjId = uid('db');
      const fDate = uid('f');
      const fDone = uid('f');
      const viewId = uid('view');
      useKnowledgeStore.setState({
        spaces: [
          ...knowledge.spaces,
          { id: spaceId, name: 'Study Hub', icon: '🎓', color: '#10B981', createdAt: now },
        ],
      });
      useDatabaseStore.setState({
        databases: [
          ...dbStore.databases,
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
              {
                id: uid('f'),
                name: 'Status Revisão',
                type: 'formula',
                formulaExpression: 'daysUntil(Revisão)',
              },
            ],
            automations: [],
            buttons: [],
          },
        ],
        entities: [
          ...dbStore.entities,
          {
            id: uid('ent'),
            databaseId: dbSubjId,
            name: 'Estruturas de Dados & Grafos',
            values: { [fDate]: now.slice(0, 10), [fDone]: false },
            content: '<p>Revisar BFS, DFS e Dijkstra.</p>',
            createdAt: now,
            updatedAt: now,
          },
        ],
        views: [
          ...dbStore.views,
          {
            id: viewId,
            spaceId,
            databaseId: dbSubjId,
            name: 'Calendário de Revisões',
            type: 'calendar',
            dateFieldId: fDate,
            createdAt: now,
          },
        ],
      });
      useNavigationStore.getState().setRoute({ page: 'view', id: viewId });
    } else {
      const docId = uid('doc');
      const wbId = uid('wb');
      useKnowledgeStore.setState({
        spaces: [
          ...knowledge.spaces,
          {
            id: spaceId,
            name: 'Second Brain (Zettelkasten)',
            icon: '🧠',
            color: '#EC4899',
            createdAt: now,
          },
        ],
        documents: [
          ...knowledge.documents,
          {
            id: docId,
            spaceId,
            title: 'MOC — Mapa de Conteúdo',
            icon: '🧠',
            isPrivate: false,
            createdAt: now,
            updatedAt: now,
            content:
              '<h2>Mapa Central de Ideias</h2><p>Conecte suas notas permanentes usando <code>[[Nome da Nota]]</code> e visualize tudo no <strong>Grafo de Conhecimento</strong>.</p>',
          },
        ],
        whiteboards: [
          ...knowledge.whiteboards,
          {
            id: wbId,
            spaceId,
            name: 'Mapa Mental',
            icon: '🎨',
            createdAt: now,
            updatedAt: now,
            nodes: [
              {
                id: uid('wn'),
                type: 'card',
                x: 140,
                y: 120,
                width: 220,
                height: 110,
                text: '🧠 Segundo Cérebro\nConecte notas com [[Wiki-links]]',
                color: '#FCE7F3',
              },
            ],
            edges: [],
          },
        ],
      });
      useNavigationStore.getState().setRoute({ page: 'document', id: docId });
    }

    if (prevSnap) pushStructuralHistory(prevSnap);
    schedulePersistAndSync();
  },

  exportWorkspace: () => {
    const snap = assembleWorkspaceSnapshot();
    if (!snap) return;
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zurea-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  exportFullBackup: async () => {
    const snap = assembleWorkspaceSnapshot();
    if (!snap) return null;
    return exportFullAppBackupZip(snap);
  },

  importFullBackup: async (file) => {
    const { state: restored, attachmentsRestored } = await parseAndRestoreFullBackupFile(file);
    hydrateAllStores(restored);
    await persistWorkspaceSnapshot(restored, { forceFullRewrite: true });
    schedulePersistAndSync();
    flushPendingAttachments().catch(() => {});
    useNavigationStore.getState().setRoute({ page: 'home' });
    return { attachmentsRestored };
  },

  exportObsidianVault: async () => {
    const snap = assembleWorkspaceSnapshot();
    if (!snap) return;
    await exportObsidianVaultZip(snap);
  },

  importObsidianVault: async (input) => {
    const knowledge = useKnowledgeStore.getState();
    const prevSnap = assembleWorkspaceSnapshot();
    if (!prevSnap) return { spaces: 0, documents: 0, whiteboards: 0 };

    const payload =
      input instanceof File
        ? await parseObsidianVaultZip(input, knowledge.spaces)
        : await parseObsidianVaultFolder(input, knowledge.spaces);

    if (payload.documents.length === 0 && payload.whiteboards.length === 0) {
      return { spaces: 0, documents: 0, whiteboards: 0 };
    }

    const now = new Date().toISOString();
    useKnowledgeStore.setState((s) => ({
      spaces: [...s.spaces, ...payload.spaces],
      documents: [...s.documents, ...payload.documents],
      whiteboards: [...s.whiteboards, ...payload.whiteboards],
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
        ...s.inbox,
      ].slice(0, 50),
    }));

    pushStructuralHistory(prevSnap);
    const nextSnap = assembleWorkspaceSnapshot();
    if (nextSnap) {
      persistWorkspaceSnapshot(nextSnap, { forceFullRewrite: true }).catch(() => {});
    }
    schedulePersistAndSync();

    if (payload.documents[0]) {
      useNavigationStore.getState().setRoute({ page: 'document', id: payload.documents[0].id });
    } else if (payload.whiteboards[0]) {
      useNavigationStore.getState().setRoute({ page: 'whiteboard', id: payload.whiteboards[0].id });
    }

    return {
      spaces: payload.spaces.length,
      documents: payload.documents.length,
      whiteboards: payload.whiteboards.length,
    };
  },

  importWorkspace: (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText) as WorkspaceState;
      if (!Array.isArray(parsed.spaces) || !Array.isArray(parsed.databases)) return false;
      const migrated: WorkspaceState = {
        ...parsed,
        whiteboards: Array.isArray(parsed.whiteboards) ? parsed.whiteboards : [],
      };
      hydrateAllStores(migrated);
      persistWorkspaceSnapshot(migrated, { forceFullRewrite: true }).catch(() => {});
      useNavigationStore.getState().setRoute({ page: 'home' });
      return true;
    } catch {
      return false;
    }
  },

  resetWorkspace: async () => {
    const freshRaw = await resetWorkspaceState();
    const fresh = applyTutorialSeedToWorkspace(freshRaw);
    lastPersistedState = freshRaw;
    hydrateAllStores(fresh);
    persistWorkspaceSnapshot(fresh, { forceFullRewrite: true }).catch(() => {});
    schedulePersistAndSync();
    useNavigationStore.getState().setSecondaryRoute(null);
    useNavigationStore
      .getState()
      .setRoute({ page: 'document', id: 'doc-getting-started' });
  },

  clearWorkspace: async () => {
    const emptyRaw = await clearWorkspaceState();
    const empty = applyTutorialSeedToWorkspace(emptyRaw);
    lastPersistedState = emptyRaw;
    hydrateAllStores(empty);
    persistWorkspaceSnapshot(empty, { forceFullRewrite: true }).catch(() => {});
    schedulePersistAndSync();
    useNavigationStore.getState().setSecondaryRoute(null);
    useNavigationStore.getState().setRoute({ page: 'home' });
  },

  resetForLogout: async () => {
    clearWorkspaceSyncTimers();
    lastPersistedState = null;
    hasPendingLocalChanges = false;
    syncInFlight = false;
    syncQueuedWhileInFlight = false;
    pastStack = [];
    futureStack = [];

    useKnowledgeStore.getState().hydrateKnowledge({
      spaces: [],
      documents: [],
      whiteboards: [],
      comments: {},
      customTemplates: [],
      favorites: [],
      inbox: [],
    });
    useDatabaseStore.getState().hydrateDatabase({
      databases: [],
      entities: [],
      views: [],
      investigations: [],
    });
    set({
      initialized: false,
      loading: false,
      loadError: null,
      syncStatus: 'offline',
      syncVersion: 0,
      lastSyncedAt: null,
      syncError: null,
      canUndo: false,
      canRedo: false,
    });
    try {
      await clearLocalEncryptedCache();
    } catch {
      // ignore IndexedDB clear failures on logout
    }
  },

  restoreTutorialWorkspace: () => {
    const curr = assembleWorkspaceSnapshot();
    if (!curr) return;
    const restored = applyTutorialSeedToWorkspace(curr, { forceRestore: true });
    hydrateAllStores(restored);
    persistWorkspaceSnapshot(restored).catch(() => {});
    schedulePersistAndSync();
  },

  removeTutorialWorkspace: () => {
    const curr = assembleWorkspaceSnapshot();
    if (!curr) return;
    const cleaned = removeTutorialItemsFromWorkspace(curr);
    hydrateAllStores(cleaned);
    persistWorkspaceSnapshot(cleaned).catch(() => {});
    schedulePersistAndSync();
    const nav = useNavigationStore.getState();
    if (
      (nav.route.page === 'space' && nav.route.id === TUTORIAL_SPACE_ID) ||
      (nav.route.page === 'document' && nav.route.id.startsWith('doc-tutorial-'))
    ) {
      nav.setRoute({ page: 'home' });
    }
  },

  applyOnboardingChoice: async (mode, includeTutorials) => {
    setTutorialsDismissedLocal(!includeTutorials);
    const baseRaw = mode === 'demo' ? await resetWorkspaceState() : await clearWorkspaceState();
    const withPref: WorkspaceState = {
      ...baseRaw,
      settings: {
        accentColor: baseRaw.settings?.accentColor ?? 'indigo',
        editorFontSize: baseRaw.settings?.editorFontSize ?? 'md',
        defaultWideDocs: baseRaw.settings?.defaultWideDocs ?? false,
        ...baseRaw.settings,
        tutorialsDismissed: !includeTutorials,
      },
    };
    const finalWs = includeTutorials
      ? applyTutorialSeedToWorkspace(withPref, { forceRestore: true })
      : removeTutorialItemsFromWorkspace(withPref);
    lastPersistedState = null;
    hydrateAllStores(finalWs);
    await persistWorkspaceSnapshot(finalWs, { forceFullRewrite: true });
    schedulePersistAndSync();
    useNavigationStore.getState().setSecondaryRoute(null);
    useNavigationStore
      .getState()
      .setRoute(
        mode === 'demo' ? { page: 'document', id: 'doc-getting-started' } : { page: 'home' }
      );
  },

  setOfflineStatus: () => {
    set({ syncStatus: 'offline', syncError: null });
  },

  applyRemoteWorkspace: (remoteState, version, updatedAt, options) => {
    const withTutorials = applyTutorialSeedToWorkspace(remoteState);
    set({
      syncVersion: version,
      lastSyncedAt: updatedAt,
      syncStatus: 'synced',
      syncError: null,
    });
    void applyVaultStateToWorkspace(withTutorials).then((prepared) => {
      hydrateAllStores(prepared);
      persistWorkspaceSnapshot(prepared, options).catch(() => {});
    });
  },

  pullIfNewer: async () => {
    if (!authCtx.userId || !authCtx.accessToken || syncInFlight) return;
    try {
      const ver = await httpRequest<{ version: number; updatedAt: string | null }>(
        '/workspace/version',
        {
          method: 'GET',
          accessToken: authCtx.accessToken,
          onUnauthorized: authCtx.refreshSession,
          maxRetries: 0,
          timeoutMs: 6000,
        }
      );
      if (ver.version > get().syncVersion) {
        if (hasPendingLocalChanges) {
          await get().syncNow();
          return;
        }
        syncInFlight = true;
        set({ syncStatus: 'syncing' });
        try {
          const remote = await httpRequest<{
            version: number;
            updatedAt: string | null;
            state: WorkspaceState | null;
          }>('/workspace', {
            method: 'GET',
            accessToken: authCtx.accessToken,
            onUnauthorized: authCtx.refreshSession,
          });
          if (remote.state && remote.version > get().syncVersion) {
            get().applyRemoteWorkspace(remote.state, remote.version, remote.updatedAt);
          } else {
            set({ syncStatus: 'synced' });
          }
        } finally {
          syncInFlight = false;
        }
      }
    } catch {
      // ignore transient poll failures
    }
  },

  syncNow: async () => {
    const snap = assembleWorkspaceSnapshot();
    if (!authCtx.userId || !authCtx.accessToken || !snap) return;
    if (syncInFlight) {
      syncQueuedWhileInFlight = true;
      return;
    }
    const sentSeq = localMutationSeq;
    syncInFlight = true;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const sealedForSync = await sealWorkspaceForPersistence(stripTutorialItemsForSync(snap));
      const res = await httpRequest<{
        version: number;
        merged: boolean;
        updatedAt: string;
        state: WorkspaceState;
      }>('/workspace/sync', {
        method: 'PUT',
        body: {
          baseVersion: get().syncVersion,
          state: sealedForSync,
        },
        accessToken: authCtx.accessToken,
        onUnauthorized: authCtx.refreshSession,
      });

      if (localMutationSeq === sentSeq) {
        hasPendingLocalChanges = false;
        set({ hasPendingUpload: false });
      }
      if (authCtx.userId) {
        setLastSyncedUserId(authCtx.userId);
      }

      if (res.merged && res.state && localMutationSeq === sentSeq) {
        get().applyRemoteWorkspace(res.state, res.version, res.updatedAt);
      } else {
        set({
          syncVersion: res.version,
          lastSyncedAt: res.updatedAt,
          syncStatus: 'synced',
        });
      }
    } catch (err) {
      const f = toAppFailure(err);
      set({ syncStatus: 'error', syncError: f.userMessage, hasPendingUpload: true });
    } finally {
      syncInFlight = false;
      if (syncQueuedWhileInFlight || localMutationSeq > sentSeq) {
        syncQueuedWhileInFlight = false;
        if (syncTimer) window.clearTimeout(syncTimer);
        syncTimer = window.setTimeout(() => {
          useWorkspaceSyncStore.getState().syncNow();
        }, 250);
      }
    }
  },

  pullAndSyncOnLogin: async () => {
    const snap = assembleWorkspaceSnapshot();
    if (!authCtx.userId || !authCtx.accessToken || !snap) return;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const [remote, localAttachments] = await Promise.all([
        httpRequest<{
          version: number;
          updatedAt: string | null;
          state: WorkspaceState | null;
        }>('/workspace', {
          method: 'GET',
          accessToken: authCtx.accessToken,
          onUnauthorized: authCtx.refreshSession,
        }),
        listAllAttachmentBlobs().catch(() => []),
      ]);

      const decision = evaluateSyncHandshake({
        localState: snap,
        serverState: remote.state,
        serverVersion: remote.version,
        authenticatedUserId: authCtx.userId,
        lastSyncedUserId: getLastSyncedUserId(),
        localAttachmentsCount: localAttachments.length,
        hasPendingLocalChanges,
      });

      if (decision.action === 'upload-local') {
        await get().syncNow();
        flushPendingAttachments().catch(() => {});
        flushPendingDailyVersions().catch(() => {});
        if (remote.version === 0 || !remote.state) {
          set({ syncToast: 'Dados locais enviados com sucesso para sua conta.' });
        }
        return;
      }

      if (decision.action === 'download-server' && remote.state) {
        hasPendingLocalChanges = false;
        set({
          hasPendingUpload: false,
          syncToast: 'Dados do servidor carregados com sucesso.',
        });
        setLastSyncedUserId(authCtx.userId);
        get().applyRemoteWorkspace(remote.state, remote.version, remote.updatedAt, {
          forceFullRewrite: true,
        });
        return;
      }

      if (
        (decision.action === 'prompt-conflict' || decision.action === 'prompt-account-switch') &&
        remote.state
      ) {
        set({
          syncStatus: 'offline',
          pendingHandshake: {
            decision,
            serverState: remote.state,
            serverVersion: remote.version,
            serverUpdatedAt: remote.updatedAt,
          },
        });
        return;
      }
    } catch (err) {
      set({ syncStatus: 'error', syncError: toAppFailure(err).userMessage });
    }
  },

  resolveSyncHandshake: async (choice) => {
    const pending = get().pendingHandshake;
    const localState = assembleWorkspaceSnapshot();
    if (!pending || !localState || !authCtx.userId || !authCtx.accessToken) return;

    set({ syncStatus: 'syncing', syncError: null });
    const result = await executeSyncResolution(choice, {
      localState,
      serverState: pending.serverState,
      saveSafetyBackup: (label, st, reason) => saveSafetyBackup(label, st, reason),
    });

    if (choice === 'keep-server') {
      hasPendingLocalChanges = false;
      setLastSyncedUserId(authCtx.userId);
      set({
        pendingHandshake: null,
        hasPendingUpload: false,
        syncToast: 'Dados do servidor aplicados. Snapshot de segurança local preservado.',
      });
      get().applyRemoteWorkspace(
        result.nextState,
        pending.serverVersion,
        pending.serverUpdatedAt,
        { forceFullRewrite: true }
      );
      return;
    }

    const sealedForSync = await sealWorkspaceForPersistence(
      stripTutorialItemsForSync(result.nextState)
    );
    const res = await httpRequest<{
      version: number;
      merged: boolean;
      updatedAt: string;
      state: WorkspaceState;
    }>('/workspace/sync', {
      method: 'PUT',
      body: {
        baseVersion: pending.serverVersion,
        state: sealedForSync,
        forceReplace: result.forceReplace,
      },
      accessToken: authCtx.accessToken,
      onUnauthorized: authCtx.refreshSession,
    });

    hasPendingLocalChanges = false;
    setLastSyncedUserId(authCtx.userId);
    const finalState = res.state || result.nextState;
    set({
      pendingHandshake: null,
      hasPendingUpload: false,
      syncToast:
        choice === 'keep-local'
          ? 'Dados locais enviados como versão oficial. Snapshot do servidor preservado.'
          : result.conflictCopiesCreated > 0
            ? `Dados mesclados com sucesso (${result.conflictCopiesCreated} cópia(s) de conflito preservada(s)).`
            : 'Dados locais e do servidor mesclados com sucesso.',
    });
    get().applyRemoteWorkspace(finalState, res.version, res.updatedAt, {
      forceFullRewrite: true,
    });
    flushPendingAttachments().catch(() => {});
    flushPendingDailyVersions().catch(() => {});
  },

  cancelSyncHandshake: () => {
    set({ pendingHandshake: null, syncStatus: 'offline' });
  },

  restoreSafetySnapshot: async (snapshotState) => {
    const prepared = await applyVaultStateToWorkspace(
      applyTutorialSeedToWorkspace(snapshotState)
    );
    hydrateAllStores(prepared);
    await persistWorkspaceSnapshot(prepared, { forceFullRewrite: true });
    schedulePersistAndSync();
  },

  listServerBackups: async () => {
    const res = await httpRequest<{ backups: ServerBackupItem[] }>('/backups', {
      method: 'GET',
      accessToken: authCtx.accessToken,
      onUnauthorized: authCtx.refreshSession,
    });
    return res.backups;
  },

  createServerBackup: async (label) => {
    await get().syncNow();
    const res = await httpRequest<{ backup: ServerBackupItem }>('/backups', {
      method: 'POST',
      body: label ? { label } : {},
      accessToken: authCtx.accessToken,
      onUnauthorized: authCtx.refreshSession,
    });
    return res.backup;
  },

  restoreServerBackup: async (backupId) => {
    const res = await httpRequest<{
      version: number;
      updatedAt: string;
      restoredFrom: string;
      state: WorkspaceState;
    }>(`/backups/${encodeURIComponent(backupId)}/restore`, {
      method: 'POST',
      accessToken: authCtx.accessToken,
      onUnauthorized: authCtx.refreshSession,
    });
    set({
      syncVersion: res.version,
      lastSyncedAt: res.updatedAt,
    });
    hydrateAllStores(res.state);
    await persistWorkspaceSnapshot(res.state, { forceFullRewrite: true });
    return res.restoredFrom;
  },

  deleteServerBackup: async (backupId) => {
    await httpRequest(`/backups/${encodeURIComponent(backupId)}`, {
      method: 'DELETE',
      accessToken: authCtx.accessToken,
      onUnauthorized: authCtx.refreshSession,
    });
  },
}));

function pushStructuralHistory(prevSnapshot: WorkspaceState): void {
  const nowMs = Date.now();
  if (nowMs - lastSnapTime > 650 || pastStack.length === 0) {
    pastStack = [...pastStack.slice(-39), prevSnapshot];
    lastSnapTime = nowMs;
  }
  futureStack = [];
  useWorkspaceSyncStore.setState({
    canUndo: pastStack.length > 0,
    canRedo: false,
  });
}

// Register the sync bridge once so KnowledgeStore & DatabaseStore can commit mutations cleanly
registerWorkspaceSyncBridge({
  getSnapshot: assembleWorkspaceSnapshot,
  onAfterMutation: (prevSnapshot, recordHistory) => {
    if (recordHistory && prevSnapshot) {
      pushStructuralHistory(prevSnapshot);
    }
    schedulePersistAndSync();
  },
});

// Flush pending debounced IndexedDB & Desktop mirror writes before tab hide / window close
registerPendingFlush(() => flushPendingPersistNow());
