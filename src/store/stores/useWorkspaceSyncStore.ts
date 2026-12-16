import { create } from 'zustand';
import {
  ThemeMode,
  WorkspaceSettings,
  WorkspaceState,
} from '../../types/workspace';
import {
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
import { httpRequest } from '../../core/http/httpClient';
import { toAppFailure } from '../../core/errors/AppFailure';
import { reportFailure } from '../../core/errors/globalErrorHandler';
import { registerWorkspaceSyncBridge } from './syncBridge';
import { hashToRoute, useNavigationStore } from './useNavigationStore';
import { useKnowledgeStore } from './useKnowledgeStore';
import { useDatabaseStore } from './useDatabaseStore';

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
  const prev = options?.forceFullRewrite ? null : lastPersistedState;
  await saveWorkspaceState(next, {
    prevState: prev,
    forceFullRewrite: options?.forceFullRewrite,
  });
  lastPersistedState = next;
}

function schedulePersistAndSync(): void {
  localMutationSeq += 1;
  hasPendingLocalChanges = true;
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const snap = assembleWorkspaceSnapshot();
    if (snap) {
      persistWorkspaceSnapshot(snap).catch(() => {});
    }
  }, 250);

  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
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

  loadInitial: () => Promise<void>;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setWorkspaceName: (name: string) => void;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;

  undo: () => void;
  redo: () => void;

  // Cross-store operations
  deleteSpace: (spaceId: string) => void;
  installTemplate: (templateId: TemplateId) => void;

  // Export / Import / Reset
  exportWorkspace: () => void;
  exportObsidianVault: () => Promise<void>;
  importObsidianVault: (
    input: File | FileList
  ) => Promise<{ spaces: number; documents: number; whiteboards: number }>;
  importWorkspace: (jsonText: string) => boolean;
  resetWorkspace: () => Promise<void>;
  clearWorkspace: () => Promise<void>;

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
  loading: true,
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

  loadInitial: async () => {
    set({ loading: true, loadError: null });
    try {
      const loaded = await loadWorkspaceState();
      lastPersistedState = loaded;
      hydrateAllStores(loaded);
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
    set({ theme });
    schedulePersistAndSync();
  },

  toggleTheme: () => {
    const curr = get().theme;
    const next: ThemeMode =
      curr === 'light' ? 'dark' : curr === 'dark' ? 'dark-deep' : 'light';
    set({ theme: next });
    schedulePersistAndSync();
  },

  setWorkspaceName: (workspaceName) => {
    set({ workspaceName });
    schedulePersistAndSync();
  },

  updateSettings: (patch) => {
    set((s) => ({
      settings: {
        accentColor: s.settings?.accentColor ?? '#c86d20',
        editorFontSize: s.settings?.editorFontSize ?? 'md',
        defaultWideDocs: s.settings?.defaultWideDocs ?? false,
        ...s.settings,
        ...patch,
      },
    }));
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

  deleteSpace: (spaceId) => {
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
    const fresh = await resetWorkspaceState();
    lastPersistedState = fresh;
    hydrateAllStores(fresh);
    useNavigationStore.getState().setSecondaryRoute(null);
    useNavigationStore
      .getState()
      .setRoute({ page: 'space', id: 'space-concurso', parentDocId: null });
  },

  clearWorkspace: async () => {
    const empty = await clearWorkspaceState();
    lastPersistedState = empty;
    hydrateAllStores(empty);
    useNavigationStore.getState().setSecondaryRoute(null);
    useNavigationStore.getState().setRoute({ page: 'home' });
  },

  setOfflineStatus: () => {
    set({ syncStatus: 'offline', syncError: null });
  },

  applyRemoteWorkspace: (remoteState, version, updatedAt, options) => {
    set({
      syncVersion: version,
      lastSyncedAt: updatedAt,
      syncStatus: 'synced',
      syncError: null,
    });
    hydrateAllStores(remoteState);
    persistWorkspaceSnapshot(remoteState, options).catch(() => {});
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
      const res = await httpRequest<{
        version: number;
        merged: boolean;
        updatedAt: string;
        state: WorkspaceState;
      }>('/workspace/sync', {
        method: 'PUT',
        body: {
          baseVersion: get().syncVersion,
          state: snap,
        },
        accessToken: authCtx.accessToken,
        onUnauthorized: authCtx.refreshSession,
      });

      if (localMutationSeq === sentSeq) {
        hasPendingLocalChanges = false;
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
      set({ syncStatus: 'error', syncError: f.userMessage });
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

      if (remote.version === 0 || !remote.state) {
        await get().syncNow();
      } else if (!hasPendingLocalChanges && get().syncVersion === 0) {
        // Fresh session with no unsynced local edits: adopt authoritative server state directly
        // so fresh local seed timestamps never overwrite newer server edits.
        get().applyRemoteWorkspace(remote.state, remote.version, remote.updatedAt, {
          forceFullRewrite: true,
        });
      } else {
        const res = await httpRequest<{
          version: number;
          merged: boolean;
          updatedAt: string;
          state: WorkspaceState;
        }>('/workspace/sync', {
          method: 'PUT',
          body: {
            baseVersion: get().syncVersion,
            state: snap,
          },
          accessToken: authCtx.accessToken,
          onUnauthorized: authCtx.refreshSession,
        });
        if (res.state) {
          get().applyRemoteWorkspace(res.state, res.version, res.updatedAt);
        } else {
          set({
            syncVersion: res.version,
            lastSyncedAt: res.updatedAt,
            syncStatus: 'synced',
          });
        }
      }
    } catch (err) {
      set({ syncStatus: 'error', syncError: toAppFailure(err).userMessage });
    }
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
