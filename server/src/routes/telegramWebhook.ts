import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import https from 'node:https';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { db, logAdminAction } from '../db.js';
import { AuthenticatedRequest, requireAdmin, requireAuth } from '../middleware/auth.js';

export const telegramRouter = Router();

const telegramWebhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Limite de requisições do webhook excedido.' },
});

interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    chat?: { id?: number | string; first_name?: string; username?: string };
    text?: string;
    caption?: string;
  };
}

interface TelegramApiResponse<T = unknown> {
  ok?: boolean;
  description?: string;
  result?: T;
}

const SETTING_KEYS = {
  enabled: 'telegram_enabled',
  mode: 'telegram_mode', // 'polling' | 'webhook'
  botToken: 'telegram_bot_token',
  webhookSecret: 'telegram_webhook_secret',
  allowedChatIds: 'telegram_allowed_chat_ids',
  targetUserEmail: 'telegram_target_user_email',
} as const;

const ENCRYPTED_PREFIX = 'enc:v1:';
const SENSITIVE_KEYS = new Set<string>([SETTING_KEYS.botToken, SETTING_KEYS.webhookSecret]);

function deriveSettingsSecretKey(): Buffer {
  return crypto
    .createHash('sha256')
    .update(`zurea-settings-v1:${config.jwtAccessSecret}`)
    .digest();
}

function encryptSettingValue(plain: string): string {
  if (!plain) return '';
  const key = deriveSettingsSecretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
}

function decryptSettingValue(stored: string): string {
  if (!stored) return '';
  if (!stored.startsWith(ENCRYPTED_PREFIX)) return stored; // transparent legacy plaintext read
  try {
    const parts = stored.slice(ENCRYPTED_PREFIX.length).split('.');
    if (parts.length !== 3) return '';
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveSettingsSecretKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return '';
  }
}

function readSetting(key: string): string {
  const row = db
    .prepare('SELECT value FROM server_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  const raw = row?.value ?? '';
  return SENSITIVE_KEYS.has(key) ? decryptSettingValue(raw) : raw;
}

function writeSetting(key: string, value: string): void {
  const storedValue = SENSITIVE_KEYS.has(key) && value ? encryptSettingValue(value) : value;
  db.prepare(
    `INSERT INTO server_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, storedValue, Date.now());
}

function maskToken(token: string): string {
  if (!token) return '';
  if (token.length <= 10) return '••••••••';
  return `${token.slice(0, 6)}••••${token.slice(-4)}`;
}

/**
 * Direct HTTPS call to api.telegram.org forcing IPv4 (`family: 4`).
 * Avoids Node.js undici IPv6 Happy Eyeballs `fetch failed` timeouts on Linux/Docker/Tailscale servers.
 */
function telegramApiRequest<T = unknown>(
  botToken: string,
  method: string,
  payload?: Record<string, unknown>,
  timeoutMs = 15_000
): Promise<TelegramApiResponse<T>> {
  return new Promise((resolve, reject) => {
    const bodyStr = payload ? JSON.stringify(payload) : '';
    const req = https.request(
      {
        hostname: 'api.telegram.org',
        port: 443,
        path: `/bot${encodeURIComponent(botToken)}/${method}`,
        method: payload ? 'POST' : 'GET',
        family: 4,
        timeout: timeoutMs,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(bodyStr),
            }
          : undefined,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(raw) as TelegramApiResponse<T>;
            resolve(parsed);
          } catch {
            reject(new Error(`Resposta inválida do Telegram (HTTP ${res.statusCode ?? 0}).`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(
        new Error(
          `Tempo limite excedido (${Math.round(timeoutMs / 1000)}s) ao contatar api.telegram.org (IPv4).`
        )
      );
    });

    req.on('error', (err: NodeJS.ErrnoException) => {
      const code = err.code ? ` [${err.code}]` : '';
      reject(new Error(`${err.message}${code}`));
    });

    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

export function getTelegramConfig() {
  const dbEnabled = readSetting(SETTING_KEYS.enabled);
  const dbMode = readSetting(SETTING_KEYS.mode);
  const dbToken = readSetting(SETTING_KEYS.botToken).trim();
  const dbSecret = readSetting(SETTING_KEYS.webhookSecret).trim();
  const dbChatIds = readSetting(SETTING_KEYS.allowedChatIds).trim();
  const dbEmail = readSetting(SETTING_KEYS.targetUserEmail).trim().toLowerCase();

  const envSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const envEmail = (process.env.TELEGRAM_TARGET_USER_EMAIL || '').trim().toLowerCase();
  const envChatIds = (process.env.TELEGRAM_ALLOWED_CHAT_IDS || '').trim();

  const webhookSecret = dbSecret || envSecret;
  const botToken = dbToken || envToken;
  const targetUserEmail = dbEmail || envEmail;
  const allowedChatIdsRaw = dbChatIds || envChatIds;
  const allowedChatIds = allowedChatIdsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const mode: 'polling' | 'webhook' = dbMode === 'webhook' ? 'webhook' : 'polling';
  const enabled =
    dbEnabled !== ''
      ? dbEnabled === 'true' && Boolean(mode === 'polling' ? botToken : webhookSecret)
      : Boolean(webhookSecret);

  return {
    enabled,
    mode,
    webhookSecret,
    botToken,
    targetUserEmail,
    allowedChatIds,
    allowedChatIdsRaw,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function textToHtml(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const escaped = escapeHtml(line).replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" target="_blank" rel="noreferrer">$1</a>'
      );
      return `<p>${escaped}</p>`;
    })
    .join('');
}

async function replyTelegram(
  botToken: string,
  chatId: string | number,
  text: string
): Promise<void> {
  if (!botToken) return;
  try {
    await telegramApiRequest(botToken, 'sendMessage', { chat_id: chatId, text }, 10_000);
  } catch {
    // Non-blocking reply
  }
}

async function registerMinimalBotCommands(botToken: string): Promise<void> {
  if (!botToken) return;
  try {
    await telegramApiRequest(
      botToken,
      'setMyCommands',
      {
        commands: [
          { command: 'start', description: 'Verificar conexão e ver seu Chat ID' },
        ],
      },
      8_000
    );
  } catch {
    // Non-blocking
  }
}

async function processIncomingTelegramMessage(
  chatId: string | number,
  rawText: string,
  cfg: ReturnType<typeof getTelegramConfig>
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (cfg.allowedChatIds.length > 0 && !cfg.allowedChatIds.includes(String(chatId))) {
    await replyTelegram(cfg.botToken, chatId, '⛔ Chat não autorizado no servidor Zurea.');
    return { status: 403, body: { error: 'Chat não autorizado.' } };
  }

  if (/^\/start(?:@\w+)?(?:\s|$)/i.test(rawText)) {
    await replyTelegram(
      cfg.botToken,
      chatId,
      `✅ Bot Zurea conectado! Seu Chat ID é: ${chatId}\n\nEnvie qualquer texto, ideia ou link aqui para salvar direto na sua Inbox do Zurea e revisar depois.`
    );
    return { status: 200, body: { ok: true } };
  }

  try {
    const targetUser = (cfg.targetUserEmail
      ? db
          .prepare(
            "SELECT id, email FROM users WHERE lower(email) = ? AND (status = 'active' OR status IS NULL) LIMIT 1"
          )
          .get(cfg.targetUserEmail)
      : db
          .prepare(
            "SELECT id, email FROM users WHERE role = 'admin' AND (status = 'active' OR status IS NULL) ORDER BY created_at ASC LIMIT 1"
          )
          .get()) as { id: string; email: string } | undefined;

    if (!targetUser) {
      const hint = cfg.targetUserEmail
        ? `Conta "${cfg.targetUserEmail}" não encontrada no servidor.`
        : 'Nenhum usuário ativo encontrado no servidor.';
      await replyTelegram(cfg.botToken, chatId, `❌ ${hint}`);
      return { status: 404, body: { error: hint } };
    }

    const wsRow = db
      .prepare('SELECT data_json, version FROM workspaces WHERE user_id = ?')
      .get(targetUser.id) as { data_json: string; version: number } | undefined;

    const now = new Date().toISOString();
    const state = wsRow
      ? (JSON.parse(wsRow.data_json) as {
          spaces?: Array<{ id: string; name: string; icon?: string; color?: string; createdAt?: string; deletedAt?: string | null }>;
          documents?: Array<Record<string, unknown>>;
          [key: string]: unknown;
        })
      : {
          workspaceName: 'Zurea',
          theme: 'pure',
          spaces: [],
          databases: [],
          entities: [],
          views: [],
          documents: [],
          whiteboards: [],
          favorites: [],
          inbox: [],
        };

    const spaces = Array.isArray(state.spaces) ? state.spaces : [];
    let inboxSpace = spaces.find(
      (s) => !s.deletedAt && (s.name || '').trim().toLowerCase() === 'inbox'
    );
    if (!inboxSpace) {
      inboxSpace = {
        id: `space-inbox-${crypto.randomUUID().slice(0, 8)}`,
        name: 'Inbox',
        icon: '📥',
        color: '#6366F1',
        createdAt: now,
      };
      spaces.push(inboxSpace);
    }

    const firstLine = rawText.split('\n')[0].replace(/^https?:\/\//, '').trim();
    const title = (firstLine || 'Captura via Telegram').slice(0, 72);
    const newDoc = {
      id: `doc-tg-${crypto.randomUUID().slice(0, 12)}`,
      spaceId: inboxSpace.id,
      title,
      icon: '✈️',
      isPrivate: false,
      content: `<p><em>Capturado via Telegram em ${new Date().toLocaleString('pt-BR')}</em></p>${textToHtml(rawText)}`,
      createdAt: now,
      updatedAt: now,
    };

    const documents = Array.isArray(state.documents) ? state.documents : [];
    documents.unshift(newDoc);

    state.spaces = spaces;
    state.documents = documents;

    const nextVersion = (wsRow?.version ?? 0) + 1;
    const serialized = JSON.stringify(state);

    if (wsRow) {
      db.prepare(
        'UPDATE workspaces SET data_json = ?, version = ?, updated_at = ? WHERE user_id = ?'
      ).run(serialized, nextVersion, now, targetUser.id);
    } else {
      db.prepare(
        'INSERT INTO workspaces (user_id, data_json, version, updated_at) VALUES (?, ?, ?, ?)'
      ).run(targetUser.id, serialized, nextVersion, now);
    }

    await replyTelegram(cfg.botToken, chatId, `✅ Salvo na Inbox do Zurea: "${title}"`);
    return { status: 200, body: { ok: true, documentId: newDoc.id, version: nextVersion } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Telegram] Erro ao salvar nota na Inbox:', msg);
    await replyTelegram(cfg.botToken, chatId, '❌ Erro interno ao salvar na Inbox. Tente novamente.');
    return { status: 500, body: { error: 'Erro interno ao processar mensagem.' } };
  }
}

// ==================== BACKGROUND LONG POLLING WORKER ====================
let pollingActive = false;
let pollingOffset = 0;
let pollingTimer: ReturnType<typeof setTimeout> | null = null;

export function stopTelegramPolling(): void {
  pollingActive = false;
  if (pollingTimer) {
    clearTimeout(pollingTimer);
    pollingTimer = null;
  }
}

async function pollLoopTick(): Promise<void> {
  if (!pollingActive) return;
  const cfg = getTelegramConfig();
  if (!cfg.enabled || cfg.mode !== 'polling' || !cfg.botToken) {
    stopTelegramPolling();
    return;
  }

  try {
    const data = await telegramApiRequest<TelegramUpdate[]>(
      cfg.botToken,
      'getUpdates',
      { offset: pollingOffset, timeout: 20, allowed_updates: ['message'] },
      30_000
    );

    if (data.ok && Array.isArray(data.result)) {
      for (const upd of data.result) {
        if (typeof upd.update_id === 'number') {
          pollingOffset = Math.max(pollingOffset, upd.update_id + 1);
        }
        const chatId = upd.message?.chat?.id;
        const text = (upd.message?.text || upd.message?.caption || '').trim();
        if (chatId && text) {
          await processIncomingTelegramMessage(chatId, text, cfg);
        }
      }
    }
  } catch {
    if (pollingActive) {
      pollingTimer = setTimeout(() => {
        void pollLoopTick();
      }, 5000);
      pollingTimer.unref?.();
      return;
    }
  }

  if (pollingActive) {
    pollingTimer = setTimeout(() => {
      void pollLoopTick();
    }, 600);
    pollingTimer.unref?.();
  }
}

export function startTelegramPollingIfEnabled(): void {
  const cfg = getTelegramConfig();
  if (!cfg.enabled || cfg.mode !== 'polling' || !cfg.botToken) {
    stopTelegramPolling();
    return;
  }
  if (pollingActive) return;
  pollingActive = true;
  void pollLoopTick();
}

// ==================== ROUTES ====================

telegramRouter.get('/status', requireAuth, (_req: Request, res: Response) => {
  const cfg = getTelegramConfig();
  res.json({
    enabled: cfg.enabled,
    mode: cfg.mode,
    pollingActive,
    hasBotToken: Boolean(cfg.botToken),
    hasChatAllowlist: cfg.allowedChatIds.length > 0,
    targetUserConfigured: Boolean(cfg.targetUserEmail),
  });
});

telegramRouter.get('/config', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const cfg = getTelegramConfig();
  res.json({
    enabled: cfg.enabled,
    mode: cfg.mode,
    pollingActive,
    hasBotToken: Boolean(cfg.botToken),
    botTokenMasked: maskToken(cfg.botToken),
    webhookSecret: cfg.webhookSecret,
    webhookPath: cfg.webhookSecret
      ? `/api/integrations/telegram/webhook/${cfg.webhookSecret}`
      : '',
    allowedChatIds: cfg.allowedChatIdsRaw,
    targetUserEmail: cfg.targetUserEmail,
  });
});

telegramRouter.put('/config', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const body = (req.body || {}) as {
    enabled?: boolean;
    mode?: 'polling' | 'webhook';
    botToken?: string;
    allowedChatIds?: string;
    targetUserEmail?: string;
    regenerateSecret?: boolean;
  };

  const current = getTelegramConfig();
  const nextToken =
    typeof body.botToken === 'string' && body.botToken.trim().length > 0
      ? body.botToken.trim()
      : current.botToken;

  const nextSecret =
    body.regenerateSecret || !current.webhookSecret
      ? crypto.randomBytes(24).toString('hex')
      : current.webhookSecret;

  const nextMode: 'polling' | 'webhook' =
    body.mode === 'webhook' || body.mode === 'polling' ? body.mode : current.mode;

  const nextEnabled =
    typeof body.enabled === 'boolean' ? body.enabled : Boolean(nextToken);

  const nextChatIds =
    typeof body.allowedChatIds === 'string'
      ? body.allowedChatIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .join(', ')
      : current.allowedChatIdsRaw;

  const nextEmail =
    typeof body.targetUserEmail === 'string'
      ? body.targetUserEmail.trim().toLowerCase()
      : current.targetUserEmail;

  writeSetting(SETTING_KEYS.enabled, nextEnabled ? 'true' : 'false');
  writeSetting(SETTING_KEYS.mode, nextMode);
  writeSetting(SETTING_KEYS.webhookSecret, nextSecret);
  if (typeof body.botToken === 'string' && body.botToken.trim().length > 0) {
    writeSetting(SETTING_KEYS.botToken, body.botToken.trim());
  }
  writeSetting(SETTING_KEYS.allowedChatIds, nextChatIds);
  writeSetting(SETTING_KEYS.targetUserEmail, nextEmail);

  if (nextEnabled && nextMode === 'polling' && nextToken) {
    startTelegramPollingIfEnabled();
  } else {
    stopTelegramPolling();
  }

  if (req.auth) {
    logAdminAction(
      req.auth.userId,
      req.auth.email,
      'telegram_config_updated',
      'telegram_bot',
      JSON.stringify({ enabled: nextEnabled, mode: nextMode, hasToken: Boolean(nextToken) })
    );
  }

  res.json({
    ok: true,
    enabled: nextEnabled && Boolean(nextMode === 'polling' ? nextToken : nextSecret),
    mode: nextMode,
    pollingActive,
    hasBotToken: Boolean(nextToken),
    botTokenMasked: maskToken(nextToken),
    webhookSecret: nextSecret,
    webhookPath: `/api/integrations/telegram/webhook/${nextSecret}`,
    allowedChatIds: nextChatIds,
    targetUserEmail: nextEmail,
  });
});

telegramRouter.post(
  '/start-polling',
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(400).json({
        error: 'Salve primeiro o Token do Bot (@BotFather) antes de ativar.',
      });
      return;
    }

    try {
      const meData = await telegramApiRequest<{ username?: string; first_name?: string }>(
        cfg.botToken,
        'getMe'
      );
      if (!meData.ok) {
        res.status(400).json({
          error: `Token do Telegram inválido: ${meData.description || 'verifique o token no @BotFather'}`,
        });
        return;
      }

      await telegramApiRequest(cfg.botToken, 'deleteWebhook', { drop_pending_updates: false });
      await registerMinimalBotCommands(cfg.botToken);

      writeSetting(SETTING_KEYS.mode, 'polling');
      writeSetting(SETTING_KEYS.enabled, 'true');
      stopTelegramPolling();
      startTelegramPollingIfEnabled();

      if (req.auth) {
        logAdminAction(
          req.auth.userId,
          req.auth.email,
          'telegram_polling_started',
          meData.result?.username || 'telegram_bot',
          'polling'
        );
      }

      res.json({
        ok: true,
        mode: 'polling',
        botUsername: meData.result?.username ? `@${meData.result.username}` : 'Bot Telegram',
      });
    } catch (err) {
      res.status(502).json({
        error: `Não foi possível contatar api.telegram.org (IPv4): ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
);

telegramRouter.post(
  '/register-webhook',
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(400).json({
        error: 'Salve primeiro o Token do Bot (@BotFather) antes de ativar o webhook.',
      });
      return;
    }

    const secret = cfg.webhookSecret || crypto.randomBytes(24).toString('hex');
    if (!cfg.webhookSecret) {
      writeSetting(SETTING_KEYS.webhookSecret, secret);
    }

    const rawBase = String((req.body as { publicBaseUrl?: string })?.publicBaseUrl || '').trim();
    const cleanBase = rawBase.replace(/\/+$/, '');
    if (!/^https:\/\//i.test(cleanBase)) {
      res.status(400).json({
        error:
          'O Telegram exige uma URL pública HTTPS para o webhook. Para rede privada/Tailscale sem Funnel, use o botão "Ativar Bot (Modo Direto)".',
      });
      return;
    }

    const webhookUrl = `${cleanBase}/api/integrations/telegram/webhook/${secret}`;

    try {
      const meData = await telegramApiRequest<{ username?: string; first_name?: string }>(
        cfg.botToken,
        'getMe'
      );
      if (!meData.ok) {
        res.status(400).json({
          error: `Token do Telegram inválido: ${meData.description || 'verifique o token no @BotFather'}`,
        });
        return;
      }

      const hookData = await telegramApiRequest(cfg.botToken, 'setWebhook', {
        url: webhookUrl,
        secret_token: secret,
      });
      if (!hookData.ok) {
        res.status(400).json({
          error: `Falha ao registrar webhook no Telegram: ${hookData.description || 'verifique se a URL é acessível publicamente na internet'}`,
        });
        return;
      }
      await registerMinimalBotCommands(cfg.botToken);

      stopTelegramPolling();
      writeSetting(SETTING_KEYS.mode, 'webhook');
      writeSetting(SETTING_KEYS.enabled, 'true');

      if (req.auth) {
        logAdminAction(
          req.auth.userId,
          req.auth.email,
          'telegram_webhook_registered',
          meData.result?.username || 'telegram_bot',
          cleanBase
        );
      }

      res.json({
        ok: true,
        mode: 'webhook',
        botUsername: meData.result?.username ? `@${meData.result.username}` : 'Bot Telegram',
        webhookUrl,
      });
    } catch (err) {
      res.status(502).json({
        error: `Não foi possível contatar api.telegram.org (IPv4): ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
);

telegramRouter.post('/webhook/:secret', telegramWebhookLimiter, async (req: Request, res: Response) => {
  const cfg = getTelegramConfig();
  if (!cfg.enabled) {
    res.status(404).json({ error: 'Integração Telegram desativada neste servidor.' });
    return;
  }

  const headerSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
  const pathSecret = String(req.params.secret || '');
  const providedSecret = headerSecret || pathSecret;
  if (
    !cfg.webhookSecret ||
    providedSecret.length !== cfg.webhookSecret.length ||
    !crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(cfg.webhookSecret))
  ) {
    res.status(403).json({ error: 'Segredo de webhook inválido.' });
    return;
  }

  const update = (req.body || {}) as TelegramUpdate;
  const msg = update.message;
  const chatId = msg?.chat?.id;
  const rawText = (msg?.text || msg?.caption || '').trim();

  if (!chatId || !rawText) {
    res.json({ ok: true, ignored: true });
    return;
  }

  const result = await processIncomingTelegramMessage(chatId, rawText, cfg);
  res.status(result.status).json(result.body);
});
