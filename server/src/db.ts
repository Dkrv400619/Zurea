import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

const dir = path.dirname(config.dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}
if (!fs.existsSync(config.attachmentsDir)) {
  fs.mkdirSync(config.attachmentsDir, { recursive: true });
}
if (!fs.existsSync(config.backupsDir)) {
  fs.mkdirSync(config.backupsDir, { recursive: true });
}

export const db = new DatabaseSync(config.dbPath);

// Enable WAL mode for concurrent PC + Mobile reads/writes without locking errors
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA synchronous = NORMAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS refresh_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS workspaces (
    user_id TEXT PRIMARY KEY,
    version INTEGER NOT NULL DEFAULT 1,
    data_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS backups (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    label TEXT NOT NULL,
    version INTEGER NOT NULL,
    size_bytes INTEGER NOT NULL,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_backups_user_created ON backups(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    original_name TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_attachments_user_sha ON attachments(user_id, sha256);

  CREATE TABLE IF NOT EXISTS document_daily_versions (
    user_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    date_key TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    word_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, document_id, date_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_doc_daily_versions_date ON document_daily_versions(user_id, date_key);

  CREATE TABLE IF NOT EXISTS server_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_user_id TEXT NOT NULL,
    admin_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT,
    details TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC);

  CREATE TABLE IF NOT EXISTS security_access_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    event_type TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    details TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sec_access_created ON security_access_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_sec_access_user ON security_access_logs(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS connector_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    token_prefix TEXT NOT NULL,
    scopes TEXT NOT NULL DEFAULT 'notes:read,notes:write',
    last_used_at INTEGER,
    revoked_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_connector_tokens_user ON connector_tokens(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS oauth_clients (
    client_id TEXT PRIMARY KEY,
    client_secret_hash TEXT,
    client_name TEXT NOT NULL,
    redirect_uris_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS oauth_auth_codes (
    code_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    client_id TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    code_challenge TEXT,
    scopes TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Safe, idempotent migration for `users` columns on existing databases
const userColumns = new Set(
  (
    db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>
  ).map((col) => col.name)
);

if (!userColumns.has('role')) {
  db.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';`);
}
if (!userColumns.has('status')) {
  db.exec(`ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active';`);
}
if (!userColumns.has('last_login_at')) {
  db.exec(`ALTER TABLE users ADD COLUMN last_login_at INTEGER;`);
}
if (!userColumns.has('last_sync_at')) {
  db.exec(`ALTER TABLE users ADD COLUMN last_sync_at INTEGER;`);
}
if (!userColumns.has('terms_accepted_at')) {
  db.exec(`ALTER TABLE users ADD COLUMN terms_accepted_at TEXT;`);
}
if (!userColumns.has('privacy_version')) {
  db.exec(`ALTER TABLE users ADD COLUMN privacy_version TEXT;`);
}

// Track failed reset-code attempts to invalidate codes against brute force
const resetColumns = new Set(
  (
    db.prepare('PRAGMA table_info(password_resets)').all() as Array<{ name: string }>
  ).map((col) => col.name)
);
if (!resetColumns.has('attempts')) {
  db.exec(`ALTER TABLE password_resets ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;`);
}

// Seed default server settings (idempotent)
const nowMs = Date.now();
const seedSetting = db.prepare(
  'INSERT OR IGNORE INTO server_settings (key, value, updated_at) VALUES (?, ?, ?)'
);
seedSetting.run('allow_registration', 'true', nowMs);
seedSetting.run('server_name', 'Zurea Server', nowMs);
seedSetting.run('max_storage_mb_per_user', '0', nowMs);

export function getServerSetting(key: string, fallback: string): string {
  const row = db
    .prepare('SELECT value FROM server_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setServerSetting(key: string, value: string): void {
  db.prepare(
    `INSERT INTO server_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, Date.now());
}

export interface DynamicServerSettings {
  allowRegistration: boolean;
  serverName: string;
  maxStorageMbPerUser: number;
}

export function getDynamicServerSettings(): DynamicServerSettings {
  const allowRegistration = getServerSetting('allow_registration', 'true') === 'true';
  const serverName = getServerSetting('server_name', 'Zurea Server') || 'Zurea Server';
  const rawMax = Number(getServerSetting('max_storage_mb_per_user', '0'));
  const maxStorageMbPerUser = Number.isFinite(rawMax) && rawMax >= 0 ? Math.round(rawMax) : 0;
  return { allowRegistration, serverName, maxStorageMbPerUser };
}

export function countActiveAdmins(): number {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin' AND status = 'active'")
    .get() as { cnt: number } | undefined;
  return Number(row?.cnt ?? 0);
}

export function countAllAdmins(): number {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
    .get() as { cnt: number } | undefined;
  return Number(row?.cnt ?? 0);
}

export function isAdminEmailConfigured(email: string): boolean {
  const norm = email.trim().toLowerCase();
  if (!norm) return false;
  const envEmails = (process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const combined = new Set([...config.adminEmails, ...envEmails]);
  return combined.has(norm);
}

export function promoteConfiguredAdminEmails(emails: string[] = config.adminEmails): number {
  let promoted = 0;
  const stmt = db.prepare(
    "UPDATE users SET role = 'admin', status = 'active', updated_at = ? WHERE LOWER(email) = ? AND (role != 'admin' OR status != 'active')"
  );
  const nowIso = new Date().toISOString();
  for (const raw of emails) {
    const email = raw.trim().toLowerCase();
    if (!email) continue;
    const info = stmt.run(nowIso, email);
    promoted += Number(info.changes ?? 0);
  }
  return promoted;
}

export function logAdminAction(
  adminUserId: string,
  adminEmail: string,
  action: string,
  target?: string | null,
  details?: string | null
): void {
  db.prepare(
    `INSERT INTO admin_audit_logs (admin_user_id, admin_email, action, target, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(adminUserId, adminEmail, action, target ?? null, details ?? null, Date.now());
}

/**
 * Records security and application access events (Marco Civil da Internet Art. 15 / LGPD).
 * Never pass passwords, tokens, or sensitive payloads in `details`.
 */
export function recordSecurityEvent(params: {
  userId?: string | null;
  eventType: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  details?: string | null;
}): void {
  try {
    const ip = params.ipAddress ? String(params.ipAddress).slice(0, 64) : null;
    const ua = params.userAgent ? String(params.userAgent).slice(0, 250) : null;
    const det = params.details ? String(params.details).slice(0, 300) : null;
    db.prepare(
      `INSERT INTO security_access_logs (user_id, event_type, ip_address, user_agent, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(params.userId ?? null, params.eventType, ip, ua, det, Date.now());
  } catch {
    // Non-blocking audit write
  }
}

/**
 * Enforces retention policies:
 * - security_access_logs: 180 days (6 months per Marco Civil da Internet Art. 15)
 * - expired/revoked refresh_tokens and used/expired password_resets: 30 days
 */
export function pruneExpiredSecurityData(retentionDays = 180): {
  prunedAccessLogs: number;
  prunedTokens: number;
  prunedResets: number;
} {
  const accessCutoffMs = Date.now() - Math.max(1, retentionDays) * 86_400_000;
  const tokenCutoffIso = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const r1 = db
    .prepare('DELETE FROM security_access_logs WHERE created_at < ?')
    .run(accessCutoffMs);
  const r2 = db
    .prepare('DELETE FROM refresh_tokens WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)')
    .run(tokenCutoffIso, tokenCutoffIso);
  const r3 = db
    .prepare('DELETE FROM password_resets WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)')
    .run(tokenCutoffIso, tokenCutoffIso);

  return {
    prunedAccessLogs: Number(r1.changes ?? 0),
    prunedTokens: Number(r2.changes ?? 0),
    prunedResets: Number(r3.changes ?? 0),
  };
}

/**
 * Creates a hot daily SQLite snapshot using VACUUM INTO and rotates old snapshots.
 */
export function runAutomaticSqliteBackup(keepFiles = 7): string | null {
  try {
    const autoDir = path.join(config.backupsDir, 'auto');
    fs.mkdirSync(autoDir, { recursive: true });
    const dayKey = new Date().toISOString().slice(0, 10);
    const targetPath = path.join(autoDir, `zurea-auto-${dayKey}.sqlite`);
    if (!fs.existsSync(targetPath)) {
      const escapedPath = targetPath.replace(/'/g, "''");
      db.exec(`VACUUM INTO '${escapedPath}'`);
    }

    const entries = fs
      .readdirSync(autoDir)
      .filter((f) => /^zurea-auto-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f))
      .sort()
      .reverse();

    for (const stale of entries.slice(Math.max(1, keepFiles))) {
      try {
        fs.unlinkSync(path.join(autoDir, stale));
      } catch {
        // ignore
      }
    }
    return targetPath;
  } catch {
    return null;
  }
}

// Auto-promote configured ADMIN_EMAIL accounts on server boot
promoteConfiguredAdminEmails();
