import { openDB, IDBPDatabase } from 'idb';

const ATTACH_DB_NAME = 'zurea-attachments-db';
const ATTACH_DB_VERSION = 1;
const STORE_BLOBS = 'blobs';

export interface StoredAttachmentBlob {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  blob: Blob;
  createdAt: string;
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
  };
  await db.put(STORE_BLOBS, record);
  return { sha256, sizeBytes: file.size, mimeType };
}

export async function getAttachmentBlob(id: string): Promise<StoredAttachmentBlob | undefined> {
  const db = await getAttachDb();
  return (await db.get(STORE_BLOBS, id)) as StoredAttachmentBlob | undefined;
}

export async function deleteAttachmentBlob(id: string): Promise<void> {
  const db = await getAttachDb();
  await db.delete(STORE_BLOBS, id);
}
