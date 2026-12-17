import { DocumentItem } from '../../types/workspace';
import { isDocumentProtected } from '../security/vaultCrypto';
import { useKnowledgeStore } from '../../store/stores/useKnowledgeStore';
import {
  computeContentHash,
  computeTextDiff,
  countPlainWords,
  extractPlainBlocks,
} from './textDiff';
import {
  appendEditLogEntry,
  getLocalDateKey,
  hasDailyVersionForDate,
  syncDailyVersionToServer,
  upsertDailyVersion,
} from '../../store/historyDb';

export interface CommittedDocSnapshot {
  documentId: string;
  title: string;
  content: string;
  contentHash: string;
  updatedAt: string;
}

const DEBOUNCE_MS = 5000;

const snapshotsByDocId = new Map<string, CommittedDocSnapshot>();
const pendingDocs = new Map<string, DocumentItem>();
const pendingTimers = new Map<string, number>();
const syncTimers = new Map<string, number>();

let lifecycleBound = false;

function ensureLifecycleFlush(): void {
  if (lifecycleBound || typeof window === 'undefined') return;
  lifecycleBound = true;

  const flushAll = () => {
    void flushAllPendingCaptures();
  };

  window.addEventListener('beforeunload', flushAll);
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAll();
    }
  });
}

function isIgnoredForHistory(doc: DocumentItem | null | undefined): boolean {
  if (!doc || doc.isTutorial || doc.deletedAt) return true;
  const spaces = useKnowledgeStore.getState().spaces;
  return isDocumentProtected(doc, spaces);
}

/**
 * Registers the baseline snapshot in memory when a document is opened.
 * Completely ignores tutorial sandbox documents (`isTutorial: true`) and Vault-protected documents.
 */
export function registerOpenDocument(doc: DocumentItem | null | undefined): void {
  if (isIgnoredForHistory(doc) || !doc) return;
  ensureLifecycleFlush();

  if (!snapshotsByDocId.has(doc.id)) {
    snapshotsByDocId.set(doc.id, {
      documentId: doc.id,
      title: doc.title,
      content: doc.content,
      contentHash: computeContentHash(doc.title, doc.content),
      updatedAt: doc.updatedAt || doc.createdAt || new Date().toISOString(),
    });
  }
}

/**
 * Schedules a 5-second debounced history capture after the user stops typing.
 * Does not block TipTap keystrokes.
 */
export function scheduleDocumentEditCapture(doc: DocumentItem | null | undefined): void {
  if (isIgnoredForHistory(doc) || !doc) return;
  ensureLifecycleFlush();

  if (!snapshotsByDocId.has(doc.id)) {
    registerOpenDocument(doc);
  }

  pendingDocs.set(doc.id, doc);

  const existingTimer = pendingTimers.get(doc.id);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }

  const timerId = window.setTimeout(() => {
    pendingTimers.delete(doc.id);
    const latestDoc = pendingDocs.get(doc.id);
    pendingDocs.delete(doc.id);
    if (latestDoc) {
      void commitDocumentCapture(latestDoc);
    }
  }, DEBOUNCE_MS);

  pendingTimers.set(doc.id, timerId);
}

/**
 * Immediately commits any pending debounced edit for a specific document
 * (called when switching away from a document or before opening the History drawer).
 */
export async function flushDocumentEditCapture(documentId: string): Promise<void> {
  const existingTimer = pendingTimers.get(documentId);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    pendingTimers.delete(documentId);
  }
  const latestDoc = pendingDocs.get(documentId);
  pendingDocs.delete(documentId);
  if (latestDoc) {
    await commitDocumentCapture(latestDoc);
  }
}

export async function flushAllPendingCaptures(): Promise<void> {
  const docIds = Array.from(pendingDocs.keys());
  await Promise.all(docIds.map((id) => flushDocumentEditCapture(id)));
}

function scheduleBackgroundVersionSync(
  documentId: string,
  version: Awaited<ReturnType<typeof upsertDailyVersion>>
): void {
  const prev = syncTimers.get(documentId);
  if (prev !== undefined) {
    window.clearTimeout(prev);
  }
  const t = window.setTimeout(() => {
    syncTimers.delete(documentId);
    void syncDailyVersionToServer(version);
  }, 1500);
  syncTimers.set(documentId, t);
}

async function commitDocumentCapture(doc: DocumentItem): Promise<void> {
  if (isIgnoredForHistory(doc)) return;

  const currentHash = computeContentHash(doc.title, doc.content);
  const prev = snapshotsByDocId.get(doc.id);

  // 1. Ignore if nothing actually changed
  if (prev && prev.contentHash === currentHash) {
    return;
  }

  const nowIso = new Date().toISOString();
  const todayKey = getLocalDateKey();

  // 2. First-of-day baseline version:
  // Only created ONCE per day — storing the state BEFORE today's first edit,
  // so after multiple edits today, the user can always revert to how the note
  // looked before they started editing today.
  const alreadyHasTodayBaseline = await hasDailyVersionForDate(doc.id, todayKey);
  if (!alreadyHasTodayBaseline) {
    const baselineTitle = prev ? prev.title : doc.title;
    const baselineContent = prev ? prev.content : doc.content;
    const baselineHash = prev ? prev.contentHash : currentHash;
    const baselinePlain = extractPlainBlocks(baselineContent);

    const todayBaseline = await upsertDailyVersion({
      documentId: doc.id,
      dateKey: todayKey,
      title: baselineTitle,
      content: baselineContent,
      contentHash: baselineHash,
      wordCount: countPlainWords(baselinePlain),
      updatedAt: nowIso,
      synced: false,
    });
    scheduleBackgroundVersionSync(doc.id, todayBaseline);
  }

  // 3. Compute diff & record Edit Log entry for today (with before/after snapshots for block/state restore)
  if (prev) {
    const prevPlain = extractPlainBlocks(prev.content);
    const nextPlain = extractPlainBlocks(doc.content);
    const titleChanged = prev.title !== doc.title;
    const diff = computeTextDiff(prevPlain, nextPlain, { titleChanged });

    await appendEditLogEntry({
      documentId: doc.id,
      dateKey: todayKey,
      timestamp: nowIso,
      changeType: diff.changeType,
      titleBefore: titleChanged ? prev.title : undefined,
      titleAfter: titleChanged ? doc.title : undefined,
      removedExcerpt: diff.removedExcerpt,
      addedExcerpt: diff.addedExcerpt,
      charsAdded: diff.charsAdded,
      charsRemoved: diff.charsRemoved,
      snapshotBeforeTitle: prev.title,
      snapshotBeforeContent: prev.content,
      snapshotAfterTitle: doc.title,
      snapshotAfterContent: doc.content,
    });
  }

  // Update in-memory baseline snapshot for the next edit diff
  snapshotsByDocId.set(doc.id, {
    documentId: doc.id,
    title: doc.title,
    content: doc.content,
    contentHash: currentHash,
    updatedAt: nowIso,
  });
}

/**
 * Records a restoration event (from a Daily Version or from an Edit Log entry)
 * without overwriting today's start-of-day baseline, and keeps snapshots so the
 * restore itself can also be undone from today's log.
 */
export async function recordDocumentRestore(
  restoredDoc: DocumentItem,
  description: string,
  previousDoc?: { title: string; content: string }
): Promise<void> {
  if (!restoredDoc || restoredDoc.isTutorial) return;

  // Cancel any stale pending debounce for this doc
  const existingTimer = pendingTimers.get(restoredDoc.id);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    pendingTimers.delete(restoredDoc.id);
  }
  pendingDocs.delete(restoredDoc.id);

  const nowIso = new Date().toISOString();
  const todayKey = getLocalDateKey();
  const hash = computeContentHash(restoredDoc.title, restoredDoc.content);

  // If no daily baseline exists for today yet, preserve the pre-restore state as today's baseline
  const alreadyHasTodayBaseline = await hasDailyVersionForDate(restoredDoc.id, todayKey);
  if (!alreadyHasTodayBaseline && previousDoc) {
    const prevPlain = extractPlainBlocks(previousDoc.content);
    const todayBaseline = await upsertDailyVersion({
      documentId: restoredDoc.id,
      dateKey: todayKey,
      title: previousDoc.title,
      content: previousDoc.content,
      contentHash: computeContentHash(previousDoc.title, previousDoc.content),
      wordCount: countPlainWords(prevPlain),
      updatedAt: nowIso,
      synced: false,
    });
    scheduleBackgroundVersionSync(restoredDoc.id, todayBaseline);
  }

  await appendEditLogEntry({
    documentId: restoredDoc.id,
    dateKey: todayKey,
    timestamp: nowIso,
    changeType: 'restored',
    removedExcerpt: '',
    addedExcerpt: description,
    charsAdded: 0,
    charsRemoved: 0,
    snapshotBeforeTitle: previousDoc?.title,
    snapshotBeforeContent: previousDoc?.content,
    snapshotAfterTitle: restoredDoc.title,
    snapshotAfterContent: restoredDoc.content,
  });

  snapshotsByDocId.set(restoredDoc.id, {
    documentId: restoredDoc.id,
    title: restoredDoc.title,
    content: restoredDoc.content,
    contentHash: hash,
    updatedAt: nowIso,
  });
}
