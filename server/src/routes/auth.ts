import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  countAllAdmins,
  db,
  getDynamicServerSettings,
  isAdminEmailConfigured,
} from '../db.js';
import { config } from '../config.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'zurea_refresh_token';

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

  const { name, email, password } = parsed.data;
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

  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, role, status, last_login_at, failed_attempts, locked_until, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`
  ).run(userId, email, name, passwordHash, role, status, nowMs, now, now);

  const accessToken = signAccessToken(userId, email);
  const refreshToken = issueRefreshToken(userId, res);

  res.status(201).json({
    accessToken,
    refreshToken,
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
      res.status(423).json({
        error: `Muitas tentativas inválidas. Conta bloqueada por ${config.lockoutMinutes} minutos.`,
      });
      return;
    }
    res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    return;
  }

  // Reset failed attempts & record last_login_at on success
  const role: 'admin' | 'user' = user.role === 'admin' ? 'admin' : 'user';
  db.prepare(
    'UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?'
  ).run(Date.now(), new Date().toISOString(), user.id);

  const accessToken = signAccessToken(user.id, user.email);
  const refreshToken = issueRefreshToken(user.id, res);

  res.json({
    accessToken,
    refreshToken,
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
    refreshToken,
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

  const resetRow = db
    .prepare(
      `SELECT id, expires_at, used_at FROM password_resets
       WHERE user_id = ? AND code_hash = ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(user.id, sha256(code)) as
    | { id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (!resetRow || resetRow.used_at || new Date(resetRow.expires_at).getTime() <= Date.now()) {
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
  db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(now, resetRow.id);
  db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
    now,
    user.id
  );

  res.json({ ok: true, message: 'Senha redefinida com sucesso! Faça login com a nova senha.' });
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

  res.json({ ok: true, message: 'Senha alterada com sucesso.' });
});
