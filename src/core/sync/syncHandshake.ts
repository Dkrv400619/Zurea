import type {
  DocumentItem,
  Entity,
  InvestigationCase,
  Space,
  Whiteboard,
  WorkspaceState,
} from '../../types/workspace';
import { TUTORIAL_SPACE_ID } from '../tutorials/tutorialSeed';

const LAST_SYNCED_USER_ID_KEY = 'zurea_last_synced_user_id';

export interface WorkspaceContentSummary {
  spacesCount: number;
  documentsCount: number;
  databasesCount: number;
  entitiesCount: number;
  whiteboardsCount: number;
  attachmentsCount: number;
  hasRealData: boolean;
  lastUpdatedAt: string | null;
  hasVault: boolean;
  vaultSalt: string | null;
}

export type SyncHandshakeAction =
  | 'upload-local'
  | 'download-server'
  | 'prompt-conflict'
  | 'prompt-account-switch';

export interface SyncHandshakeDecision {
  action: SyncHandshakeAction;
  localSummary: WorkspaceContentSummary;
  serverSummary: WorkspaceContentSummary;
  accountSwitchDetected: boolean;
  vaultConflict: boolean;
}

export type SyncResolutionChoice = 'merge' | 'keep-server' | 'keep-local';

export function getLastSyncedUserId(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(LAST_SYNCED_USER_ID_KEY);
  } catch {
    return null;
  }
}

export function setLastSyncedUserId(userId: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (!userId) localStorage.removeItem(LAST_SYNCED_USER_ID_KEY);
    else localStorage.setItem(LAST_SYNCED_USER_ID_KEY, userId);
  } catch {
    // ignore storage errors
  }
}

function isTutorialSpace(sp: Space): boolean {
  return Boolean(sp.isTutorial || sp.id === TUTORIAL_SPACE_ID);
}

function isTutorialDoc(doc: DocumentItem): boolean {
  return Boolean(doc.isTutorial || doc.spaceId === TUTORIAL_SPACE_ID);
}

function maxIsoTimestamp(dates: Array<string | undefined | null>): string | null {
  let maxMs = 0;
  let maxIso: string | null = null;
  for (const d of dates) {
    if (!d) continue;
    const ms = Date.parse(d);
    if (!Number.isNaN(ms) && ms > maxMs) {
      maxMs = ms;
      maxIso = d;
    }
  }
  return maxIso;
}

/**
 * Inspects a WorkspaceState and counts ONLY real user items,
 * ignoring tutorial sandbox spaces/documents (`isTutorial: true`) and soft-deleted items.
 */
export function inspectWorkspaceContent(
  state: WorkspaceState | null | undefined,
  attachmentsCount = 0
): WorkspaceContentSummary {
  if (!state) {
    return {
      spacesCount: 0,
      documentsCount: 0,
      databasesCount: 0,
      entitiesCount: 0,
      whiteboardsCount: 0,
      attachmentsCount,
      hasRealData: false,
      lastUpdatedAt: null,
      hasVault: false,
      vaultSalt: null,
    };
  }

  const realSpaces = (state.spaces ?? []).filter((s) => s && !isTutorialSpace(s));
  const realDocs = (state.documents ?? []).filter(
    (d) => d && !d.deletedAt && !isTutorialDoc(d)
  );
  const realDbs = (state.databases ?? []).filter((d) => Boolean(d));
  const realEntities = (state.entities ?? []).filter((e) => e && !e.deletedAt);
  const realWhiteboards = (state.whiteboards ?? []).filter(
    (w) => w && !(w as Whiteboard & { deletedAt?: string }).deletedAt
  );

  const timestamps: Array<string | undefined> = [
    ...realDocs.map((d) => d.updatedAt || d.createdAt),
    ...realEntities.map((e) => e.updatedAt || e.createdAt),
    ...realWhiteboards.map((w) => w.updatedAt || w.createdAt),
    ...(state.investigations ?? []).map((inv) => inv.updatedAt || inv.createdAt),
  ];

  const vaultCfg = state.settings?.vaultConfig;
  const hasVault = Boolean(vaultCfg?.enabled);
  const vaultSalt = hasVault && vaultCfg?.kdfSalt ? vaultCfg.kdfSalt : null;

  const hasRealData =
    realSpaces.length > 0 ||
    realDocs.length > 0 ||
    realDbs.length > 0 ||
    realEntities.length > 0 ||
    realWhiteboards.length > 0;

  return {
    spacesCount: realSpaces.length,
    documentsCount: realDocs.length,
    databasesCount: realDbs.length,
    entitiesCount: realEntities.length,
    whiteboardsCount: realWhiteboards.length,
    attachmentsCount,
    hasRealData,
    lastUpdatedAt: maxIsoTimestamp(timestamps),
    hasVault,
    vaultSalt,
  };
}

export interface EvaluateHandshakeInput {
  localState: WorkspaceState;
  serverState: WorkspaceState | null;
  serverVersion: number;
  authenticatedUserId: string;
  lastSyncedUserId: string | null;
  localAttachmentsCount?: number;
  serverAttachmentsCount?: number;
  hasPendingLocalChanges?: boolean;
  isFirstAssociation?: boolean;
}

/**
 * Pure, deterministic handshake classifier before the first sync after login/register.
 * Never allows blind overwrites or accidental cross-account mixing.
 */
export function evaluateSyncHandshake(input: EvaluateHandshakeInput): SyncHandshakeDecision {
  const localSummary = inspectWorkspaceContent(input.localState, input.localAttachmentsCount ?? 0);
  const serverSummary = inspectWorkspaceContent(
    input.serverState,
    input.serverAttachmentsCount ?? 0
  );

  const serverHasData =
    input.serverVersion > 0 && Boolean(input.serverState) && serverSummary.hasRealData;
  const localHasData = localSummary.hasRealData;

  const accountSwitchDetected = Boolean(
    input.lastSyncedUserId &&
      input.lastSyncedUserId !== input.authenticatedUserId &&
      localHasData
  );

  const vaultConflict = Boolean(
    localSummary.vaultSalt &&
      serverSummary.vaultSalt &&
      localSummary.vaultSalt !== serverSummary.vaultSalt
  );

  // Case C: Account switch on same device with existing local data
  if (accountSwitchDetected) {
    return {
      action: 'prompt-account-switch',
      localSummary,
      serverSummary,
      accountSwitchDetected: true,
      vaultConflict,
    };
  }

  // Case A: Server is empty / brand-new account
  if (!serverHasData) {
    return {
      action: 'upload-local',
      localSummary,
      serverSummary,
      accountSwitchDetected: false,
      vaultConflict: false,
    };
  }

  // Case B: Local has no real user data (fresh or tutorials only) while server has data
  if (!localHasData && serverHasData) {
    return {
      action: 'download-server',
      localSummary,
      serverSummary,
      accountSwitchDetected: false,
      vaultConflict: false,
    };
  }

  // Case D: Vault salt mismatch always requires explicit user choice
  if (vaultConflict) {
    return {
      action: 'prompt-conflict',
      localSummary,
      serverSummary,
      accountSwitchDetected: false,
      vaultConflict: true,
    };
  }

  // Case E: Both local and server have real data on first association (e.g. Local Mode -> Account)
  const isFirst =
    input.isFirstAssociation !== undefined
      ? input.isFirstAssociation
      : !input.lastSyncedUserId;

  if (localHasData && serverHasData && isFirst) {
    return {
      action: 'prompt-conflict',
      localSummary,
      serverSummary,
      accountSwitchDetected: false,
      vaultConflict: false,
    };
  }

  // Returning synced session for same account with no local unsynced changes
  if (!input.hasPendingLocalChanges) {
    return {
      action: 'download-server',
      localSummary,
      serverSummary,
      accountSwitchDetected: false,
      vaultConflict: false,
    };
  }

  return {
    action: 'upload-local',
    localSummary,
    serverSummary,
    accountSwitchDetected: false,
    vaultConflict: false,
  };
}

function itemTimestampMs(item: {
  deletedAt?: string;
  updatedAt?: string;
  createdAt?: string;
}): number {
  const vals = [item.deletedAt, item.updatedAt, item.createdAt]
    .map((v) => (v ? Date.parse(v) : 0))
    .filter((n) => !Number.isNaN(n));
  return vals.length ? Math.max(...vals) : 0;
}

function mergeByIdLww<T extends { id: string; deletedAt?: string; updatedAt?: string; createdAt?: string }>(
  serverArr: T[] | undefined,
  localArr: T[] | undefined
): T[] {
  const map = new Map<string, T>();
  for (const item of serverArr ?? []) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of localArr ?? []) {
    if (!item?.id) continue;
    const existing = map.get(item.id);
    if (!existing || itemTimestampMs(item) >= itemTimestampMs(existing)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Merges server and local workspaces with ZERO-LOSS document conflict preservation:
 * If the same `documentId` exists on both sides with divergent content/title,
 * keeps the newest version on the original ID and automatically creates a copy
 * `"[Title] (Cópia local - conflito)"` with the losing text so nothing is lost.
 */
export function mergeWorkspacesWithConflictCopies(
  serverState: WorkspaceState,
  localState: WorkspaceState
): { mergedState: WorkspaceState; conflictCopiesCreated: number } {
  const docMap = new Map<string, DocumentItem>();
  const conflictCopies: DocumentItem[] = [];

  for (const d of serverState.documents ?? []) {
    if (d?.id) docMap.set(d.id, d);
  }

  for (const localDoc of localState.documents ?? []) {
    if (!localDoc?.id) continue;
    const serverDoc = docMap.get(localDoc.id);
    if (!serverDoc) {
      docMap.set(localDoc.id, localDoc);
      continue;
    }

    const localMs = itemTimestampMs(localDoc);
    const serverMs = itemTimestampMs(serverDoc);

    const bothActive = !localDoc.deletedAt && !serverDoc.deletedAt && !isTutorialDoc(localDoc);
    const contentDiverged =
      (localDoc.content || '').trim() !== (serverDoc.content || '').trim() ||
      (localDoc.title || '').trim() !== (serverDoc.title || '').trim();

    if (bothActive && contentDiverged) {
      const winner = localMs >= serverMs ? localDoc : serverDoc;
      const loser = localMs >= serverMs ? serverDoc : localDoc;
      docMap.set(localDoc.id, winner);

      const suffix =
        localMs >= serverMs ? '(Cópia servidor - conflito)' : '(Cópia local - conflito)';
      const copyId = `${loser.id}__conflict_${Date.now().toString(36)}_${conflictCopies.length + 1}`;
      conflictCopies.push({
        ...loser,
        id: copyId,
        title: `${loser.title || 'Sem título'} ${suffix}`,
        updatedAt: new Date().toISOString(),
      });
    } else {
      docMap.set(localDoc.id, localMs >= serverMs ? localDoc : serverDoc);
    }
  }

  const mergedSpaces = mergeByIdLww<Space & { updatedAt?: string; createdAt?: string }>(
    serverState.spaces,
    localState.spaces
  );
  const mergedEntities = mergeByIdLww<Entity>(serverState.entities, localState.entities);
  const mergedWhiteboards = mergeByIdLww<Whiteboard>(
    serverState.whiteboards,
    localState.whiteboards
  );
  const mergedInvestigations = mergeByIdLww<InvestigationCase>(
    serverState.investigations,
    localState.investigations
  );

  // Databases & views merged by id (local newer wins if present)
  const dbMap = new Map((serverState.databases ?? []).map((d) => [d.id, d]));
  for (const d of localState.databases ?? []) {
    if (d?.id && !dbMap.has(d.id)) dbMap.set(d.id, d);
  }
  const viewMap = new Map((serverState.views ?? []).map((v) => [v.id, v]));
  for (const v of localState.views ?? []) {
    if (v?.id && !viewMap.has(v.id)) viewMap.set(v.id, v);
  }

  const mergedState: WorkspaceState = {
    ...serverState,
    workspaceName: localState.workspaceName || serverState.workspaceName,
    spaces: mergedSpaces,
    databases: Array.from(dbMap.values()),
    entities: mergedEntities,
    views: Array.from(viewMap.values()),
    documents: [...Array.from(docMap.values()), ...conflictCopies],
    whiteboards: mergedWhiteboards,
    investigations: mergedInvestigations,
    settings: {
      ...(serverState.settings ?? {}),
      ...(localState.settings ?? {}),
      // Preserve server vaultConfig if server already has vault enabled to avoid salt mismatch
      vaultConfig: serverState.settings?.vaultConfig?.enabled
        ? serverState.settings.vaultConfig
        : localState.settings?.vaultConfig,
    } as WorkspaceState['settings'],
  };

  return {
    mergedState,
    conflictCopiesCreated: conflictCopies.length,
  };
}

export interface ExecuteResolutionContext {
  localState: WorkspaceState;
  serverState: WorkspaceState;
  saveSafetyBackup: (label: string, state: WorkspaceState, reason: string) => Promise<unknown>;
}

export interface ExecuteResolutionResult {
  nextState: WorkspaceState;
  forceReplace: boolean;
  conflictCopiesCreated: number;
  safetyBackupCreated: boolean;
}

/**
 * Applies the user's explicit conflict resolution choice, ALWAYS creating a safety snapshot
 * before destructive replacement (`keep-server` or `keep-local`).
 */
export async function executeSyncResolution(
  choice: SyncResolutionChoice,
  ctx: ExecuteResolutionContext
): Promise<ExecuteResolutionResult> {
  if (choice === 'keep-server') {
    await ctx.saveSafetyBackup(
      'Backup automático do dispositivo local (antes de adotar servidor)',
      ctx.localState,
      'keep-server'
    );
    return {
      nextState: ctx.serverState,
      forceReplace: false,
      conflictCopiesCreated: 0,
      safetyBackupCreated: true,
    };
  }

  if (choice === 'keep-local') {
    await ctx.saveSafetyBackup(
      'Backup automático do servidor (antes de substituir pelo dispositivo local)',
      ctx.serverState,
      'keep-local'
    );
    return {
      nextState: ctx.localState,
      forceReplace: true,
      conflictCopiesCreated: 0,
      safetyBackupCreated: true,
    };
  }

  // 'merge': zero-loss merge with automatic conflict copies
  const { mergedState, conflictCopiesCreated } = mergeWorkspacesWithConflictCopies(
    ctx.serverState,
    ctx.localState
  );
  return {
    nextState: mergedState,
    forceReplace: false,
    conflictCopiesCreated,
    safetyBackupCreated: false,
  };
}
