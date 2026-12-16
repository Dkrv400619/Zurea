import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const isProd = process.env.NODE_ENV === 'production';

function requireSecret(envName: string, devFallbackSeed: string): string {
  const val = process.env[envName]?.trim();
  if (val && val.length >= 32) return val;
  if (isProd) {
    throw new Error(`[Zurea Server] Missing or weak required env var ${envName} (min 32 chars in production).`);
  }
  // Deterministic dev-only secret (never used in production)
  return crypto.createHash('sha256').update(`zurea-dev-only-${devFallbackSeed}`).digest('hex');
}

export const config = {
  isProd,
  port: Number(process.env.PORT || 3001),
  host: process.env.HOST || '0.0.0.0',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtAccessSecret: requireSecret('JWT_ACCESS_SECRET', 'access'),
  jwtRefreshSecret: requireSecret('JWT_REFRESH_SECRET', 'refresh'),
  accessTokenTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshTokenDays: Number(process.env.JWT_REFRESH_DAYS || 14),
  dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'zurea.db'),
  attachmentsDir:
    process.env.ATTACHMENTS_DIR || path.resolve(process.cwd(), 'data', 'attachments'),
  maxAttachmentBytes: Number(process.env.MAX_ATTACHMENT_BYTES || 25 * 1024 * 1024),
  enforceHttps: process.env.ENFORCE_HTTPS === 'true',
  maxFailedLoginAttempts: Number(process.env.MAX_FAILED_LOGINS || 5),
  lockoutMinutes: Number(process.env.LOCKOUT_MINUTES || 15),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
};
