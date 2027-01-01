import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  countActiveAdmins,
  countAllAdmins,
  db,
  getDynamicServerSettings,
  isAdminEmailConfigured,
  logAdminAction,
  recordSecurityEvent,
} from '../db.js';
import { config } from '../config.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'zurea_refresh_token';
const MAX_RESET_CODE_ATTEMPTS = 5;

const NATIVE_ORIGINS = new Set([
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'capacitor://localhost',
  'ionic://localhost',
  'https://localhost',
  'http://localhost',
]);

/**
 * Only return refreshToken in the JSON response body for native/cross-origin clients
 * (Tauri Desktop, Android Capacitor) that cannot rely on same-origin HttpOnly cookies.
 * Web/PWA browsers strictly use the HttpOnly; Secure; SameSite=Strict cookie.
 */
function shouldReturnRefreshTokenInBody(req: Request): boolean {
  const clientHeader = String(req.headers['x-zurea-client'] || '').trim().toLowerCase();
  if (clientHeader === 'native') return true;
  const origin = String(req.headers.origin || '').trim();
  if (origin && NATIVE_ORIGINS.has(origin)) return true;
  return false;
}

// Strict brute-force rate limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.' },
});

// Dedicated rate limiter for refresh & password change endpoints
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições de sessão. Aguarde um instante.' },
});

export function pruneExpiredAuthTokens(): void {
  try {
    const nowIso = new Date().toISOString();
    const weekAgoIso = new Date(Date.now() - 7 * 86400_000).toISOString();
    db.prepare(
      'DELETE FROM refresh_tokens WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)'
    ).run(nowIso, weekAgoIso);
    db.prepare(
      'DELETE FROM password_resets WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)'
    ).run(nowIso, weekAgoIso);
  } catch {
    // ignore cleanup errors on shutdown/startup
  }
}

const passwordSchema = z
  .string()
  .min(10, 'A senha deve ter no mínimo 10 caracteres.')
  .max(128, 'A senha é muito longa.')
  .regex(/[A-Z]/, 'Inclua ao menos 1 letra maiúscula.')
  .regex(/[a-z]/, 'Inclua ao menos 1 letra minúscula.')
  .regex(/[0-9]/, 'Inclua ao menos 1 número.')
  .regex(/[^A-Za-z0-9]/, 'Inclua ao menos 1 símbolo.');

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Formato de e-mail inválido.')
  .max(254);

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome (mín. 2 caracteres).').max(80),
  email: emailSchema,
  password: passwordSchema,
  acceptedTerms: z.boolean().optional(),
  privacyVersion: z.string().trim().max(32).optional(),
});

const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, 'Informe sua senha atual para confirmar a exclusão.').max(128),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe sua senha.').max(128),
});

const forgotSchema = z.object({
  email: emailSchema,
});

const resetSchema = z.object({
  email: emailSchema,
  code: z.string().trim().min(6, 'Código inválido.').max(64),
  newPassword: passwordSchema,
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual.').max(128),
  newPassword: passwordSchema,
});

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function signAccessToken(userId: string, email: string): string {
  return jwt.sign({ userId, email }, config.jwtAccessSecret, {
    expiresIn: config.accessTokenTtl as jwt.SignOptions['expiresIn'],
  });
}

function issueRefreshToken(userId: string, res: Response): string {
  const rawToken = crypto.randomBytes(48).toString('base64url');
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + config.refreshTokenDays * 86400_000);

  db.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, tokenHash, expires.toISOString(), now.toISOString());

  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: config.isProd ? 'strict' : 'lax',
    path: '/api/auth',
    maxAge: config.refreshTokenDays * 86400_000,
  });

  return rawToken;
}

function formatZodError(err: z.ZodError): { error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  const firstMsg = err.issues[0]?.message || 'Dados inválidos.';
  return { error: firstMsg, fieldErrors };
}

authRouter.post('/register', authLimiter, async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const { name, email, password, acceptedTerms, privacyVersion } = parsed.data;
  const adminCount = countAllAdmins();
  const isConfiguredAdmin = isAdminEmailConfigured(email);
  const { allowRegistration } = getDynamicServerSettings();

  if (adminCount > 0 && !isConfiguredAdmin && !allowRegistration) {
    res.status(403).json({
      error: 'Cadastros públicos desativados pelo administrador deste servidor.',
    });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
    | { id: string }
    | undefined;
  if (existing) {
    res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
    return;
  }

  const role: 'admin' | 'user' = adminCount === 0 || isConfiguredAdmin ? 'admin' : 'user';
  const status: 'active' = 'active';
  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const nowMs = Date.now();
  const termsAcceptedAt = acceptedTerms ? now : null;
  const recordedPrivacyVersion = acceptedTerms ? (privacyVersion || '2026-01') : null;

  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, role, status, last_login_at, failed_attempts, locked_until, terms_accepted_at, privacy_version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, ?)`
  ).run(
    userId,
    email,
    name,
    passwordHash,
    role,
    status,
    nowMs,
    termsAcceptedAt,
    recordedPrivacyVersion,
    now,
    now
  );

  const accessToken = signAccessToken(userId, email);
  const refreshToken = issueRefreshToken(userId, res);

  recordSecurityEvent({
    userId,
    eventType: 'auth.register',
    ipAddress: req.ip,
    userAgent: String(req.headers['user-agent'] || ''),
    details: `role=${role}`,
  });

  res.status(201).json({
    accessToken,
    ...(shouldReturnRefreshTokenInBody(req) ? { refreshToken } : {}),
    user: { id: userId, email, name, role, status },
  });
});

authRouter.post('/login', authLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const { email, password } = parsed.data;
  const user = db
    .prepare(
      'SELECT id, email, name, password_hash, role, status, failed_attempts, locked_until FROM users WHERE email = ?'
    )
    .get(email) as
    | {
        id: string;
        email: string;
        name: string;
        password_hash: string;
        role: string;
        status: string;
        failed_attempts: number;
        locked_until: string | null;
      }
    | undefined;

  if (!user) {
    // Constant-time-ish dummy compare to resist timing enumeration
    await bcrypt.compare(password, '$2a$12$invalidhashpaddingtopreventtiming000000000000000000000');
    res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({
      error: 'Sua conta foi desativada pelo administrador deste servidor.',
    });
    return;
  }

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000);
    res.status(423).json({
      error: `Conta temporariamente bloqueada por segurança. Tente novamente em ${mins} min.`,
    });
    return;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const attempts = (user.failed_attempts ?? 0) + 1;
    const lockedUntil =
      attempts >= config.maxFailedLoginAttempts
        ? new Date(Date.now() + config.lockoutMinutes * 60_000).toISOString()
        : null;
    db.prepare(
      'UPDATE users SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?'
    ).run(attempts, lockedUntil, new Date().toISOString(), user.id);

    if (lockedUntil) {
      recordSecurityEvent({
        userId: user.id,
        eventType: 'auth.login_locked',
        ipAddress: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
        details: `attempts=${attempts}`,
      });
      res.status(423).json({
        error: `Muitas tentativas inválidas. Conta bloqueada por ${config.lockoutMinutes} minutos.`,
      });
      return;
    }
    recordSecurityEvent({
      userId: user.id,
      eventType: 'auth.login_failed',
      ipAddress: req.ip,
      userAgent: String(req.headers['user-agent'] || ''),
      details: `attempts=${attempts}`,
    });
    res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    return;
  }

  // Reset failed attempts & record last_login_at on success
  const role: 'admin' | 'user' = user.role === 'admin' ? 'admin' : 'user';
  db.prepare(
    'UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?'
  ).run(Date.now(), new Date().toISOString(), user.id);

  recordSecurityEvent({
    userId: user.id,
    eventType: 'auth.login_success',
    ipAddress: req.ip,
    userAgent: String(req.headers['user-agent'] || ''),
  });

  const accessToken = signAccessToken(user.id, user.email);
  const refreshToken = issueRefreshToken(user.id, res);

  res.json({
    accessToken,
    ...(shouldReturnRefreshTokenInBody(req) ? { refreshToken } : {}),
    user: { id: user.id, email: user.email, name: user.name, role, status: 'active' as const },
  });
});

authRouter.post('/refresh', refreshLimiter, (req: Request, res: Response) => {
  const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const bodyToken =
    typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()
      ? req.body.refreshToken.trim()
      : undefined;
  const rawToken = cookieToken || bodyToken;
  if (!rawToken) {
    res.status(401).json({ error: 'Sessão não encontrada.' });
    return;
  }

  const tokenHash = sha256(rawToken);
  const record = db
    .prepare(
      `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at, u.email, u.name, u.role, u.status
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: string;
        user_id: string;
        expires_at: string;
        revoked_at: string | null;
        email: string;
        name: string;
        role: string;
        status: string;
      }
    | undefined;

  if (!record || record.revoked_at || new Date(record.expires_at).getTime() <= Date.now()) {
    // Reuse detection: if token was already revoked, revoke all user sessions
    if (record?.revoked_at) {
      db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
        new Date().toISOString(),
        record.user_id
      );
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
    return;
  }

  if (record.status !== 'active') {
    db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
      new Date().toISOString(),
      record.user_id
    );
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.status(403).json({
      error: 'Sua conta foi desativada pelo administrador deste servidor.',
    });
    return;
  }

  // Rotate refresh token
  db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    record.id
  );

  const role: 'admin' | 'user' = record.role === 'admin' ? 'admin' : 'user';
  const accessToken = signAccessToken(record.user_id, record.email);
  const refreshToken = issueRefreshToken(record.user_id, res);

  res.json({
    accessToken,
    ...(shouldReturnRefreshTokenInBody(req) ? { refreshToken } : {}),
    user: {
      id: record.user_id,
      email: record.email,
      name: record.name,
      role,
      status: 'active' as const,
    },
  });
});

authRouter.post('/logout', (req: Request, res: Response) => {
  const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const bodyToken =
    typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()
      ? req.body.refreshToken.trim()
      : undefined;
  const rawToken = cookieToken || bodyToken;
  if (rawToken) {
    db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?').run(
      new Date().toISOString(),
      sha256(rawToken)
    );
  }
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = db
    .prepare(
      'SELECT id, email, name, role, status, created_at, last_login_at, last_sync_at FROM users WHERE id = ?'
    )
    .get(req.auth!.userId) as
    | {
        id: string;
        email: string;
        name: string;
        role: string;
        status: string;
        created_at: string;
        last_login_at: number | null;
        last_sync_at: number | null;
      }
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  res.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role === 'admin' ? 'admin' : 'user',
      status: user.status === 'disabled' ? 'disabled' : 'active',
      createdAt: user.created_at,
      lastLoginAt: user.last_login_at,
      lastSyncAt: user.last_sync_at,
    },
  });
});

authRouter.post('/forgot-password', authLimiter, (req: Request, res: Response) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const { email } = parsed.data;
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
    | { id: string }
    | undefined;

  let devResetCode: string | undefined;
  if (user) {
    const code = String(crypto.randomInt(100000, 999999));
    const now = new Date();
    const expires = new Date(now.getTime() + 15 * 60_000);
    db.prepare(
      `INSERT INTO password_resets (id, user_id, code_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), user.id, sha256(code), expires.toISOString(), now.toISOString());

    recordSecurityEvent({
      userId: user.id,
      eventType: 'auth.password_reset_requested',
      ipAddress: req.ip,
      userAgent: String(req.headers['user-agent'] || ''),
    });

    if (!config.isProd) {
      devResetCode = code;
    }
  }

  res.json({
    ok: true,
    message: 'Se o e-mail existir, um código de recuperação válido por 15 minutos foi gerado.',
    ...(devResetCode ? { devResetCode } : {}),
  });
});

authRouter.post('/reset-password', authLimiter, async (req: Request, res: Response) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const { email, code, newPassword } = parsed.data;
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
    | { id: string }
    | undefined;
  if (!user) {
    res.status(400).json({ error: 'Código inválido ou expirado.' });
    return;
  }

  const latestReset = db
    .prepare(
      `SELECT id, code_hash, expires_at, used_at, attempts FROM password_resets
       WHERE user_id = ? AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(user.id) as
    | { id: string; code_hash: string; expires_at: string; used_at: string | null; attempts: number }
    | undefined;

  if (
    !latestReset ||
    latestReset.used_at ||
    new Date(latestReset.expires_at).getTime() <= Date.now()
  ) {
    res.status(400).json({ error: 'Código inválido ou expirado.' });
    return;
  }

  const providedHash = sha256(code);
  const hashMatches =
    providedHash.length === latestReset.code_hash.length &&
    crypto.timingSafeEqual(Buffer.from(providedHash), Buffer.from(latestReset.code_hash));

  if (!hashMatches) {
    const nextAttempts = (latestReset.attempts ?? 0) + 1;
    if (nextAttempts >= MAX_RESET_CODE_ATTEMPTS) {
      db.prepare('UPDATE password_resets SET attempts = ?, used_at = ? WHERE id = ?').run(
        nextAttempts,
        new Date().toISOString(),
        latestReset.id
      );
      res.status(429).json({
        error: 'Muitas tentativas incorretas. Solicite um novo código de recuperação.',
      });
      return;
    }
    db.prepare('UPDATE password_resets SET attempts = ? WHERE id = ?').run(
      nextAttempts,
      latestReset.id
    );
    res.status(400).json({ error: 'Código inválido ou expirado.' });
    return;
  }

  const now = new Date().toISOString();
  const newHash = await bcrypt.hash(newPassword, config.bcryptRounds);

  db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?').run(
    newHash,
    now,
    user.id
  );
  db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(now, latestReset.id);
  db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
    now,
    user.id
  );

  recordSecurityEvent({
    userId: user.id,
    eventType: 'auth.password_reset_completed',
    ipAddress: req.ip,
    userAgent: String(req.headers['user-agent'] || ''),
  });

  res.json({ ok: true, message: 'Senha redefinida com sucesso! Faça login com a nova senha.' });
});

// LGPD Art. 18, VI — Self-service definitive deletion of account & all personal data
authRouter.delete('/me', refreshLimiter, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = deleteAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const userId = req.auth!.userId;
  const user = db
    .prepare('SELECT id, email, password_hash, role, status FROM users WHERE id = ?')
    .get(userId) as
    | { id: string; email: string; password_hash: string; role: string; status: string }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  const passwordValid = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
  if (!passwordValid) {
    res.status(401).json({ error: 'Senha atual incorreta.' });
    return;
  }

  if (user.role === 'admin' && user.status === 'active' && countActiveAdmins() <= 1) {
    res.status(400).json({
      error:
        'Você é o último administrador ativo deste servidor. Promova outro administrador antes de excluir sua conta.',
    });
    return;
  }

  const userShas = (
    db
      .prepare('SELECT DISTINCT sha256 FROM attachments WHERE user_id = ?')
      .all(user.id) as Array<{ sha256: string }>
  ).map((r) => r.sha256);

  // Cascade deletes workspaces, backups, refresh_tokens, password_resets, document_daily_versions, attachments
  db.prepare('DELETE FROM users WHERE id = ?').run(user.id);

  // Remove orphaned binary attachment files exclusively owned by this user
  const baseDir = path.resolve(config.attachmentsDir);
  let cleanedFiles = 0;
  for (const sha of userShas) {
    const stillUsed = db.prepare('SELECT 1 FROM attachments WHERE sha256 = ? LIMIT 1').get(sha);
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
    user.id,
    user.email,
    'user.self_delete',
    user.email,
    `cleanedAttachmentFiles=${cleanedFiles}`
  );
  recordSecurityEvent({
    userId: user.id,
    eventType: 'auth.account_deleted',
    ipAddress: req.ip,
    userAgent: String(req.headers['user-agent'] || ''),
    details: `cleanedAttachmentFiles=${cleanedFiles}`,
  });

  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
  res.json({
    ok: true,
    message: 'Conta e todos os dados sincronizados foram excluídos definitivamente.',
  });
});

authRouter.post('/change-password', refreshLimiter, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const { currentPassword, newPassword } = parsed.data;
  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(req.auth!.userId) as { id: string; password_hash: string } | undefined;

  if (!user) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  const ok = await bcrypt.compare(currentPassword, user.password_hash);
  if (!ok) {
    res.status(401).json({ error: 'Senha atual incorreta.' });
    return;
  }

  const now = new Date().toISOString();
  const newHash = await bcrypt.hash(newPassword, config.bcryptRounds);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    newHash,
    now,
    user.id
  );
  db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
    now,
    user.id
  );
  issueRefreshToken(user.id, res);

  recordSecurityEvent({
    userId: user.id,
    eventType: 'auth.password_changed',
    ipAddress: req.ip,
    userAgent: String(req.headers['user-agent'] || ''),
  });

  res.json({ ok: true, message: 'Senha alterada com sucesso.' });
});
