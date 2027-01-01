import { Router, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import {
  countActiveAdmins,
  db,
  getDynamicServerSettings,
  logAdminAction,
  setServerSetting,
} from '../db.js';
import { AuthenticatedRequest, requireAdmin } from '../middleware/auth.js';

export const adminRouter = Router();

const adminLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições administrativas. Aguarde um instante.' },
});

adminRouter.use(adminLimiter);
adminRouter.use(requireAdmin);

export const SAFE_BACKUP_FILENAME_REGEX = /^zurea-backup-[0-9_-]+\.db$/;

export function isValidBackupFilename(raw: string): boolean {
  if (!raw || raw !== path.basename(raw)) return false;
  return SAFE_BACKUP_FILENAME_REGEX.test(raw);
}

const strongPasswordSchema = z
  .string()
  .min(10, 'A senha deve ter no mínimo 10 caracteres.')
  .max(128, 'A senha é muito longa.')
  .regex(/[A-Z]/, 'Inclua ao menos 1 letra maiúscula.')
  .regex(/[a-z]/, 'Inclua ao menos 1 letra minúscula.')
  .regex(/[0-9]/, 'Inclua ao menos 1 número.')
  .regex(/[^A-Za-z0-9]/, 'Inclua ao menos 1 símbolo.');

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto.').max(80),
  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(254),
  password: strongPasswordSchema,
  role: z.enum(['admin', 'user']).default('user'),
});

const patchUserSchema = z.object({
  role: z.enum(['admin', 'user']).optional(),
  status: z.enum(['active', 'disabled']).optional(),
});

const resetPasswordSchema = z.object({
  newPassword: strongPasswordSchema,
});

const patchSettingsSchema = z.object({
  allowRegistration: z.boolean().optional(),
  serverName: z.string().trim().min(1, 'Informe o nome do servidor.').max(80).optional(),
  maxStorageMbPerUser: z.number().int().min(0).max(1_000_000).optional(),
});

const cleanupOrphansSchema = z.object({
  dryRun: z.boolean().default(true),
});

function safeFileSize(filePath: string): number {
  try {
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

interface WorkspaceMetadataCounts {
  spacesCount: number;
  documentsCount: number;
  lockedDocumentsCount: number;
  databasesCount: number;
  entitiesCount: number;
  hasVault: boolean;
}

/**
 * Extracts ONLY structural metadata/counts from a workspace JSON blob.
 * Never returns note titles, HTML contents, or `encryptedPayload` fields.
 */
export function extractWorkspaceMetadataOnly(dataJson: string | null | undefined): WorkspaceMetadataCounts {
  if (!dataJson) {
    return {
      spacesCount: 0,
      documentsCount: 0,
      lockedDocumentsCount: 0,
      databasesCount: 0,
      entitiesCount: 0,
      hasVault: false,
    };
  }
  try {
    const parsed = JSON.parse(dataJson) as {
      spaces?: Array<{ isTutorial?: boolean }>;
      documents?: Array<{ isTutorial?: boolean; deletedAt?: string; isLocked?: boolean }>;
      databases?: unknown[];
      entities?: Array<{ deletedAt?: string }>;
      settings?: { vaultConfig?: { enabled?: boolean } };
    };
    const spaces = (parsed.spaces ?? []).filter((s) => s && !s.isTutorial);
    const docs = (parsed.documents ?? []).filter((d) => d && !d.isTutorial && !d.deletedAt);
    const lockedDocs = docs.filter((d) => Boolean(d.isLocked));
    const databases = parsed.databases ?? [];
    const entities = (parsed.entities ?? []).filter((e) => e && !e.deletedAt);
    const hasVault = Boolean(parsed.settings?.vaultConfig?.enabled);

    return {
      spacesCount: spaces.length,
      documentsCount: docs.length,
      lockedDocumentsCount: lockedDocs.length,
      databasesCount: databases.length,
      entitiesCount: entities.length,
      hasVault,
    };
  } catch {
    return {
      spacesCount: 0,
      documentsCount: 0,
      lockedDocumentsCount: 0,
      databasesCount: 0,
      entitiesCount: 0,
      hasVault: false,
    };
  }
}

interface OrphanScanResult {
  orphanFiles: Array<{ name: string; fullPath: string; sizeBytes: number }>;
  totalBytes: number;
  totalFilesOnDisk: number;
  totalBytesOnDisk: number;
}

function scanAttachmentDirectory(minAgeMs = 60 * 60 * 1000): OrphanScanResult {
  const referencedShas = new Set<string>(
    (db.prepare('SELECT DISTINCT sha256 FROM attachments').all() as Array<{ sha256: string }>)
      .map((r) => r.sha256)
      .filter(Boolean)
  );

  const orphanFiles: Array<{ name: string; fullPath: string; sizeBytes: number }> = [];
  let totalBytes = 0;
  let totalFilesOnDisk = 0;
  let totalBytesOnDisk = 0;
  const cutoffMs = Date.now() - minAgeMs;

  if (!fs.existsSync(config.attachmentsDir)) {
    return { orphanFiles, totalBytes, totalFilesOnDisk, totalBytesOnDisk };
  }

  for (const entry of fs.readdirSync(config.attachmentsDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const fullPath = path.join(config.attachmentsDir, entry.name);
    let st: fs.Stats;
    try {
      st = fs.statSync(fullPath);
    } catch {
      continue;
    }
    totalFilesOnDisk += 1;
    totalBytesOnDisk += st.size;

    // 1-hour safety window to avoid touching in-flight uploads
    if (!referencedShas.has(entry.name) && st.mtimeMs < cutoffMs) {
      orphanFiles.push({ name: entry.name, fullPath, sizeBytes: st.size });
      totalBytes += st.size;
    }
  }

  return { orphanFiles, totalBytes, totalFilesOnDisk, totalBytesOnDisk };
}

function listAdminBackupFiles(): Array<{
  filename: string;
  sizeBytes: number;
  createdAt: string;
}> {
  if (!fs.existsSync(config.backupsDir)) return [];
  const items: Array<{ filename: string; sizeBytes: number; createdAt: string; mtimeMs: number }> = [];
  for (const entry of fs.readdirSync(config.backupsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !isValidBackupFilename(entry.name)) continue;
    try {
      const st = fs.statSync(path.join(config.backupsDir, entry.name));
      items.push({
        filename: entry.name,
        sizeBytes: st.size,
        createdAt: st.mtime.toISOString(),
        mtimeMs: st.mtimeMs,
      });
    } catch {
      // ignore unreadable entry
    }
  }
  return items
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map(({ filename, sizeBytes, createdAt }) => ({ filename, sizeBytes, createdAt }));
}

function getDiskStats(): { freeBytes: number | null; totalBytes: number | null } {
  try {
    if (typeof fs.statfsSync === 'function') {
      const stats = fs.statfsSync(config.dataDir);
      const bsize = Number(stats.bsize || 0);
      const blocks = Number(stats.blocks || 0);
      const bavail = Number(stats.bavail || stats.bfree || 0);
      if (bsize > 0 && blocks > 0) {
        return {
          totalBytes: bsize * blocks,
          freeBytes: bsize * bavail,
        };
      }
    }
  } catch {
    // fallback if statfs is unsupported
  }
  return { freeBytes: null, totalBytes: null };
}

// 1. GET /api/admin/overview
adminRouter.get('/overview', (_req: AuthenticatedRequest, res: Response) => {
  const appVersion = process.env.npm_package_version || '2.5.0';
  const mem = process.memoryUsage();
  const dynamicSettings = getDynamicServerSettings();

  const journalRow = db.prepare('PRAGMA journal_mode').get() as
    | { journal_mode?: string }
    | undefined;
  const dbBytes = safeFileSize(config.dbPath);
  const walBytes = safeFileSize(`${config.dbPath}-wal`);
  const shmBytes = safeFileSize(`${config.dbPath}-shm`);

  const attachScan = scanAttachmentDirectory();
  const backups = listAdminBackupFiles();
  const backupsTotalBytes = backups.reduce((sum, b) => sum + b.sizeBytes, 0);
  const disk = getDiskStats();

  const userRows = db
    .prepare('SELECT id, role, status FROM users')
    .all() as Array<{ id: string; role: string; status: string }>;

  const totalUsers = userRows.length;
  const adminUsers = userRows.filter((u) => u.role === 'admin').length;
  const activeUsers = userRows.filter((u) => u.status === 'active').length;
  const disabledUsers = totalUsers - activeUsers;

  const wsRows = db
    .prepare('SELECT data_json FROM workspaces')
    .all() as Array<{ data_json: string }>;

  let totalSpaces = 0;
  let totalDocuments = 0;
  let totalLockedDocuments = 0;
  let totalDatabases = 0;
  let totalEntities = 0;
  for (const row of wsRows) {
    const meta = extractWorkspaceMetadataOnly(row.data_json);
    totalSpaces += meta.spacesCount;
    totalDocuments += meta.documentsCount;
    totalLockedDocuments += meta.lockedDocumentsCount;
    totalDatabases += meta.databasesCount;
    totalEntities += meta.entitiesCount;
  }

  const dailyVerRow = db
    .prepare('SELECT COUNT(*) as cnt FROM document_daily_versions')
    .get() as { cnt: number } | undefined;

  res.json({
    server: {
      appVersion,
      nodeVersion: process.version,
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      processUptimeSec: Math.round(process.uptime()),
      systemUptimeSec: Math.round(os.uptime()),
      memory: {
        processRssBytes: mem.rss,
        processHeapUsedBytes: mem.heapUsed,
        hostTotalBytes: os.totalmem(),
        hostFreeBytes: os.freemem(),
      },
      cpus: os.cpus().length,
      loadAvg: os.loadavg(),
      nodeEnv: process.env.NODE_ENV || 'development',
      corsOrigins: config.corsOrigins,
      maxAttachmentBytes: config.maxAttachmentBytes,
      settings: dynamicSettings,
    },
    storage: {
      dataDirLabel: path.basename(config.dataDir) || 'data',
      journalMode: String(journalRow?.journal_mode || 'wal').toUpperCase(),
      dbBytes,
      walBytes,
      shmBytes,
      attachmentsCount: attachScan.totalFilesOnDisk,
      attachmentsBytes: attachScan.totalBytesOnDisk,
      orphanAttachmentsCount: attachScan.orphanFiles.length,
      orphanAttachmentsBytes: attachScan.totalBytes,
      backupsCount: backups.length,
      backupsBytes: backupsTotalBytes,
      lastBackupAt: backups[0]?.createdAt ?? null,
      diskFreeBytes: disk.freeBytes,
      diskTotalBytes: disk.totalBytes,
    },
    aggregates: {
      users: {
        total: totalUsers,
        admins: adminUsers,
        active: activeUsers,
        disabled: disabledUsers,
      },
      spacesCount: totalSpaces,
      documentsCount: totalDocuments,
      lockedDocumentsCount: totalLockedDocuments,
      databasesCount: totalDatabases,
      entitiesCount: totalEntities,
      dailyVersionsCount: Number(dailyVerRow?.cnt ?? 0),
    },
  });
});

// 2. GET /api/admin/users
adminRouter.get('/users', (_req: AuthenticatedRequest, res: Response) => {
  const users = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.status, u.created_at, u.last_login_at, u.last_sync_at,
              w.data_json,
              COALESCE((SELECT COUNT(*) FROM attachments a WHERE a.user_id = u.id), 0) as att_count,
              COALESCE((SELECT SUM(size_bytes) FROM attachments a WHERE a.user_id = u.id), 0) as att_bytes
       FROM users u
       LEFT JOIN workspaces w ON w.user_id = u.id
       ORDER BY u.created_at ASC`
    )
    .all() as Array<{
    id: string;
    email: string;
    name: string;
    role: string;
    status: string;
    created_at: string;
    last_login_at: number | null;
    last_sync_at: number | null;
    data_json: string | null;
    att_count: number;
    att_bytes: number;
  }>;

  const list = users.map((u) => {
    const meta = extractWorkspaceMetadataOnly(u.data_json);
    const workspaceBytes = u.data_json ? Buffer.byteLength(u.data_json, 'utf8') : 0;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role === 'admin' ? ('admin' as const) : ('user' as const),
      status: u.status === 'disabled' ? ('disabled' as const) : ('active' as const),
      createdAt: u.created_at,
      lastLoginAt: u.last_login_at,
      lastSyncAt: u.last_sync_at,
      workspaceBytes,
      spacesCount: meta.spacesCount,
      documentsCount: meta.documentsCount,
      lockedDocumentsCount: meta.lockedDocumentsCount,
      databasesCount: meta.databasesCount,
      attachmentsCount: Number(u.att_count ?? 0),
      attachmentsBytes: Number(u.att_bytes ?? 0),
      hasVault: meta.hasVault,
    };
  });

  res.json({ users: list });
});

// 3. POST /api/admin/users
adminRouter.post('/users', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dados inválidos.' });
    return;
  }

  const { name, email, password, role } = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
    | { id: string }
    | undefined;
  if (existing) {
    res.status(409).json({ error: 'Já existe uma conta com este e-mail.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, role, status, failed_attempts, locked_until, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', 0, NULL, ?, ?)`
  ).run(userId, email, name, passwordHash, role, now, now);

  logAdminAction(
    req.auth!.userId,
    req.auth!.email,
    'user.create',
    email,
    `role=${role}`
  );

  res.status(201).json({
    user: { id: userId, email, name, role, status: 'active', createdAt: now },
  });
});

// 4. PATCH /api/admin/users/:id
adminRouter.patch('/users/:id', (req: AuthenticatedRequest, res: Response) => {
  const targetId = String(req.params.id || '');
  const parsed = patchUserSchema.safeParse(req.body);
  if (!parsed.success || (parsed.data.role === undefined && parsed.data.status === undefined)) {
    res.status(400).json({ error: 'Informe role ou status válido para atualizar.' });
    return;
  }

  const target = db
    .prepare('SELECT id, email, name, role, status FROM users WHERE id = ?')
    .get(targetId) as
    | { id: string; email: string; name: string; role: string; status: string }
    | undefined;

  if (!target) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  const nextRole = parsed.data.role ?? (target.role === 'admin' ? 'admin' : 'user');
  const nextStatus = parsed.data.status ?? (target.status === 'disabled' ? 'disabled' : 'active');

  const removingAdminPrivilege =
    target.role === 'admin' &&
    target.status === 'active' &&
    (nextRole !== 'admin' || nextStatus !== 'active');

  if (removingAdminPrivilege && countActiveAdmins() <= 1) {
    res.status(400).json({
      error: 'Não é possível rebaixar ou desativar o último administrador ativo do servidor.',
    });
    return;
  }

  db.prepare('UPDATE users SET role = ?, status = ?, updated_at = ? WHERE id = ?').run(
    nextRole,
    nextStatus,
    new Date().toISOString(),
    target.id
  );

  // Immediately revoke refresh tokens if disabled
  if (nextStatus === 'disabled') {
    db.prepare(
      'UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL'
    ).run(new Date().toISOString(), target.id);
  }

  logAdminAction(
    req.auth!.userId,
    req.auth!.email,
    'user.update',
    target.email,
    `role=${nextRole}, status=${nextStatus}`
  );

  res.json({
    user: {
      id: target.id,
      email: target.email,
      name: target.name,
      role: nextRole,
      status: nextStatus,
    },
  });
});

// 5. POST /api/admin/users/:id/reset-password
adminRouter.post('/users/:id/reset-password', async (req: AuthenticatedRequest, res: Response) => {
  const targetId = String(req.params.id || '');
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Senha inválida.' });
    return;
  }

  const target = db.prepare('SELECT id, email FROM users WHERE id = ?').get(targetId) as
    | { id: string; email: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  const newHash = await bcrypt.hash(parsed.data.newPassword, config.bcryptRounds);
  const now = new Date().toISOString();
  db.prepare(
    'UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
  ).run(newHash, now, target.id);

  // Revoke existing sessions so user logs in with the new password
  db.prepare(
    'UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL'
  ).run(now, target.id);

  logAdminAction(req.auth!.userId, req.auth!.email, 'user.reset_password', target.email);

  res.json({ ok: true, message: 'Senha redefinida com sucesso.' });
});

// 6. DELETE /api/admin/users/:id
adminRouter.delete('/users/:id', (req: AuthenticatedRequest, res: Response) => {
  const targetId = String(req.params.id || '');
  const target = db
    .prepare('SELECT id, email, role, status FROM users WHERE id = ?')
    .get(targetId) as
    | { id: string; email: string; role: string; status: string }
    | undefined;

  if (!target) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  if (target.role === 'admin' && target.status === 'active' && countActiveAdmins() <= 1) {
    res.status(400).json({
      error: 'Não é possível excluir o último administrador ativo do servidor.',
    });
    return;
  }

  // Collect user's attachment SHA-256 hashes before CASCADE delete
  const userShas = (
    db
      .prepare('SELECT DISTINCT sha256 FROM attachments WHERE user_id = ?')
      .all(target.id) as Array<{ sha256: string }>
  ).map((r) => r.sha256);

  db.prepare('DELETE FROM users WHERE id = ?').run(target.id);

  // Clean up binary files on disk exclusively owned by this deleted user
  let cleanedFiles = 0;
  const baseDir = path.resolve(config.attachmentsDir);
  for (const sha of userShas) {
    const stillUsed = db
      .prepare('SELECT 1 FROM attachments WHERE sha256 = ? LIMIT 1')
      .get(sha);
    if (!stillUsed) {
      const filePath = path.resolve(baseDir, path.basename(sha));
      if (filePath.startsWith(baseDir + path.sep) && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
          cleanedFiles += 1;
        } catch {
          // ignore unlink errors
        }
      }
    }
  }

  logAdminAction(
    req.auth!.userId,
    req.auth!.email,
    'user.delete',
    target.email,
    `cleanedAttachmentFiles=${cleanedFiles}`
  );

  res.json({ ok: true, cleanedFiles });
});

// 7. GET & PATCH /api/admin/settings
adminRouter.get('/settings', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ settings: getDynamicServerSettings() });
});

adminRouter.patch('/settings', (req: AuthenticatedRequest, res: Response) => {
  const parsed = patchSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Configurações inválidas.' });
    return;
  }

  const changes: string[] = [];
  if (parsed.data.allowRegistration !== undefined) {
    setServerSetting('allow_registration', parsed.data.allowRegistration ? 'true' : 'false');
    changes.push(`allowRegistration=${parsed.data.allowRegistration}`);
  }
  if (parsed.data.serverName !== undefined) {
    setServerSetting('server_name', parsed.data.serverName);
    changes.push(`serverName=${parsed.data.serverName}`);
  }
  if (parsed.data.maxStorageMbPerUser !== undefined) {
    setServerSetting('max_storage_mb_per_user', String(parsed.data.maxStorageMbPerUser));
    changes.push(`maxStorageMbPerUser=${parsed.data.maxStorageMbPerUser}`);
  }

  if (changes.length > 0) {
    logAdminAction(
      req.auth!.userId,
      req.auth!.email,
      'settings.update',
      'server_settings',
      changes.join(', ')
    );
  }

  res.json({ settings: getDynamicServerSettings() });
});

// 8. Maintenance & Hot SQLite Backups
adminRouter.get('/maintenance/backups', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ backups: listAdminBackupFiles() });
});

adminRouter.post('/maintenance/backup', (req: AuthenticatedRequest, res: Response) => {
  if (!fs.existsSync(config.backupsDir)) {
    fs.mkdirSync(config.backupsDir, { recursive: true });
  }

  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(
    d.getHours()
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const filename = `zurea-backup-${stamp}.db`;
  const targetPath = path.resolve(config.backupsDir, filename);

  try {
    // Hot, consistent SQLite backup safe in WAL mode
    const escapedPath = targetPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedPath}'`);
    const sizeBytes = safeFileSize(targetPath);

    logAdminAction(
      req.auth!.userId,
      req.auth!.email,
      'maintenance.backup',
      filename,
      `sizeBytes=${sizeBytes}`
    );

    res.status(201).json({
      backup: {
        filename,
        sizeBytes,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('[Zurea Admin] SQLite backup failed:', err instanceof Error ? err.message : err);
    res.status(500).json({
      error: 'Falha ao gerar backup SQLite. Verifique as permissões de disco do servidor.',
    });
  }
});

adminRouter.get('/maintenance/backups/:filename', (req: AuthenticatedRequest, res: Response) => {
  const rawName = String(req.params.filename || '');
  if (!isValidBackupFilename(rawName)) {
    res.status(400).json({ error: 'Nome de arquivo de backup inválido.' });
    return;
  }

  const baseDir = path.resolve(config.backupsDir);
  const fullPath = path.resolve(baseDir, rawName);
  if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Backup não encontrado.' });
    return;
  }

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${rawName}"`);
  fs.createReadStream(fullPath).pipe(res);
});

adminRouter.post('/maintenance/checkpoint', (req: AuthenticatedRequest, res: Response) => {
  const walBefore = safeFileSize(`${config.dbPath}-wal`);
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  const walAfter = safeFileSize(`${config.dbPath}-wal`);

  logAdminAction(
    req.auth!.userId,
    req.auth!.email,
    'maintenance.checkpoint',
    'wal',
    `before=${walBefore}, after=${walAfter}`
  );

  res.json({
    ok: true,
    walBytesBefore: walBefore,
    walBytesAfter: walAfter,
    freedBytes: Math.max(0, walBefore - walAfter),
  });
});

adminRouter.post('/maintenance/cleanup-orphans', (req: AuthenticatedRequest, res: Response) => {
  const parsed = cleanupOrphansSchema.safeParse(req.body ?? {});
  const dryRun = parsed.success ? parsed.data.dryRun : true;
  const scan = scanAttachmentDirectory(60 * 60 * 1000);

  if (dryRun) {
    res.json({
      dryRun: true,
      orphanCount: scan.orphanFiles.length,
      reclaimableBytes: scan.totalBytes,
    });
    return;
  }

  let removedCount = 0;
  let freedBytes = 0;
  for (const file of scan.orphanFiles) {
    try {
      fs.unlinkSync(file.fullPath);
      removedCount += 1;
      freedBytes += file.sizeBytes;
    } catch {
      // ignore individual unlink errors
    }
  }

  logAdminAction(
    req.auth!.userId,
    req.auth!.email,
    'maintenance.cleanup_orphans',
    'attachments',
    `removed=${removedCount}, freedBytes=${freedBytes}`
  );

  res.json({
    dryRun: false,
    removedCount,
    freedBytes,
  });
});

// 9. GET /api/admin/audit-logs
adminRouter.get('/audit-logs', (_req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, admin_user_id, admin_email, action, target, details, created_at
       FROM admin_audit_logs
       ORDER BY created_at DESC, id DESC
       LIMIT 50`
    )
    .all() as Array<{
    id: number;
    admin_user_id: string;
    admin_email: string;
    action: string;
    target: string | null;
    details: string | null;
    created_at: number;
  }>;

  res.json({
    logs: rows.map((r) => ({
      id: r.id,
      adminUserId: r.admin_user_id,
      adminEmail: r.admin_email,
      action: r.action,
      target: r.target,
      details: r.details,
      createdAt: r.created_at,
    })),
  });
});
