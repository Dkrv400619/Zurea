import { openDB } from 'idb';
import {
  isAttachmentEligibleForOffload,
  listAllAttachmentBlobs,
} from '../../store/attachmentsDb';

export interface LocalStorageBreakdown {
  totalBytes: number;
  notesBytes: number;
  attachmentsBytes: number;
  historyBytes: number;
  attachmentsTotalCount: number;
  attachmentsCachedCount: number;
  attachmentsOffloadedCount: number;
  attachmentsOffloadableCount: number;
  attachmentsOffloadableBytes: number;
  attachmentsPendingCount: number;
  dailyVersionsCount: number;
  editLogsCount: number;
  browserEstimateUsageBytes?: number;
  browserEstimateQuotaBytes?: number;
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

function estimateJsonBytes(value: unknown): number {
  try {
    const str = JSON.stringify(value);
    if (!str) return 0;
    return typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(str).byteLength
      : str.length * 2;
  } catch {
    return 0;
  }
}

async function measureWorkspaceDbBytes(): Promise<number> {
  try {
    const db = await openDB('zurea-workspace-db');
    const storeNames = Array.from(db.objectStoreNames);
    let total = 0;
    for (const store of storeNames) {
      try {
        const all = await db.getAll(store);
        total += estimateJsonBytes(all);
      } catch {
        // ignore store read error
      }
    }
    db.close();
    return total;
  } catch {
    return 0;
  }
}

async function measureHistoryDb(): Promise<{
  bytes: number;
  dailyVersionsCount: number;
  editLogsCount: number;
}> {
  try {
    const db = await openDB('zurea-history-db');
    let bytes = 0;
    let dailyVersionsCount = 0;
    let editLogsCount = 0;

    if (db.objectStoreNames.contains('daily_versions')) {
      const versions = await db.getAll('daily_versions');
      dailyVersionsCount = versions.length;
      bytes += estimateJsonBytes(versions);
    }
    if (db.objectStoreNames.contains('edit_logs')) {
      const logs = await db.getAll('edit_logs');
      editLogsCount = logs.length;
      bytes += estimateJsonBytes(logs);
    }
    db.close();
    return { bytes, dailyVersionsCount, editLogsCount };
  } catch {
    return { bytes: 0, dailyVersionsCount: 0, editLogsCount: 0 };
  }
}

export async function collectLocalStorageStats(): Promise<LocalStorageBreakdown> {
  const [notesBytes, attachments, history, estimate] = await Promise.all([
    measureWorkspaceDbBytes(),
    listAllAttachmentBlobs(),
    measureHistoryDb(),
    typeof navigator !== 'undefined' && navigator.storage?.estimate
      ? navigator.storage.estimate().catch(() => undefined)
      : Promise.resolve(undefined),
  ]);

  let attachmentsBytes = 0;
  let attachmentsCachedCount = 0;
  let attachmentsOffloadedCount = 0;
  let attachmentsOffloadableCount = 0;
  let attachmentsOffloadableBytes = 0;
  let attachmentsPendingCount = 0;

  for (const att of attachments) {
    if (!att) continue;
    if (att.offloaded || !att.blob) {
      attachmentsOffloadedCount++;
      continue;
    }
    const sz = att.blob.size ?? att.sizeBytes ?? 0;
    attachmentsBytes += sz;
    attachmentsCachedCount++;

    if (isAttachmentEligibleForOffload(att)) {
      attachmentsOffloadableCount++;
      attachmentsOffloadableBytes += sz;
    } else if (att.syncStatus !== 'synced') {
      attachmentsPendingCount++;
    }
  }

  const calculatedTotal = notesBytes + attachmentsBytes + history.bytes;
  const browserUsage =
    typeof estimate?.usage === 'number' && Number.isFinite(estimate.usage)
      ? estimate.usage
      : undefined;
  const browserQuota =
    typeof estimate?.quota === 'number' && Number.isFinite(estimate.quota)
      ? estimate.quota
      : undefined;

  return {
    totalBytes: calculatedTotal > 0 ? calculatedTotal : browserUsage ?? 0,
    notesBytes,
    attachmentsBytes,
    historyBytes: history.bytes,
    attachmentsTotalCount: attachments.length,
    attachmentsCachedCount,
    attachmentsOffloadedCount,
    attachmentsOffloadableCount,
    attachmentsOffloadableBytes,
    attachmentsPendingCount,
    dailyVersionsCount: history.dailyVersionsCount,
    editLogsCount: history.editLogsCount,
    browserEstimateUsageBytes: browserUsage,
    browserEstimateQuotaBytes: browserQuota,
  };
}
