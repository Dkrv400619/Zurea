import { Router, Response } from 'express';
import { db } from '../db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const documentVersionsRouter = Router();
documentVersionsRouter.use(requireAuth);

const RETENTION_DAYS = 15;
const DATE_KEY_RX = /^\d{4}-\d{2}-\d{2}$/;

function getRetentionCutoffDateKey(): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() - RETENTION_DAYS);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Purges expired daily versions older than 15 days across all users (or a specific user).
 */
export function pruneExpiredServerDailyVersions(userId?: string): void {
  try {
    const cutoff = getRetentionCutoffDateKey();
    if (userId) {
      db.prepare(
        'DELETE FROM document_daily_versions WHERE user_id = ? AND date_key < ?'
      ).run(userId, cutoff);
    } else {
      db.prepare('DELETE FROM document_daily_versions WHERE date_key < ?').run(cutoff);
    }
  } catch (err) {
    console.warn('[Zurea History] Failed to prune expired daily versions:', err);
  }
}

interface DailyVersionRow {
  document_id: string;
  date_key: string;
  title: string;
  content: string;
  content_hash: string;
  word_count: number;
  updated_at: string;
}

// GET /api/documents/:documentId/versions
documentVersionsRouter.get(
  '/documents/:documentId/versions',
  (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const documentId = String(req.params.documentId || '').trim();
    if (!documentId || documentId.length > 160) {
      res.status(400).json({ error: 'ID de documento inválido.' });
      return;
    }

    pruneExpiredServerDailyVersions(userId);

    const rows = db
      .prepare(
        `SELECT document_id, date_key, title, content, content_hash, word_count, updated_at
         FROM document_daily_versions
         WHERE user_id = ? AND document_id = ?
         ORDER BY date_key DESC`
      )
      .all(userId, documentId) as unknown as DailyVersionRow[];

    res.json({
      versions: rows.map((r) => ({
        documentId: r.document_id,
        dateKey: r.date_key,
        title: r.title,
        content: r.content,
        contentHash: r.content_hash,
        wordCount: r.word_count,
        updatedAt: r.updated_at,
      })),
    });
  }
);

// PUT /api/documents/:documentId/versions/:dateKey
documentVersionsRouter.put(
  '/documents/:documentId/versions/:dateKey',
  (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const documentId = String(req.params.documentId || '').trim();
    const dateKey = String(req.params.dateKey || '').trim();

    if (!documentId || documentId.length > 160) {
      res.status(400).json({ error: 'ID de documento inválido.' });
      return;
    }
    if (!DATE_KEY_RX.test(dateKey)) {
      res.status(400).json({ error: 'dateKey inválido. Use YYYY-MM-DD.' });
      return;
    }

    const cutoff = getRetentionCutoffDateKey();
    if (dateKey < cutoff) {
      res.status(200).json({ skipped: true, reason: 'expired' });
      return;
    }

    const body = req.body as {
      title?: unknown;
      content?: unknown;
      contentHash?: unknown;
      wordCount?: unknown;
      updatedAt?: unknown;
    };

    const title = typeof body?.title === 'string' ? body.title.slice(0, 500) : '';
    const content = typeof body?.content === 'string' ? body.content : '';
    const contentHash =
      typeof body?.contentHash === 'string' && body.contentHash.trim()
        ? body.contentHash.trim().slice(0, 128)
        : '';
    const wordCount =
      typeof body?.wordCount === 'number' && Number.isFinite(body.wordCount)
        ? Math.max(0, Math.floor(body.wordCount))
        : 0;
    const updatedAt =
      typeof body?.updatedAt === 'string' && !Number.isNaN(Date.parse(body.updatedAt))
        ? body.updatedAt
        : new Date().toISOString();

    if (!contentHash) {
      res.status(400).json({ error: 'contentHash é obrigatório.' });
      return;
    }

    // First-of-day baseline per (user_id, document_id, date_key):
    // Keep the earliest pre-edit snapshot of the day so later edits never overwrite it
    db.prepare(
      `INSERT INTO document_daily_versions
        (user_id, document_id, date_key, title, content, content_hash, word_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, document_id, date_key) DO UPDATE SET
         title = excluded.title,
         content = excluded.content,
         content_hash = excluded.content_hash,
         word_count = excluded.word_count,
         updated_at = excluded.updated_at
       WHERE excluded.updated_at < document_daily_versions.updated_at`
    ).run(userId, documentId, dateKey, title, content, contentHash, wordCount, updatedAt);

    res.json({ ok: true, documentId, dateKey, updatedAt });
  }
);

// DELETE /api/documents/:documentId/versions/:dateKey
documentVersionsRouter.delete(
  '/documents/:documentId/versions/:dateKey',
  (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const documentId = String(req.params.documentId || '').trim();
    const dateKey = String(req.params.dateKey || '').trim();

    if (!documentId || !DATE_KEY_RX.test(dateKey)) {
      res.status(400).json({ error: 'Parâmetros inválidos.' });
      return;
    }

    const result = db
      .prepare(
        `DELETE FROM document_daily_versions
         WHERE user_id = ? AND document_id = ? AND date_key = ?`
      )
      .run(userId, documentId, dateKey);

    res.json({ ok: true, deleted: Number(result.changes || 0) > 0 });
  }
);
