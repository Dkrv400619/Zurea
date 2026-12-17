import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  computeContentHash,
  computeTextDiff,
  extractPlainBlocks,
} from './textDiff';
import {
  addDaysToDateKey,
  appendEditLogEntry,
  getDailyVersionsForDocument,
  getLocalDateKey,
  getTodayEditLogsForDocument,
  pruneExpiredDailyVersions,
  prunePreviousDayEditLogs,
  upsertDailyVersion,
} from '../../store/historyDb';

describe('textDiff & content hash', () => {
  it('produces identical hash for unchanged title+content and detects added/removed/modified text', () => {
    const h1 = computeContentHash('Nota A', '<p>Olá mundo</p>');
    const h2 = computeContentHash('Nota A', '<p>Olá mundo</p>');
    const h3 = computeContentHash('Nota A', '<p>Olá mundo editado</p>');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);

    const added = computeTextDiff(
      extractPlainBlocks('<p>Linha 1</p>'),
      extractPlainBlocks('<p>Linha 1</p><p>Linha 2 adicionada</p>')
    );
    expect(added.changeType).toBe('added');
    expect(added.addedExcerpt).toContain('Linha 2 adicionada');
    expect(added.charsAdded).toBeGreaterThan(0);

    const removed = computeTextDiff(
      extractPlainBlocks('<p>Manter</p><p>Texto apagado</p>'),
      extractPlainBlocks('<p>Manter</p>')
    );
    expect(removed.changeType).toBe('removed');
    expect(removed.removedExcerpt).toContain('Texto apagado');

    const modified = computeTextDiff(
      extractPlainBlocks('<p>O gato dorme</p>'),
      extractPlainBlocks('<p>O cachorro corre</p>')
    );
    expect(modified.changeType).toBe('modified');
    expect(modified.removedExcerpt.length).toBeGreaterThan(0);
    expect(modified.addedExcerpt.length).toBeGreaterThan(0);
  });
});

describe('historyDb (fake-indexeddb)', () => {
  it('consolidates multiple upserts on the same day into 1 daily version and stores multiple today edit logs', async () => {
    const docId = 'doc-hist-1';
    const today = getLocalDateKey();

    await upsertDailyVersion({
      documentId: docId,
      dateKey: today,
      title: 'v1',
      content: '<p>primeira</p>',
      contentHash: computeContentHash('v1', '<p>primeira</p>'),
      wordCount: 1,
      updatedAt: '2026-12-17T10:00:00.000Z',
    });
    await upsertDailyVersion({
      documentId: docId,
      dateKey: today,
      title: 'v2',
      content: '<p>segunda</p>',
      contentHash: computeContentHash('v2', '<p>segunda</p>'),
      wordCount: 1,
      updatedAt: '2026-12-17T11:00:00.000Z',
    });

    const versions = await getDailyVersionsForDocument(docId);
    expect(versions).toHaveLength(1);
    expect(versions[0].title).toBe('v2');

    await appendEditLogEntry({
      documentId: docId,
      dateKey: today,
      timestamp: '2026-12-17T10:05:00.000Z',
      changeType: 'added',
      removedExcerpt: '',
      addedExcerpt: 'trecho 1',
      charsAdded: 8,
      charsRemoved: 0,
    });
    await appendEditLogEntry({
      documentId: docId,
      dateKey: today,
      timestamp: '2026-12-17T11:05:00.000Z',
      changeType: 'modified',
      removedExcerpt: 'trecho 1',
      addedExcerpt: 'trecho 2',
      charsAdded: 8,
      charsRemoved: 8,
    });

    const logs = await getTodayEditLogsForDocument(docId);
    expect(logs).toHaveLength(2);
  });

  it('prunes daily versions older than 15 days and wipes edit logs from previous days', async () => {
    const docId = 'doc-prune-1';
    const today = getLocalDateKey();
    const expiredDay = addDaysToDateKey(today, -20);
    const validDay = addDaysToDateKey(today, -5);
    const yesterday = addDaysToDateKey(today, -1);

    await upsertDailyVersion({
      documentId: docId,
      dateKey: expiredDay,
      title: 'Expirada',
      content: '<p>antiga</p>',
      contentHash: 'h-exp',
      wordCount: 1,
      updatedAt: '2026-11-01T10:00:00.000Z',
    });
    await upsertDailyVersion({
      documentId: docId,
      dateKey: validDay,
      title: 'Recente',
      content: '<p>ok</p>',
      contentHash: 'h-ok',
      wordCount: 1,
      updatedAt: '2026-12-12T10:00:00.000Z',
    });

    await appendEditLogEntry({
      documentId: docId,
      dateKey: yesterday,
      timestamp: '2026-12-16T10:00:00.000Z',
      changeType: 'added',
      removedExcerpt: '',
      addedExcerpt: 'log de ontem',
      charsAdded: 12,
      charsRemoved: 0,
    });

    const removedVersions = await pruneExpiredDailyVersions();
    const removedLogs = await prunePreviousDayEditLogs();

    expect(removedVersions).toBeGreaterThanOrEqual(1);
    expect(removedLogs).toBeGreaterThanOrEqual(1);

    const remainingVersions = await getDailyVersionsForDocument(docId);
    expect(remainingVersions.some((v) => v.dateKey === expiredDay)).toBe(false);
    expect(remainingVersions.some((v) => v.dateKey === validDay)).toBe(true);
  });
});
