import { openDB, IDBPDatabase } from 'idb';
import { httpRequest } from '../core/http/httpClient';
import { EditLogChangeType } from '../core/history/textDiff';

const HISTORY_DB_NAME = 'zurea-history-db';
const HISTORY_DB_VERSION = 1;
const STORE_DAILY_VERSIONS = 'daily_versions';
const STORE_EDIT_LOGS = 'edit_logs';

export const DAILY_VERSION_RETENTION_DAYS = 15;

export interface DailyVersionRecord {
  id: string; // `${documentId}::${dateKey}`
  documentId: string;
  dateKey: string; // YYYY-MM-DD (local timezone)
  title: string;
  content: string;
  contentHash: string;
  wordCount: number;
  updatedAt: string; // ISO
  expiresAt: string; // YYYY-MM-DD (dateKey + 15 days)
  synced?: boolean;
  deleted?: boolean;
}

export interface EditLogRecord {
  id: string;
  documentId: string;
  dateKey: string; // YYYY-MM-DD (local timezone)
  timestamp: string; // ISO
  changeType: EditLogChangeType;
  titleBefore?: string;
  titleAfter?: string;
  removedExcerpt: string;
  addedExcerpt: string;
  charsAdded: number;
  charsRemoved: number;
  /** Full document state immediately before this edit block (for restoring/undoing) */
  snapshotBeforeTitle?: string;
  snapshotBeforeContent?: string;
  /** Full document state immediately after this edit block (for restoring to this point) */
  snapshotAfterTitle?: string;
  snapshotAfterContent?: string;
}

interface HistoryAuthBridge {
  getAccessToken: () => string | null;
  onUnauthorized?: () => Promise<string | null>;
}

let authBridge: HistoryAuthBridge | null = null;
let historyDbPromise: Promise<IDBPDatabase> | null = null;
let midnightTimerId: number | null = null;
let lastObservedDateKey = '';

const changeListeners = new Set<(documentId?: string) => void>();

export function subscribeHistoryChanges(listener: (documentId?: string) => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

function notifyHistoryChange(documentId?: string): void {
  changeListeners.forEach((fn) => {
    try {
      fn(documentId);
    } catch {
      // ignore listener errors
    }
  });
}

export function configureHistorySyncAuth(bridge: HistoryAuthBridge | null): void {
  authBridge = bridge;
}

/** Local timezone YYYY-MM-DD key */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isoToLocalDateKey(iso: string | undefined | null): string {
  if (!iso) return getLocalDateKey();
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return getLocalDateKey();
  return getLocalDateKey(dt);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return getLocalDateKey(dt);
}

export function diffDateKeyDays(olderDateKey: string, newerDateKey: string): number {
  const [y1, m1, d1] = olderDateKey.split('-').map(Number);
  const [y2, m2, d2] = newerDateKey.split('-').map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / (24 * 60 * 60 * 1000));
}

export function getCutoffDateKey(todayKey: string = getLocalDateKey()): string {
  return addDaysToDateKey(todayKey, -DAILY_VERSION_RETENTION_DAYS);
}

export function isExpiredDailyVersion(
  dateKey: string,
  todayKey: string = getLocalDateKey()
): boolean {
  return diffDateKeyDays(dateKey, todayKey) > DAILY_VERSION_RETENTION_DAYS;
}

export function daysUntilExpiry(
  dateKey: string,
  todayKey: string = getLocalDateKey()
): number {
  const age = Math.max(0, diffDateKeyDays(dateKey, todayKey));
  return Math.max(0, DAILY_VERSION_RETENTION_DAYS - age);
}

export function makeDailyVersionId(documentId: string, dateKey: string): string {
  return `${documentId}::${dateKey}`;
}

function getHistoryDb(): Promise<IDBPDatabase> {
  if (!historyDbPromise) {
    historyDbPromise = openDB(HISTORY_DB_NAME, HISTORY_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_DAILY_VERSIONS)) {
          const store = db.createObjectStore(STORE_DAILY_VERSIONS, { keyPath: 'id' });
          store.createIndex('by_documentId', 'documentId', { unique: false });
          store.createIndex('by_dateKey', 'dateKey', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_EDIT_LOGS)) {
          const store = db.createObjectStore(STORE_EDIT_LOGS, { keyPath: 'id' });
          store.createIndex('by_documentId', 'documentId', { unique: false });
          store.createIndex('by_dateKey', 'dateKey', { unique: false });
        }
      },
    });
  }
  return historyDbPromise;
}

/* ============================================================================
   Automatic Pruning (15-day retention for versions, daily wipe for edit logs)
   ============================================================================ */

export async function pruneExpiredDailyVersions(): Promise<number> {
  const db = await getHistoryDb();
  const todayKey = getLocalDateKey();
  const all = (await db.getAll(STORE_DAILY_VERSIONS)) as DailyVersionRecord[];
  const expiredIds = all
    .filter((v) => isExpiredDailyVersion(v.dateKey, todayKey))
    .map((v) => v.id);

  if (expiredIds.length === 0) return 0;

  const tx = db.transaction(STORE_DAILY_VERSIONS, 'readwrite');
  for (const id of expiredIds) {
    tx.store.delete(id);
  }
  await tx.done;
  notifyHistoryChange();
  return expiredIds.length;
}

export async function prunePreviousDayEditLogs(): Promise<number> {
  const db = await getHistoryDb();
  const todayKey = getLocalDateKey();
  const all = (await db.getAll(STORE_EDIT_LOGS)) as EditLogRecord[];
  const oldIds = all.filter((l) => l.dateKey !== todayKey).map((l) => l.id);

  if (oldIds.length === 0) return 0;

  const tx = db.transaction(STORE_EDIT_LOGS, 'readwrite');
  for (const id of oldIds) {
    tx.store.delete(id);
  }
  await tx.done;
  notifyHistoryChange();
  return oldIds.length;
}

export async function runHistoryMaintenance(): Promise<void> {
  try {
    await Promise.all([pruneExpiredDailyVersions(), prunePreviousDayEditLogs()]);
  } catch {
    // Never block app boot or UI on maintenance errors
  }
}

/** Lightweight timer that detects midnight / date rollover and runs pruning */
export function startHistoryMidnightWatcher(): () => void {
  if (typeof window === 'undefined') return () => {};
  lastObservedDateKey = getLocalDateKey();

  const checkRollover = () => {
    const current = getLocalDateKey();
    if (current !== lastObservedDateKey) {
      lastObservedDateKey = current;
      void runHistoryMaintenance();
    }
  };

  if (midnightTimerId !== null) {
    window.clearInterval(midnightTimerId);
  }
  // Check once every 60s for local date change (virtually zero CPU)
  midnightTimerId = window.setInterval(checkRollover, 60_000);

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      lastObservedDateKey = getLocalDateKey();
      void runHistoryMaintenance();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    if (midnightTimerId !== null) {
      window.clearInterval(midnightTimerId);
      midnightTimerId = null;
    }
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/* ============================================================================
   Local CRUD: Daily Versions
   ============================================================================ */

export async function upsertDailyVersion(
  input: Omit<DailyVersionRecord, 'id' | 'expiresAt'>
): Promise<DailyVersionRecord> {
  const db = await getHistoryDb();
  const record: DailyVersionRecord = {
    ...input,
    id: makeDailyVersionId(input.documentId, input.dateKey),
    expiresAt: addDaysToDateKey(input.dateKey, DAILY_VERSION_RETENTION_DAYS),
    deleted: false,
  };
  await db.put(STORE_DAILY_VERSIONS, record);
  notifyHistoryChange(record.documentId);
  return record;
}

export async function hasDailyVersionForDate(
  documentId: string,
  dateKey: string
): Promise<boolean> {
  const db = await getHistoryDb();
  const existing = (await db.get(
    STORE_DAILY_VERSIONS,
    makeDailyVersionId(documentId, dateKey)
  )) as DailyVersionRecord | undefined;
  return Boolean(existing && !existing.deleted);
}

export async function getDailyVersionsForDocument(
  documentId: string
): Promise<DailyVersionRecord[]> {
  const db = await getHistoryDb();
  const todayKey = getLocalDateKey();
  const list = (await db.getAllFromIndex(
    STORE_DAILY_VERSIONS,
    'by_documentId',
    documentId
  )) as DailyVersionRecord[];

  return list
    .filter((v) => !v.deleted && !isExpiredDailyVersion(v.dateKey, todayKey))
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export async function hasAnyDailyVersion(documentId: string): Promise<boolean> {
  const list = await getDailyVersionsForDocument(documentId);
  return list.length > 0;
}

export async function deleteDailyVersionLocal(
  documentId: string,
  dateKey: string
): Promise<void> {
  const db = await getHistoryDb();
  await db.delete(STORE_DAILY_VERSIONS, makeDailyVersionId(documentId, dateKey));
  notifyHistoryChange(documentId);
}

/* ============================================================================
   Local CRUD: Today's Edit Logs
   ============================================================================ */

export async function appendEditLogEntry(
  entry: Omit<EditLogRecord, 'id'>
): Promise<EditLogRecord> {
  const db = await getHistoryDb();
  const record: EditLogRecord = {
    ...entry,
    id: `elog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
  };
  await db.put(STORE_EDIT_LOGS, record);
  notifyHistoryChange(record.documentId);
  return record;
}

export async function getTodayEditLogsForDocument(
  documentId: string
): Promise<EditLogRecord[]> {
  const db = await getHistoryDb();
  const todayKey = getLocalDateKey();
  const list = (await db.getAllFromIndex(
    STORE_EDIT_LOGS,
    'by_documentId',
    documentId
  )) as EditLogRecord[];

  return list
    .filter((l) => l.dateKey === todayKey)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export async function clearTodayEditLogsForDocument(documentId: string): Promise<void> {
  const db = await getHistoryDb();
  const list = (await db.getAllFromIndex(
    STORE_EDIT_LOGS,
    'by_documentId',
    documentId
  )) as EditLogRecord[];
  if (list.length === 0) return;

  const tx = db.transaction(STORE_EDIT_LOGS, 'readwrite');
  for (const item of list) {
    tx.store.delete(item.id);
  }
  await tx.done;
  notifyHistoryChange(documentId);
}

/* ============================================================================
   Background Server Sync for Daily Versions (15 days)
   ============================================================================ */

interface ServerDailyVersionDto {
  documentId: string;
  dateKey: string;
  title: string;
  content: string;
  contentHash: string;
  wordCount: number;
  updatedAt: string;
}

const inFlightVersionSyncs = new Set<string>();

export async function syncDailyVersionToServer(
  record: DailyVersionRecord
): Promise<boolean> {
  if (!authBridge) return false;
  const token = authBridge.getAccessToken();
  if (!token) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  const key = record.id;
  if (inFlightVersionSyncs.has(key)) return false;
  inFlightVersionSyncs.add(key);

  try {
    await httpRequest(
      `/documents/${encodeURIComponent(record.documentId)}/versions/${encodeURIComponent(record.dateKey)}`,
      {
        method: 'PUT',
        accessToken: token,
        onUnauthorized: authBridge.onUnauthorized,
        timeoutMs: 12000,
        maxRetries: 0,
        body: {
          title: record.title,
          content: record.content,
          contentHash: record.contentHash,
          wordCount: record.wordCount,
          updatedAt: record.updatedAt,
        },
      }
    );

    const db = await getHistoryDb();
    const existing = (await db.get(STORE_DAILY_VERSIONS, record.id)) as
      | DailyVersionRecord
      | undefined;
    if (existing && existing.updatedAt === record.updatedAt) {
      await db.put(STORE_DAILY_VERSIONS, { ...existing, synced: true });
    }
    return true;
  } catch {
    return false;
  } finally {
    inFlightVersionSyncs.delete(key);
  }
}

export async function flushPendingDailyVersions(): Promise<void> {
  if (!authBridge || !authBridge.getAccessToken()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  try {
    const db = await getHistoryDb();
    const todayKey = getLocalDateKey();
    const all = (await db.getAll(STORE_DAILY_VERSIONS)) as DailyVersionRecord[];
    const pending = all.filter(
      (v) => !v.synced && !v.deleted && !isExpiredDailyVersion(v.dateKey, todayKey)
    );
    for (const item of pending) {
      await syncDailyVersionToServer(item);
    }
  } catch {
    // silent background sync
  }
}

export async function fetchAndMergeServerDailyVersions(
  documentId: string
): Promise<DailyVersionRecord[]> {
  const localBefore = await getDailyVersionsForDocument(documentId);
  if (!authBridge) return localBefore;
  const token = authBridge.getAccessToken();
  if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return localBefore;
  }

  try {
    const res = await httpRequest<{ versions: ServerDailyVersionDto[] }>(
      `/documents/${encodeURIComponent(documentId)}/versions`,
      {
        method: 'GET',
        accessToken: token,
        onUnauthorized: authBridge.onUnauthorized,
        timeoutMs: 10000,
        maxRetries: 0,
      }
    );

    const serverVersions = Array.isArray(res?.versions) ? res.versions : [];
    const todayKey = getLocalDateKey();
    const db = await getHistoryDb();
    const localMap = new Map(localBefore.map((v) => [v.dateKey, v]));

    let changed = false;
    for (const sv of serverVersions) {
      if (isExpiredDailyVersion(sv.dateKey, todayKey)) continue;
      const local = localMap.get(sv.dateKey);
      // Keep the earliest baseline of each day (first state before editing that day)
      if (!local || sv.updatedAt < local.updatedAt) {
        const merged: DailyVersionRecord = {
          id: makeDailyVersionId(documentId, sv.dateKey),
          documentId,
          dateKey: sv.dateKey,
          title: sv.title,
          content: sv.content,
          contentHash: sv.contentHash,
          wordCount: sv.wordCount,
          updatedAt: sv.updatedAt,
          expiresAt: addDaysToDateKey(sv.dateKey, DAILY_VERSION_RETENTION_DAYS),
          synced: true,
          deleted: false,
        };
        await db.put(STORE_DAILY_VERSIONS, merged);
        changed = true;
      } else if (local && !local.synced && local.updatedAt < sv.updatedAt) {
        // Push earlier local baseline in background
        void syncDailyVersionToServer(local);
      }
    }

    if (changed) {
      notifyHistoryChange(documentId);
    }
    return getDailyVersionsForDocument(documentId);
  } catch {
    return localBefore;
  }
}

export async function deleteDailyVersionEverywhere(
  documentId: string,
  dateKey: string
): Promise<void> {
  await deleteDailyVersionLocal(documentId, dateKey);

  if (!authBridge) return;
  const token = authBridge.getAccessToken();
  if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

  try {
    await httpRequest(
      `/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(dateKey)}`,
      {
        method: 'DELETE',
        accessToken: token,
        onUnauthorized: authBridge.onUnauthorized,
        timeoutMs: 10000,
        maxRetries: 0,
      }
    );
  } catch {
    // Local deletion already succeeded; ignore network errors silently
  }
}
