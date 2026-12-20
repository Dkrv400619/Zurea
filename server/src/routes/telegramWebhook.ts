import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { db, logAdminAction } from '../db.js';
import { AuthenticatedRequest, requireAdmin, requireAuth } from '../middleware/auth.js';

export const telegramRouter = Router();

interface TelegramUpdate {
  message?: {
    message_id?: number;
    chat?: { id?: number | string; first_name?: string; username?: string };
    text?: string;
    caption?: string;
  };
}

const SETTING_KEYS = {
  enabled: 'telegram_enabled',
  botToken: 'telegram_bot_token',
  webhookSecret: 'telegram_webhook_secret',
  allowedChatIds: 'telegram_allowed_chat_ids',
  targetUserEmail: 'telegram_target_user_email',
} as const;

function readSetting(key: string): string {
  const row = db
    .prepare('SELECT value FROM server_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value ?? '';
}

function writeSetting(key: string, value: string): void {
  db.prepare(
    `INSERT INTO server_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, Date.now());
}

function maskToken(token: string): string {
  if (!token) return '';
  if (token.length <= 10) return '••••••••';
  return `${token.slice(0, 6)}••••${token.slice(-4)}`;
}

export function getTelegramConfig() {
  const dbEnabled = readSetting(SETTING_KEYS.enabled);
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

  // Enabled if explicitly enabled in DB, or if DB not set yet and env secret exists
  const enabled =
    dbEnabled !== ''
      ? dbEnabled === 'true' && Boolean(webhookSecret)
      : Boolean(webhookSecret);

  return {
    enabled,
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

async function replyTelegram(botToken: string, chatId: string | number, text: string): Promise<void> {
  if (!botToken) return;
  try {
    await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
  } catch {
    // Non-blocking reply
  }
}

/**
 * Authenticated status check so any logged-in user can check if Telegram Inbox Bot is active.
 */
telegramRouter.get('/status', requireAuth, (_req: Request, res: Response) => {
  const cfg = getTelegramConfig();
  res.json({
    enabled: cfg.enabled,
    hasBotToken: Boolean(cfg.botToken),
    hasChatAllowlist: cfg.allowedChatIds.length > 0,
    targetUserConfigured: Boolean(cfg.targetUserEmail),
  });
});

/**
 * Admin: read current Telegram Bot configuration (token is always masked).
 */
telegramRouter.get('/config', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const cfg = getTelegramConfig();
  res.json({
    enabled: cfg.enabled,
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

/**
 * Admin: save Telegram Bot configuration directly into SQLite (no .env editing needed).
 */
telegramRouter.put('/config', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const body = (req.body || {}) as {
    enabled?: boolean;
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
  writeSetting(SETTING_KEYS.webhookSecret, nextSecret);
  if (typeof body.botToken === 'string' && body.botToken.trim().length > 0) {
    writeSetting(SETTING_KEYS.botToken, body.botToken.trim());
  }
  writeSetting(SETTING_KEYS.allowedChatIds, nextChatIds);
  writeSetting(SETTING_KEYS.targetUserEmail, nextEmail);

  if (req.auth) {
    logAdminAction(
      req.auth.userId,
      req.auth.email,
      'telegram_config_updated',
      'telegram_bot',
      JSON.stringify({ enabled: nextEnabled, hasToken: Boolean(nextToken) })
    );
  }

  res.json({
    ok: true,
    enabled: nextEnabled && Boolean(nextSecret),
    hasBotToken: Boolean(nextToken),
    botTokenMasked: maskToken(nextToken),
    webhookSecret: nextSecret,
    webhookPath: `/api/integrations/telegram/webhook/${nextSecret}`,
    allowedChatIds: nextChatIds,
    targetUserEmail: nextEmail,
  });
});

/**
 * Admin: automatically validate bot token via Telegram getMe and register the webhook URL.
 */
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
          'O Telegram exige uma URL pública HTTPS para o webhook (ex.: https://seu-servidor.ts.net).',
      });
      return;
    }

    const webhookUrl = `${cleanBase}/api/integrations/telegram/webhook/${secret}`;

    try {
      const meRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(cfg.botToken)}/getMe`
      );
      const meData = (await meRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
        result?: { username?: string; first_name?: string };
      };
      if (!meRes.ok || !meData.ok) {
        res.status(400).json({
          error: `Token do Telegram inválido: ${meData.description || `HTTP ${meRes.status}`}`,
        });
        return;
      }

      const hookRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(cfg.botToken)}/setWebhook`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: webhookUrl }),
        }
      );
      const hookData = (await hookRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
      };
      if (!hookRes.ok || !hookData.ok) {
        res.status(400).json({
          error: `Falha ao registrar webhook no Telegram: ${hookData.description || `HTTP ${hookRes.status}`}`,
        });
        return;
      }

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
        botUsername: meData.result?.username ? `@${meData.result.username}` : 'Bot Telegram',
        webhookUrl,
      });
    } catch (err) {
      res.status(502).json({
        error: `Não foi possível contatar api.telegram.org: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
);

/**
 * Telegram Bot Webhook: turns any incoming Telegram message/link into a new Inbox note
 * in the target user's Zurea workspace.
 */
telegramRouter.post('/webhook/:secret', async (req: Request, res: Response) => {
  const cfg = getTelegramConfig();
  if (!cfg.enabled) {
    res.status(404).json({ error: 'Integração Telegram desativada neste servidor.' });
    return;
  }

  const providedSecret = String(req.params.secret || '');
  if (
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

  if (cfg.allowedChatIds.length > 0 && !cfg.allowedChatIds.includes(String(chatId))) {
    await replyTelegram(
      cfg.botToken,
      chatId,
      '⛔ Chat não autorizado no servidor Zurea.'
    );
    res.status(403).json({ error: 'Chat não autorizado.' });
    return;
  }

  // Handle /start helper command
  if (rawText === '/start') {
    await replyTelegram(
      cfg.botToken,
      chatId,
      `✅ Bot Zurea conectado! Seu Chat ID é: ${chatId}\nEnvie qualquer texto ou link aqui para salvar direto na sua Inbox do Zurea.`
    );
    res.json({ ok: true });
    return;
  }

  // Resolve target user (by targetUserEmail or first active admin)
  const targetUser = (cfg.targetUserEmail
    ? db
        .prepare("SELECT id, email FROM users WHERE lower(email) = ? AND status = 'active' LIMIT 1")
        .get(cfg.targetUserEmail)
    : db
        .prepare("SELECT id, email FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at ASC LIMIT 1")
        .get()) as { id: string; email: string } | undefined;

  if (!targetUser) {
    await replyTelegram(cfg.botToken, chatId, '❌ Nenhum usuário ativo encontrado no servidor Zurea.');
    res.status(404).json({ error: 'Usuário destino não encontrado.' });
    return;
  }

  const wsRow = db
    .prepare('SELECT state_json, version FROM workspaces WHERE user_id = ?')
    .get(targetUser.id) as { state_json: string; version: number } | undefined;

  const now = new Date().toISOString();
  const state = wsRow
    ? (JSON.parse(wsRow.state_json) as {
        spaces?: Array<{ id: string; name: string; icon?: string; color?: string; createdAt?: string }>;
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
  let inboxSpace = spaces.find((s) => (s.name || '').toLowerCase() === 'inbox');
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
      'UPDATE workspaces SET state_json = ?, version = ?, updated_at = ? WHERE user_id = ?'
    ).run(serialized, nextVersion, now, targetUser.id);
  } else {
    db.prepare(
      'INSERT INTO workspaces (user_id, state_json, version, updated_at) VALUES (?, ?, ?, ?)'
    ).run(targetUser.id, serialized, nextVersion, now);
  }

  await replyTelegram(cfg.botToken, chatId, `✅ Salvo na Inbox do Zurea: "${title}"`);
  res.json({ ok: true, documentId: newDoc.id, version: nextVersion });
});
