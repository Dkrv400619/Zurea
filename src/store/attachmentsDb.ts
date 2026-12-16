import { openDB, IDBPDatabase } from 'idb';
import { httpBinaryRequest } from '../core/http/httpClient';

const ATTACH_DB_NAME = 'zurea-attachments-db';
const ATTACH_DB_VERSION = 2;
const STORE_BLOBS = 'blobs';

export type AttachmentSyncStatus = 'local' | 'synced' | 'error';

export interface StoredAttachmentBlob {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  blob: Blob;
  createdAt: string;
  syncStatus?: AttachmentSyncStatus;
}

interface AttachmentAuthBridge {
  getAccessToken: () => string | null;
  onUnauthorized?: () => Promise<string | null>;
}

let authBridge: AttachmentAuthBridge | null = null;
const inFlightUploads = new Set<string>();

export function configureAttachmentSyncAuth(bridge: AttachmentAuthBridge | null): void {
  authBridge = bridge;
}

let attachDbPromise: Promise<IDBPDatabase> | null = null;

function getAttachDb(): Promise<IDBPDatabase> {
  if (!attachDbPromise) {
    attachDbPromise = openDB(ATTACH_DB_NAME, ATTACH_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
        }
      },
    });
  }
  return attachDbPromise;
}

export async function computeFileSha256(file: Blob): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  return `local-${file.size}-${Date.now().toString(16)}`;
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

export async function syncAttachmentToServer(id: string): Promise<boolean> {
  if (!authBridge || !isOnline()) return false;
  const accessToken = authBridge.getAccessToken();
  if (!accessToken) return false;
  if (inFlightUploads.has(id)) return false;

  const db = await getAttachDb();
  const record = (await db.get(STORE_BLOBS, id)) as StoredAttachmentBlob | undefined;
  if (!record) return false;
  if (record.syncStatus === 'synced') return true;

  inFlightUploads.add(id);
  try {
    // 1. Check if server already has this attachment (avoids duplicate upload)
    const headRes = await httpBinaryRequest(`/attachments/${encodeURIComponent(id)}`, {
      method: 'HEAD',
      accessToken,
      onUnauthorized: authBridge.onUnauthorized,
      timeoutMs: 10000,
    });

    if (headRes.ok) {
      await db.put(STORE_BLOBS, { ...record, syncStatus: 'synced' as const });
      return true;
    }

    // 2. Upload raw binary stream
    const uploadRes = await httpBinaryRequest(`/attachments/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: record.blob,
      headers: {
        'Content-Type': record.mimeType || 'application/octet-stream',
        'X-Attachment-Name': encodeURIComponent(record.name || 'anexo'),
        'X-Attachment-Sha256': record.sha256 || '',
      },
      accessToken,
      onUnauthorized: authBridge.onUnauthorized,
      timeoutMs: 60000,
    });

    if (uploadRes.ok) {
      await db.put(STORE_BLOBS, { ...record, syncStatus: 'synced' as const });
      return true;
    }

    await db.put(STORE_BLOBS, { ...record, syncStatus: 'error' as const });
    return false;
  } catch {
    try {
      await db.put(STORE_BLOBS, { ...record, syncStatus: 'error' as const });
    } catch {
      // ignore
    }
    return false;
  } finally {
    inFlightUploads.delete(id);
  }
}

export async function flushPendingAttachments(): Promise<void> {
  if (!authBridge || !isOnline()) return;
  const accessToken = authBridge.getAccessToken();
  if (!accessToken) return;

  try {
    const db = await getAttachDb();
    const all = (await db.getAll(STORE_BLOBS)) as StoredAttachmentBlob[];
    const pending = all.filter((item) => item && item.syncStatus !== 'synced');
    for (const item of pending) {
      if (!isOnline()) break;
      await syncAttachmentToServer(item.id);
    }
  } catch {
    // ignore transient flush failures
  }
}

export async function saveAttachmentBlob(
  id: string,
  file: File
): Promise<{ sha256: string; sizeBytes: number; mimeType: string }> {
  const sha256 = await computeFileSha256(file);
  const mimeType = file.type || 'application/octet-stream';
  const db = await getAttachDb();
  const record: StoredAttachmentBlob = {
    id,
    name: file.name,
    mimeType,
    sizeBytes: file.size,
    sha256,
    blob: file,
    createdAt: new Date().toISOString(),
    syncStatus: 'local',
  };
  await db.put(STORE_BLOBS, record);

  // Trigger background upload if authenticated & online
  if (authBridge?.getAccessToken() && isOnline()) {
    syncAttachmentToServer(id).catch(() => {});
  }

  return { sha256, sizeBytes: file.size, mimeType };
}

export async function getAttachmentBlob(id: string): Promise<StoredAttachmentBlob | undefined> {
  const db = await getAttachDb();
  const raw = (await db.get(STORE_BLOBS, id)) as StoredAttachmentBlob | undefined;
  if (!raw) return undefined;
  return {
    ...raw,
    syncStatus: raw.syncStatus ?? 'local',
  };
}

export async function getOrFetchAttachmentBlob(
  id: string,
  fallbackMeta?: { name?: string; mimeType?: string }
): Promise<StoredAttachmentBlob | undefined> {
  const local = await getAttachmentBlob(id);
  if (local) return local;

  if (!authBridge || !isOnline()) return undefined;
  const accessToken = authBridge.getAccessToken();
  if (!accessToken) return undefined;

  try {
    const res = await httpBinaryRequest(`/attachments/${encodeURIComponent(id)}`, {
      method: 'GET',
      accessToken,
      onUnauthorized: authBridge.onUnauthorized,
      timeoutMs: 60000,
    });
    if (!res.ok) return undefined;

    const blob = await res.blob();
    const mimeType =
      res.headers.get('content-type')?.split(';')[0].trim() ||
      fallbackMeta?.mimeType ||
      blob.type ||
      'application/octet-stream';
    const etag = res.headers.get('etag')?.replace(/"/g, '').trim() || '';
    const sha256 = /^[a-f0-9]{64}$/i.test(etag) ? etag : await computeFileSha256(blob);

    let name = fallbackMeta?.name || id;
    const disposition = res.headers.get('content-disposition') || '';
    const utf8Match = disposition.match(/filename\*=UTF-8''([^;\s]+)/i);
    if (utf8Match?.[1]) {
      try {
        name = decodeURIComponent(utf8Match[1]);
      } catch {
        name = utf8Match[1];
      }
    } else {
      const asciiMatch = disposition.match(/filename="([^"]+)"/i);
      if (asciiMatch?.[1]) name = asciiMatch[1];
    }

    const record: StoredAttachmentBlob = {
      id,
      name,
      mimeType,
      sizeBytes: blob.size,
      sha256,
      blob,
      createdAt: new Date().toISOString(),
      syncStatus: 'synced',
    };

    const db = await getAttachDb();
    await db.put(STORE_BLOBS, record);
    return record;
  } catch {
    return undefined;
  }
}

export async function deleteAttachmentBlob(id: string): Promise<void> {
  const db = await getAttachDb();
  await db.delete(STORE_BLOBS, id);
}

export async function listAllAttachmentBlobs(): Promise<StoredAttachmentBlob[]> {
  try {
    const db = await getAttachDb();
    return (await db.getAll(STORE_BLOBS)) as StoredAttachmentBlob[];
  } catch {
    return [];
  }
}

export async function restoreAttachmentBlob(
  record: Omit<StoredAttachmentBlob, 'syncStatus'>
): Promise<void> {
  const db = await getAttachDb();
  await db.put(STORE_BLOBS, {
    ...record,
    syncStatus: 'local' as const,
  });
}
