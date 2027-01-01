import { Router, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from '../db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { AnyWorkspaceState, mergeWorkspaceStates } from '../mergeWorkspace.js';

export const workspaceRouter = Router();

workspaceRouter.use(requireAuth);

const syncBodySchema = z.object({
  baseVersion: z.number().int().min(0),
  state: z.record(z.string(), z.unknown()),
  forceReplace: z.boolean().optional(),
});

const backupCreateSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
});

const MAX_BACKUPS_PER_USER = 30;

function createServerBackup(
  userId: string,
  label: string,
  version: number,
  dataJson: string
): { id: string; label: string; version: number; sizeBytes: number; createdAt: string } {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const sizeBytes = Buffer.byteLength(dataJson, 'utf8');

  db.prepare(
    `INSERT INTO backups (id, user_id, label, version, size_bytes, data_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, label, version, sizeBytes, dataJson, now);

  // Prune old backups beyond limit
  db.prepare(
    `DELETE FROM backups
     WHERE user_id = ?
       AND id NOT IN (
         SELECT id FROM backups WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
       )`
  ).run(userId, userId, MAX_BACKUPS_PER_USER);

  return { id, label, version, sizeBytes, createdAt: now };
}

workspaceRouter.get('/workspace/version', (req: AuthenticatedRequest, res: Response) => {
  const userId = req.auth!.userId;
  const row = db
    .prepare('SELECT version, updated_at FROM workspaces WHERE user_id = ?')
    .get(userId) as { version: number; updated_at: string } | undefined;

  res.json({
    version: row?.version ?? 0,
    updatedAt: row?.updated_at ?? null,
  });
});

workspaceRouter.get('/workspace', (req: AuthenticatedRequest, res: Response) => {
  const userId = req.auth!.userId;
  const row = db
    .prepare('SELECT version, data_json, updated_at FROM workspaces WHERE user_id = ?')
    .get(userId) as { version: number; data_json: string; updated_at: string } | undefined;

  if (!row) {
    res.json({ version: 0, updatedAt: null, state: null });
    return;
  }

  try {
    res.json({
      version: row.version,
      updatedAt: row.updated_at,
      state: JSON.parse(row.data_json),
    });
  } catch {
    res.status(500).json({ error: 'Falha ao ler o workspace salvo no servidor.' });
  }
});

workspaceRouter.put('/workspace/sync', (req: AuthenticatedRequest, res: Response) => {
  const parsed = syncBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload de sincronização inválido.' });
    return;
  }

  const userId = req.auth!.userId;
  const { baseVersion, state: clientState, forceReplace } = parsed.data;
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT version, data_json FROM workspaces WHERE user_id = ?')
    .get(userId) as { version: number; data_json: string } | undefined;

  if (!existing) {
    const json = JSON.stringify(clientState);
    db.prepare(
      `INSERT INTO workspaces (user_id, version, data_json, updated_at)
       VALUES (?, 1, ?, ?)`
    ).run(userId, json, now);
    db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(Date.now(), userId);
    createServerBackup(userId, 'Backup inicial automático', 1, json);
    res.json({ version: 1, merged: false, updatedAt: now });
    return;
  }

  let finalState: AnyWorkspaceState = clientState as AnyWorkspaceState;
  let merged = false;

  if (forceReplace) {
    // Always preserve a safety server backup before an explicit local-overwrites-server replacement
    createServerBackup(
      userId,
      `Backup automático antes de substituir (v${existing.version})`,
      existing.version,
      existing.data_json
    );
  } else if (baseVersion < existing.version) {
    // Conflict-safe merge whenever another device updated the workspace since baseVersion
    try {
      const serverState = JSON.parse(existing.data_json) as AnyWorkspaceState;
      finalState = mergeWorkspaceStates(serverState, clientState as AnyWorkspaceState);
      merged = true;
    } catch (err) {
      // Never silently overwrite server data when it cannot be parsed/merged
      console.error('[Zurea API] Workspace merge failed:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Falha ao mesclar o workspace salvo no servidor.' });
      return;
    }
  }

  const nextVersion = existing.version + 1;
  const finalJson = JSON.stringify(finalState);

  db.prepare(
    `UPDATE workspaces SET version = ?, data_json = ?, updated_at = ? WHERE user_id = ?`
  ).run(nextVersion, finalJson, now, userId);
  db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(Date.now(), userId);

  // Automatic versioned backup every 10 synced versions
  if (nextVersion % 10 === 0) {
    createServerBackup(userId, `Backup automático (v${nextVersion})`, nextVersion, finalJson);
  }

  res.json({
    version: nextVersion,
    merged,
    updatedAt: now,
    ...(merged ? { state: finalState } : {}),
  });
});

workspaceRouter.get('/backups', (req: AuthenticatedRequest, res: Response) => {
  const userId = req.auth!.userId;
  const rows = db
    .prepare(
      `SELECT id, label, version, size_bytes, created_at
       FROM backups WHERE user_id = ?
       ORDER BY created_at DESC LIMIT ?`
    )
    .all(userId, MAX_BACKUPS_PER_USER) as Array<{
    id: string;
    label: string;
    version: number;
    size_bytes: number;
    created_at: string;
  }>;

  res.json({
    backups: rows.map((r) => ({
      id: r.id,
      label: r.label,
      version: r.version,
      sizeBytes: r.size_bytes,
      createdAt: r.created_at,
    })),
  });
});

workspaceRouter.post('/backups', (req: AuthenticatedRequest, res: Response) => {
  const parsed = backupCreateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Rótulo de backup inválido.' });
    return;
  }

  const userId = req.auth!.userId;
  const ws = db
    .prepare('SELECT version, data_json FROM workspaces WHERE user_id = ?')
    .get(userId) as { version: number; data_json: string } | undefined;

  if (!ws) {
    res.status(404).json({ error: 'Nenhum workspace sincronizado para criar backup.' });
    return;
  }

  const label =
    parsed.data.label ||
    `Backup manual (${new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })})`;
  const backup = createServerBackup(userId, label, ws.version, ws.data_json);
  res.status(201).json({ backup });
});

workspaceRouter.post('/backups/:id/restore', (req: AuthenticatedRequest, res: Response) => {
  const userId = req.auth!.userId;
  const backupId = String(req.params.id || '');

  const backup = db
    .prepare('SELECT id, label, version, data_json FROM backups WHERE id = ? AND user_id = ?')
    .get(backupId, userId) as
    | { id: string; label: string; version: number; data_json: string }
    | undefined;

  if (!backup) {
    res.status(404).json({ error: 'Backup não encontrado.' });
    return;
  }

  const current = db
    .prepare('SELECT version, data_json FROM workspaces WHERE user_id = ?')
    .get(userId) as { version: number; data_json: string } | undefined;

  const now = new Date().toISOString();
  const nextVersion = (current?.version ?? 0) + 1;

  // Always create a safety backup before restoring!
  if (current) {
    createServerBackup(
      userId,
      `Pré-restauração automática (v${current.version})`,
      current.version,
      current.data_json
    );
  }

  if (current) {
    db.prepare(
      'UPDATE workspaces SET version = ?, data_json = ?, updated_at = ? WHERE user_id = ?'
    ).run(nextVersion, backup.data_json, now, userId);
  } else {
    db.prepare(
      'INSERT INTO workspaces (user_id, version, data_json, updated_at) VALUES (?, ?, ?, ?)'
    ).run(userId, nextVersion, backup.data_json, now);
  }

  res.json({
    version: nextVersion,
    updatedAt: now,
    restoredFrom: backup.label,
    state: JSON.parse(backup.data_json),
  });
});

workspaceRouter.delete('/backups/:id', (req: AuthenticatedRequest, res: Response) => {
  const userId = req.auth!.userId;
  const backupId = String(req.params.id || '');
  const info = db
    .prepare('DELETE FROM backups WHERE id = ? AND user_id = ?')
    .run(backupId, userId);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Backup não encontrado.' });
    return;
  }
  res.json({ ok: true });
});
