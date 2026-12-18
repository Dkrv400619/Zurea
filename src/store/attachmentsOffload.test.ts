import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDB } from 'idb';
import {
  canOffloadAttachments,
  getAttachmentBlob,
  getAttachmentRecord,
  isAttachmentEligibleForOffload,
  offloadSyncedAttachments,
  StoredAttachmentBlob,
} from './attachmentsDb';

async function seedAttachment(record: StoredAttachmentBlob): Promise<void> {
  const db = await openDB('zurea-attachments-db', 2, {
    upgrade(upgradeDb) {
      if (!upgradeDb.objectStoreNames.contains('blobs')) {
        upgradeDb.createObjectStore('blobs', { keyPath: 'id' });
      }
    },
  });
  await db.put('blobs', record);
  db.close();
}

async function clearAttachments(): Promise<void> {
  const db = await openDB('zurea-attachments-db', 2, {
    upgrade(upgradeDb) {
      if (!upgradeDb.objectStoreNames.contains('blobs')) {
        upgradeDb.createObjectStore('blobs', { keyPath: 'id' });
      }
    },
  });
  await db.clear('blobs');
  db.close();
}

describe('attachmentsDb safe offload', () => {
  beforeEach(async () => {
    await clearAttachments();
  });

  it('blocks offload in local mode or when unauthenticated without deleting any blobs', async () => {
    const syncedBlob = new Blob(['synced-binary-data'], { type: 'application/pdf' });
    await seedAttachment({
      id: 'att-synced-1',
      name: 'doc.pdf',
      mimeType: 'application/pdf',
      sizeBytes: syncedBlob.size,
      sha256: 'abc123',
      blob: syncedBlob,
      createdAt: '2026-12-18T00:00:00.000Z',
      syncStatus: 'synced',
    });

    expect(canOffloadAttachments({ connectionMode: 'local', isAuthenticated: true })).toBe(false);
    expect(canOffloadAttachments({ connectionMode: 'server', isAuthenticated: false })).toBe(false);

    const localResult = await offloadSyncedAttachments({
      connectionMode: 'local',
      isAuthenticated: true,
    });
    expect(localResult.blockedReason).toBe('LOCAL_MODE_OR_UNAUTHENTICATED');
    expect(localResult.offloadedCount).toBe(0);

    const unauthResult = await offloadSyncedAttachments({
      connectionMode: 'server',
      isAuthenticated: false,
    });
    expect(unauthResult.blockedReason).toBe('LOCAL_MODE_OR_UNAUTHENTICATED');
    expect(unauthResult.offloadedCount).toBe(0);

    // Blob must remain completely intact
    const stillPresent = await getAttachmentBlob('att-synced-1');
    expect(stillPresent?.blob).not.toBeNull();
  });

  it('offloads ONLY synced attachments and preserves metadata while keeping pending/error blobs intact', async () => {
    const syncedBlob = new Blob(['synced-file-bytes-12345'], { type: 'image/png' });
    const pendingBlob = new Blob(['pending-upload-bytes'], { type: 'image/jpeg' });
    const errorBlob = new Blob(['failed-upload-bytes'], { type: 'text/plain' });

    await seedAttachment({
      id: 'att-synced',
      name: 'photo.png',
      mimeType: 'image/png',
      sizeBytes: syncedBlob.size,
      sha256: 'sha-synced',
      blob: syncedBlob,
      createdAt: '2026-12-18T00:00:00.000Z',
      syncStatus: 'synced',
    });
    await seedAttachment({
      id: 'att-pending',
      name: 'local-only.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: pendingBlob.size,
      sha256: 'sha-pending',
      blob: pendingBlob,
      createdAt: '2026-12-18T00:00:00.000Z',
      syncStatus: 'local',
    });
    await seedAttachment({
      id: 'att-error',
      name: 'retry.txt',
      mimeType: 'text/plain',
      sizeBytes: errorBlob.size,
      sha256: 'sha-error',
      blob: errorBlob,
      createdAt: '2026-12-18T00:00:00.000Z',
      syncStatus: 'error',
    });

    expect(isAttachmentEligibleForOffload(await getAttachmentRecord('att-synced'))).toBe(true);
    expect(isAttachmentEligibleForOffload(await getAttachmentRecord('att-pending'))).toBe(false);
    expect(isAttachmentEligibleForOffload(await getAttachmentRecord('att-error'))).toBe(false);

    const res = await offloadSyncedAttachments({
      connectionMode: 'server',
      isAuthenticated: true,
    });

    expect(res.blockedReason).toBeUndefined();
    expect(res.offloadedCount).toBe(1);
    expect(res.freedBytes).toBe(syncedBlob.size);
    expect(res.skippedCount).toBe(2);

    // Synced record has blob cleared, metadata preserved, and getAttachmentBlob returns undefined (triggering on-demand fetch)
    const offloadedMeta = await getAttachmentRecord('att-synced');
    expect(offloadedMeta?.offloaded).toBe(true);
    expect(offloadedMeta?.blob).toBeNull();
    expect(offloadedMeta?.name).toBe('photo.png');
    expect(offloadedMeta?.sha256).toBe('sha-synced');
    expect(await getAttachmentBlob('att-synced')).toBeUndefined();

    // Pending & error blobs MUST remain intact
    expect((await getAttachmentBlob('att-pending'))?.blob).not.toBeNull();
    expect((await getAttachmentBlob('att-error'))?.blob).not.toBeNull();
  });
});
