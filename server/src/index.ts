import express, { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import './db.js';
import { authRouter } from './routes/auth.js';
import { workspaceRouter } from './routes/workspace.js';
import { attachmentsRouter } from './routes/attachments.js';
import {
  documentVersionsRouter,
  pruneExpiredServerDailyVersions,
} from './routes/documentVersions.js';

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
            connectSrc: ["'self'", ...config.corsOrigins],
          },
        }
      : false,
    hsts: config.isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (config.corsOrigins.includes(origin) || !config.isProd) {
        return callback(null, true);
      }
      return callback(new Error('Origem bloqueada pela política CORS.'));
    },
    credentials: true,
  })
);

app.use(cookieParser());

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

app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'zurea-api', time: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api', documentVersionsRouter);
app.use('/api', workspaceRouter);

// Automatic 15-day retention cleanup on boot and every 6 hours
pruneExpiredServerDailyVersions();
const HISTORY_PRUNE_INTERVAL_MS = 6 * 60 * 60 * 1000;
setInterval(() => {
  pruneExpiredServerDailyVersions();
}, HISTORY_PRUNE_INTERVAL_MS).unref?.();

// Serve built frontend in production (unified PC + Mobile deployment)
const distDir = path.resolve(process.cwd(), '..', 'dist');
if (config.isProd && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req: Request, res: Response) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global Express Error Handler (never leaks stack traces in production)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (!config.isProd) {
    console.error('[Zurea API Error]', err.message);
  }
  res.status(500).json({
    error: 'Erro interno do servidor. Tente novamente em instantes.',
  });
});

app.listen(config.port, config.host, () => {
  console.log(`[Zurea API] Running on http://${config.host}:${config.port} (${config.isProd ? 'production' : 'development'})`);
});
