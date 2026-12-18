import { openDB, IDBPDatabase } from 'idb';
import type { WorkspaceState } from '../../types/workspace';
import { detectPlatformRuntime } from '../platform/runtime';

const SAFETY_DB_NAME = 'zurea-safety-backups-db';
const SAFETY_DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const MAX_SAFETY_BACKUPS = 15;

export interface SafetyBackupMeta {
  id: string;
  label: string;
  reason?: string;
  createdAt: string;
  sizeBytes: number;
  source: 'indexeddb' | 'desktop';
}

export interface SafetyBackupRecord extends SafetyBackupMeta {
  state: WorkspaceState;
}

let safetyDbPromise: Promise<IDBPDatabase> | null = null;

function getSafetyDb(): Promise<IDBPDatabase> {
  if (!safetyDbPromise) {
    safetyDbPromise = openDB(SAFETY_DB_NAME, SAFETY_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        }
      },
    });
  }
  return safetyDbPromise;
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (detectPlatformRuntime() !== 'tauri-desktop') return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<T>(cmd, args);
  } catch {
    return null;
  }
}

/**
 * Mirrors the sealed workspace snapshot atomically to `<appDataDir>/workspace-local/workspace.json`
 * when running inside Tauri Desktop. No-op on Web/PWA/Android.
 */
export async function mirrorWorkspaceToDesktop(sealedState: WorkspaceState): Promise<boolean> {
  if (detectPlatformRuntime() !== 'tauri-desktop') return false;
  try {
    const json = JSON.stringify(sealedState);
    await tauriInvoke('save_local_snapshot', { json });
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the atomic desktop mirror (`workspace-local/workspace.json`) if available.
 * Used as automatic fallback recovery when WebView IndexedDB opens empty.
 */
export async function loadWorkspaceFromDesktopMirror(): Promise<WorkspaceState | null> {
  if (detectPlatformRuntime() !== 'tauri-desktop') return null;
  try {
    const raw = await tauriInvoke<string | null>('load_local_snapshot');
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.spaces)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Saves an automatic safety snapshot before destructive sync actions (keep-server, keep-local,
 * account switch, vault conflict resolution). Stored in dedicated `zurea-safety-backups-db`
 * and also mirrored atomically to disk on Tauri Desktop.
 */
export async function saveSafetyBackup(
  label: string,
  state: WorkspaceState,
  reason = 'sync-safety'
): Promise<SafetyBackupMeta> {
  const id = `sb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  const serialized = JSON.stringify(state);
  const sizeBytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(serialized).byteLength
      : serialized.length * 2;

  const record: SafetyBackupRecord = {
    id,
    label,
    reason,
    createdAt,
    sizeBytes,
    source: detectPlatformRuntime() === 'tauri-desktop' ? 'desktop' : 'indexeddb',
    state,
  };

  try {
    const db = await getSafetyDb();
    await db.put(STORE_SNAPSHOTS, record);

    // Prune older snapshots beyond MAX_SAFETY_BACKUPS
    const all = (await db.getAll(STORE_SNAPSHOTS)) as SafetyBackupRecord[];
    if (all.length > MAX_SAFETY_BACKUPS) {
      const sorted = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const toDelete = sorted.slice(MAX_SAFETY_BACKUPS);
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      for (const old of toDelete) {
        tx.store.delete(old.id);
      }
      await tx.done;
    }
  } catch {
    // Continue to desktop mirror if IndexedDB is unavailable
  }

  if (detectPlatformRuntime() === 'tauri-desktop') {
    await tauriInvoke('save_safety_backup', {
      id,
      label,
      json: JSON.stringify(record),
    });
  }

  return {
    id,
    label,
    reason,
    createdAt,
    sizeBytes,
    source: record.source,
  };
}

export async function listSafetyBackups(): Promise<SafetyBackupMeta[]> {
  const byId = new Map<string, SafetyBackupMeta>();

  try {
    const db = await getSafetyDb();
    const all = (await db.getAll(STORE_SNAPSHOTS)) as SafetyBackupRecord[];
    for (const r of all) {
      if (!r?.id) continue;
      byId.set(r.id, {
        id: r.id,
        label: r.label,
        reason: r.reason,
        createdAt: r.createdAt,
        sizeBytes: r.sizeBytes,
        source: r.source ?? 'indexeddb',
      });
    }
  } catch {
    // ignore
  }

  if (detectPlatformRuntime() === 'tauri-desktop') {
    const diskList = await tauriInvoke<
      Array<{ id: string; label: string; created_at: string; size_bytes: number }>
    >('list_safety_backups');
    if (Array.isArray(diskList)) {
      for (const item of diskList) {
        if (!item?.id || byId.has(item.id)) continue;
        byId.set(item.id, {
          id: item.id,
          label: item.label || item.id,
          createdAt: item.created_at,
          sizeBytes: item.size_bytes,
          source: 'desktop',
        });
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function loadSafetyBackupState(id: string): Promise<WorkspaceState | null> {
  try {
    const db = await getSafetyDb();
    const rec = (await db.get(STORE_SNAPSHOTS, id)) as SafetyBackupRecord | undefined;
    if (rec?.state) return rec.state;
  } catch {
    // fallback to desktop disk
  }

  if (detectPlatformRuntime() === 'tauri-desktop') {
    const raw = await tauriInvoke<string | null>('load_safety_backup', { id });
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<SafetyBackupRecord>;
        if (parsed.state) return parsed.state;
      } catch {
        // ignore
      }
    }
  }

  return null;
}

export async function deleteSafetyBackup(id: string): Promise<void> {
  try {
    const db = await getSafetyDb();
    await db.delete(STORE_SNAPSHOTS, id);
  } catch {
    // ignore
  }
  if (detectPlatformRuntime() === 'tauri-desktop') {
    await tauriInvoke('delete_safety_backup', { id });
  }
}

export async function downloadSafetyBackupJson(id: string, label?: string): Promise<boolean> {
  const state = await loadSafetyBackupState(id);
  if (!state || typeof document === 'undefined') return false;
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (label || id)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  a.href = url;
  a.download = `zurea-snapshot-${safeName || id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
