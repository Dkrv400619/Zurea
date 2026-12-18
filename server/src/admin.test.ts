import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zurea-admin-test-'));
process.env.DATA_DIR = tmpDir;
process.env.DB_PATH = path.join(tmpDir, 'zurea-test.db');
process.env.ATTACHMENTS_DIR = path.join(tmpDir, 'attachments');
process.env.ADMIN_EMAIL = 'configured-master@example.com';
process.env.BCRYPT_ROUNDS = '4'; // fast hash in unit tests only

let server: http.Server;
let baseUrl = '';

async function api(
  pathname: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: Record<string, unknown> }> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

describe('Admin Master Access & /api/admin/* security', () => {
  let firstAdminToken = '';
  let firstAdminId = '';
  let normalUserToken = '';
  let normalUserId = '';
  let configuredAdminId = '';

  beforeAll(async () => {
    const { authRouter } = await import('./routes/auth.js');
    const { adminRouter } = await import('./routes/adminRoutes.js');
    const { workspaceRouter } = await import('./routes/workspace.js');

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/api/auth', authRouter);
    app.use('/api/admin', adminRouter);
    app.use('/api', workspaceRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    try {
      const { db } = await import('./db.js');
      db.close();
    } catch {
      // ignore
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it('assigns role=admin to the first registered user and role=user to the second', async () => {
    const r1 = await api('/api/auth/register', {
      method: 'POST',
      body: { name: 'Primeiro Admin', email: 'first@example.com', password: 'StrongPassword!1' },
    });
    expect(r1.status).toBe(201);
    const u1 = r1.data.user as { id: string; role: string };
    expect(u1.role).toBe('admin');
    firstAdminToken = String(r1.data.accessToken);
    firstAdminId = u1.id;

    const r2 = await api('/api/auth/register', {
      method: 'POST',
      body: { name: 'Usuario Comum', email: 'user@example.com', password: 'StrongPassword!2' },
    });
    expect(r2.status).toBe(201);
    const u2 = r2.data.user as { id: string; role: string };
    expect(u2.role).toBe('user');
    normalUserToken = String(r2.data.accessToken);
    normalUserId = u2.id;
  });

  it('promotes ADMIN_EMAIL automatically to admin', async () => {
    const r3 = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Configured Master',
        email: 'configured-master@example.com',
        password: 'StrongPassword!3',
      },
    });
    expect(r3.status).toBe(201);
    const u3 = r3.data.user as { id: string; role: string };
    expect(u3.role).toBe('admin');
    configuredAdminId = u3.id;

    // Also verify boot promotion helper on an existing regular user
    const { promoteConfiguredAdminEmails, db } = await import('./db.js');
    const promoted = promoteConfiguredAdminEmails(['user@example.com']);
    expect(promoted).toBe(1);
    // Revert user@example.com back to normal user for subsequent RBAC tests
    db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(normalUserId);
  });

  it('blocks regular users with 403 on /api/admin/overview and /api/admin/users', async () => {
    const ov = await api('/api/admin/overview', { token: normalUserToken });
    expect(ov.status).toBe(403);

    const usr = await api('/api/admin/users', { token: normalUserToken });
    expect(usr.status).toBe(403);
  });

  it('blocks public registrations when allowRegistration=false while admin POST /api/admin/users still works', async () => {
    const patch = await api('/api/admin/settings', {
      method: 'PATCH',
      token: firstAdminToken,
      body: { allowRegistration: false },
    });
    expect(patch.status).toBe(200);

    const publicReg = await api('/api/auth/register', {
      method: 'POST',
      body: { name: 'Intruso', email: 'public@example.com', password: 'StrongPassword!4' },
    });
    expect(publicReg.status).toBe(403);

    const adminCreate = await api('/api/admin/users', {
      method: 'POST',
      token: firstAdminToken,
      body: {
        name: 'Criado Pelo Admin',
        email: 'invited@example.com',
        password: 'TempPassword!9',
        role: 'user',
      },
    });
    expect(adminCreate.status).toBe(201);
  });

  it('immediately blocks disabled users with 403 on authenticated routes', async () => {
    const disableRes = await api(`/api/admin/users/${normalUserId}`, {
      method: 'PATCH',
      token: firstAdminToken,
      body: { status: 'disabled' },
    });
    expect(disableRes.status).toBe(200);

    const meRes = await api('/api/auth/me', { token: normalUserToken });
    expect(meRes.status).toBe(403);

    // Re-enable for cleanup
    await api(`/api/admin/users/${normalUserId}`, {
      method: 'PATCH',
      token: firstAdminToken,
      body: { status: 'active' },
    });
  });

  it('prevents demoting, disabling, or deleting the last active admin (anti-lockout)', async () => {
    // Remove second admin first so firstAdminId is the sole active admin
    const delSecond = await api(`/api/admin/users/${configuredAdminId}`, {
      method: 'DELETE',
      token: firstAdminToken,
    });
    expect(delSecond.status).toBe(200);

    const demoteLast = await api(`/api/admin/users/${firstAdminId}`, {
      method: 'PATCH',
      token: firstAdminToken,
      body: { role: 'user' },
    });
    expect(demoteLast.status).toBe(400);

    const disableLast = await api(`/api/admin/users/${firstAdminId}`, {
      method: 'PATCH',
      token: firstAdminToken,
      body: { status: 'disabled' },
    });
    expect(disableLast.status).toBe(400);

    const deleteLast = await api(`/api/admin/users/${firstAdminId}`, {
      method: 'DELETE',
      token: firstAdminToken,
    });
    expect(deleteLast.status).toBe(400);
  });

  it('rejects path traversal filenames in backup download', async () => {
    const { isValidBackupFilename } = await import('./routes/adminRoutes.js');
    expect(isValidBackupFilename('../../etc/passwd')).toBe(false);
    expect(isValidBackupFilename('..\\zurea.db')).toBe(false);
    expect(isValidBackupFilename('zurea-backup-20261218-120000.db')).toBe(true);

    const badDownload = await api(
      `/api/admin/maintenance/backups/${encodeURIComponent('../../etc/passwd')}`,
      { token: firstAdminToken }
    );
    expect(badDownload.status).toBe(400);
  });

  it('returns ONLY metadata/counts in overview and users without leaking note content or encryptedPayload', async () => {
    const secretPlaintext = 'SEGREDO_ULTRA_CONFIDENCIAL_NAO_VAZAR';
    const secretCipher = 'CIPHERTEXT_VAULT_NAO_VAZAR_XYZ';

    const syncRes = await api('/api/workspace/sync', {
      method: 'PUT',
      token: normalUserToken,
      body: {
        baseVersion: 0,
        state: {
          spaces: [{ id: 'sp-priv', name: 'Privado' }],
          documents: [
            {
              id: 'doc-plain',
              spaceId: 'sp-priv',
              title: 'Nota Privada',
              content: `<p>${secretPlaintext}</p>`,
            },
            {
              id: 'doc-vault',
              spaceId: 'sp-priv',
              isLocked: true,
              title: '',
              content: '',
              encryptedPayload: { iv: 'iv-123', ciphertext: secretCipher },
            },
          ],
          databases: [{ id: 'db-1', spaceId: 'sp-priv', name: 'Base' }],
          settings: { vaultConfig: { enabled: true, kdfSalt: 'salt-1' } },
        },
      },
    });
    expect(syncRes.status).toBe(200);

    const ov = await api('/api/admin/overview', { token: firstAdminToken });
    expect(ov.status).toBe(200);
    const ovStr = JSON.stringify(ov.data);
    expect(ovStr).not.toContain(secretPlaintext);
    expect(ovStr).not.toContain(secretCipher);
    expect(ovStr).not.toContain('encryptedPayload');

    const usr = await api('/api/admin/users', { token: firstAdminToken });
    expect(usr.status).toBe(200);
    const usrStr = JSON.stringify(usr.data);
    expect(usrStr).not.toContain(secretPlaintext);
    expect(usrStr).not.toContain(secretCipher);
    expect(usrStr).not.toContain('encryptedPayload');

    const normalRow = (usr.data.users as Array<Record<string, unknown>>).find(
      (u) => u.id === normalUserId
    );
    expect(normalRow?.documentsCount).toBe(2);
    expect(normalRow?.lockedDocumentsCount).toBe(1);
    expect(normalRow?.hasVault).toBe(true);
  });
});
