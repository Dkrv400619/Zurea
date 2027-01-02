import express, { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { pruneExpiredSecurityData, runAutomaticSqliteBackup } from './db.js';
import { authRouter, pruneExpiredAuthTokens } from './routes/auth.js';
import { adminRouter } from './routes/adminRoutes.js';
import { workspaceRouter } from './routes/workspace.js';
import { attachmentsRouter } from './routes/attachments.js';
import {
  startTelegramPollingIfEnabled,
  telegramRouter,
} from './routes/telegramWebhook.js';
import {
  documentVersionsRouter,
  pruneExpiredServerDailyVersions,
} from './routes/documentVersions.js';
import {
  geminiConnectorRouter,
  mountGeminiOAuthDiscovery,
} from './routes/geminiConnector.js';

const app = express();

app.set('trust proxy', 1);

// Enforce HTTPS in production when enabled behind reverse proxy
if (config.isProd && config.enforceHttps) {
  app.use((req: Request, res: Response, next: NextFunction) => {
    const proto = req.headers['x-forwarded-proto'];
    if (proto && proto !== 'https') {
      res.redirect(301, `https://${req.headers.host}${req.url}`);
      return;
    }
    next();
  });
}

function readServerVersion(): string {
  if (process.env.npm_package_version) return process.env.npm_package_version;
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    if (pkg.version) return pkg.version;
  } catch {
    // ignore
  }
  return '2.5.0';
}

const SERVER_VERSION = readServerVersion();

const PACKAGED_APP_ORIGINS = new Set([
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'capacitor://localhost',
  'ionic://localhost',
  'https://localhost',
  'http://localhost',
]);

function getRequestOrigin(req: Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  return host ? `${proto}://${host}` : '';
}

function isOriginAllowed(origin: string, req?: Request): boolean {
  if (!config.isProd) return true;
  // Always allow same-origin requests (e.g. Tailscale / custom domain behind reverse proxy)
  if (req) {
    const reqOrigin = getRequestOrigin(req);
    if (reqOrigin && origin === reqOrigin) return true;
  }
  // Never reflect arbitrary wildcard origins when credentials: true is active in production
  const explicitOrigins = config.corsOrigins.filter((o) => o !== '*');
  if (explicitOrigins.includes(origin)) return true;
  if (PACKAGED_APP_ORIGINS.has(origin)) return true;
  return false;
}

if (config.isProd && config.corsOrigins.includes('*')) {
  console.warn(
    '[Zurea Security] CORS_ORIGIN="*" foi ignorado em produção por segurança (credentials: true). Defina as origens HTTPS exatas em CORS_ORIGIN.'
  );
}

const AI_AND_OCR_CONNECT_SOURCES = [
  'https://generativelanguage.googleapis.com',
  'https://api.openai.com',
  'https://api.groq.com',
  'http://localhost:11434',
  'http://127.0.0.1:11434',
  'https://cdn.jsdelivr.net',
  'https://tessdata.projectnaptha.com',
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
];

const cspConnectSources = [
  "'self'",
  ...config.corsOrigins.filter((o) => o !== '*'),
  ...AI_AND_OCR_CONNECT_SOURCES,
];

// Security headers (Helmet + HSTS)
app.use(
  helmet({
    contentSecurityPolicy: config.isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
            mediaSrc: ["'self'", 'blob:', 'https:'],
            workerSrc: ["'self'", 'blob:'],
            frameSrc: [
              "'self'",
              'blob:',
              'https://www.youtube.com',
              'https://www.loom.com',
              'https://www.figma.com',
              'https://drive.google.com',
              'https://maps.google.com',
              'https://www.google.com',
            ],
            connectSrc: cspConnectSources,
          },
        }
      : false,
    hsts: config.isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
  })
);

// Public CORS (no cookies) for RFC 9728 / RFC 8414 OAuth discovery & MCP connector routes
app.use(
  ['/.well-known', '/api/connectors/gemini/mcp', '/api/connectors/gemini/oauth', '/api/connectors/gemini/openapi.json'],
  cors({
    origin: '*',
    credentials: false,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Accept', 'X-API-Key', 'X-Zurea-Connector-Token', 'MCP-Protocol-Version', 'Mcp-Session-Id'],
    exposedHeaders: ['WWW-Authenticate', 'Mcp-Session-Id'],
  })
);

app.use((req: Request, res: Response, next: NextFunction) => {
  // Skip credentialed CORS for public discovery/MCP routes already handled above
  if (
    req.path.startsWith('/.well-known/') ||
    req.path === '/api/connectors/gemini/mcp' ||
    req.path.startsWith('/api/connectors/gemini/oauth/') ||
    req.path === '/api/connectors/gemini/openapi.json'
  ) {
    next();
    return;
  }
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (isOriginAllowed(origin, req)) {
        return callback(null, true);
      }
      // Standard CORS deny without throwing HTTP 500
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept',
      'X-Attachment-Name',
      'X-Attachment-Sha256',
      'X-Zurea-Client',
      'X-Zurea-Connector-Token',
    ],
  })(req, res, next);
});

app.use(cookieParser());

// HTTP Gzip compression for JSON API & static assets (skips already-compressed binary attachments)
app.use(
  compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.path.startsWith('/api/attachments/')) return false;
      return compression.filter(req, res);
    },
  })
);

// General API rate limit
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// Binary attachment routes mounted before express.json() so raw streams (including .json files) are preserved
app.use('/api/attachments', attachmentsRouter);

// Tight JSON body limits on auth, admin, and webhook routes (DoS / memory exhaustion defense)
const smallJsonParser = express.json({ limit: '64kb' });
const connectorJsonParser = express.json({ limit: '2mb' });
const workspaceJsonParser = express.json({ limit: '25mb' });

app.get('/api/health', (_req: Request, res: Response) => {
  const now = new Date().toISOString();
  res.json({
    ok: true,
    app: 'zurea',
    version: SERVER_VERSION,
    service: 'zurea-api',
    timestamp: now,
    time: now,
  });
});

app.use('/api/auth', smallJsonParser, authRouter);
app.use('/api/admin', smallJsonParser, adminRouter);
app.use('/api/integrations/telegram', smallJsonParser, telegramRouter);
app.use('/api/connectors/gemini', connectorJsonParser, geminiConnectorRouter);
mountGeminiOAuthDiscovery(app);
app.use('/api', workspaceJsonParser, documentVersionsRouter);
app.use('/api', workspaceJsonParser, workspaceRouter);

// Automatic 15-day retention & expired auth token cleanup on boot and every 6 hours
pruneExpiredServerDailyVersions();
pruneExpiredAuthTokens();
startTelegramPollingIfEnabled();
const HISTORY_PRUNE_INTERVAL_MS = 6 * 60 * 60 * 1000;
setInterval(() => {
  pruneExpiredServerDailyVersions();
  pruneExpiredAuthTokens();
}, HISTORY_PRUNE_INTERVAL_MS).unref?.();

// Serve built frontend in production (unified PC + Mobile deployment)
const distDir = path.resolve(process.cwd(), '..', 'dist');
if (config.isProd && fs.existsSync(distDir)) {
  // Immutable long-term cache for content-hashed Vite bundles under /assets/
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      maxAge: '1y',
      immutable: true,
    })
  );
  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('*', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global Express Error Handler (never leaks stack traces to clients)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Zurea API Error]', err.message);
  res.status(500).json({
    error: 'Erro interno do servidor. Tente novamente em instantes.',
  });
});

// Scheduled security retention & daily hot SQLite backup (non-blocking)
if (process.env.NODE_ENV !== 'test') {
  const autoBackupEnabled = process.env.AUTO_BACKUP_ENABLED !== 'false';
  const autoBackupKeepDays = Math.max(1, Number(process.env.AUTO_BACKUP_KEEP_DAYS || '7') || 7);
  const logRetentionDays = Math.max(30, Number(process.env.ACCESS_LOG_RETENTION_DAYS || '180') || 180);

  const runDailyMaintenance = () => {
    pruneExpiredSecurityData(logRetentionDays);
    if (autoBackupEnabled) {
      runAutomaticSqliteBackup(autoBackupKeepDays);
    }
  };

  runDailyMaintenance();
  const maintenanceTimer = setInterval(runDailyMaintenance, 12 * 60 * 60 * 1000);
  maintenanceTimer.unref();
}

app.listen(config.port, config.host, () => {
  console.log(`[Zurea API] Running on http://${config.host}:${config.port} (${config.isProd ? 'production' : 'development'})`);
});
