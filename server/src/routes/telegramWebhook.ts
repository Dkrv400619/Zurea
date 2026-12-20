import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import https from 'node:https';
import { db, logAdminAction } from '../db.js';
import { AuthenticatedRequest, requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  getDefaultBaseUrlForProvider,
  getDefaultModelForProvider,
  normalizeProvider,
  runServerAiChat,
  searchRelevantDocs,
  ServerAiConfig,
  ServerAiProvider,
  simpleMarkdownToHtml,
  stripHtmlToPlain,
  WorkspaceDocLite,
  WorkspaceSpaceLite,
} from '../telegramAi.js';

export const telegramRouter = Router();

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
  aiEnabled: 'telegram_ai_enabled',
  aiProvider: 'telegram_ai_provider',
  aiApiKey: 'telegram_ai_api_key',
  aiModel: 'telegram_ai_model',
  aiBaseUrl: 'telegram_ai_base_url',
} as const;

const BOT_COMMANDS_MENU = [
  { command: 'ajuda', description: 'Ver todos os comandos do Zurea' },
  { command: 'ia', description: 'Perguntar à IA usando suas notas' },
  { command: 'nota', description: 'IA organiza texto bagunçado e salva na Inbox' },
  { command: 'resumir', description: 'Resumir uma nota ou texto longo com IA' },
  { command: 'flashcards', description: 'Gerar flashcards SM-2 sobre um tema' },
  { command: 'diario', description: 'Anexar anotação na Nota de Hoje' },
  { command: 'tarefa', description: 'Adicionar tarefa na Nota de Hoje' },
  { command: 'salvar', description: 'Salvar em espaço: /salvar Espaço | texto' },
  { command: 'buscar', description: 'Buscar nas suas notas do Zurea' },
  { command: 'espacos', description: 'Listar seus espaços disponíveis' },
];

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
      req.destroy(new Error(`Tempo limite excedido (${Math.round(timeoutMs / 1000)}s) ao contatar api.telegram.org (IPv4).`));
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

  const aiProvider = normalizeProvider(
    readSetting(SETTING_KEYS.aiProvider).trim() || process.env.TELEGRAM_AI_PROVIDER || 'gemini'
  );
  const aiApiKey =
    readSetting(SETTING_KEYS.aiApiKey).trim() || (process.env.TELEGRAM_AI_API_KEY || '').trim();
  const aiModel =
    readSetting(SETTING_KEYS.aiModel).trim() ||
    (process.env.TELEGRAM_AI_MODEL || '').trim() ||
    getDefaultModelForProvider(aiProvider);
  const aiBaseUrl =
    readSetting(SETTING_KEYS.aiBaseUrl).trim() ||
    (process.env.TELEGRAM_AI_BASE_URL || '').trim() ||
    getDefaultBaseUrlForProvider(aiProvider);
  const dbAiEnabled = readSetting(SETTING_KEYS.aiEnabled);
  const aiEnabled =
    dbAiEnabled !== ''
      ? dbAiEnabled === 'true'
      : Boolean(aiProvider === 'ollama' || aiApiKey);

  const ai: ServerAiConfig = {
    enabled: aiEnabled && (aiProvider === 'ollama' || Boolean(aiApiKey)),
    provider: aiProvider,
    apiKey: aiApiKey,
    model: aiModel,
    baseUrl: aiBaseUrl,
  };

  return {
    enabled,
    mode,
    webhookSecret,
    botToken,
    targetUserEmail,
    allowedChatIds,
    allowedChatIdsRaw,
    ai,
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
  // Split messages > 3900 chars safely for Telegram's 4096-char limit
  const chunks: string[] = [];
  let remaining = text.trim();
  while (remaining.length > 3900) {
    let splitAt = remaining.lastIndexOf('\n', 3900);
    if (splitAt < 1000) splitAt = 3900;
    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }
  if (remaining) chunks.push(remaining);

  for (const chunk of chunks) {
    try {
      await telegramApiRequest(botToken, 'sendMessage', { chat_id: chatId, text: chunk }, 10_000);
    } catch {
      // Non-blocking reply
    }
  }
}

async function sendTypingAction(botToken: string, chatId: string | number): Promise<void> {
  if (!botToken) return;
  try {
    await telegramApiRequest(botToken, 'sendChatAction', { chat_id: chatId, action: 'typing' }, 5_000);
  } catch {
    // Non-blocking
  }
}

async function registerTelegramBotCommands(botToken: string): Promise<void> {
  if (!botToken) return;
  try {
    await telegramApiRequest(botToken, 'setMyCommands', { commands: BOT_COMMANDS_MENU }, 8_000);
  } catch {
    // Non-blocking
  }
}

function getLocalDateStrServer(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDailyTitlePtBr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekday = dt.toLocaleDateString('pt-BR', { weekday: 'long' });
  const cap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${dateStr} — ${cap}`;
}

function buildHelpText(aiActive: boolean): string {
  return [
    '🤖 Comandos do Bot Zurea',
    '',
    '📥 CAPTURA RÁPIDA',
    '• Envie qualquer texto ou link → salva direto na Inbox',
    '• /diario <texto> → anexa na Nota de Hoje',
    '• /tarefa <texto> → adiciona tarefa [ ] na Nota de Hoje',
    '• /salvar <Espaço> | <texto> → salva em um espaço específico',
    '',
    '🔎 CONSULTA NO WORKSPACE',
    '• /buscar <termo> → busca nas suas notas',
    '• /espacos → lista seus espaços disponíveis',
    '',
    `✨ INTELIGÊNCIA ARTIFICIAL (${aiActive ? 'Ativa ✅' : 'Desativada — ative em Configurações → IA & Integrações'})`,
    '• /ia <pergunta> → responde usando suas próprias notas (RAG)',
    '• /nota <texto bagunçado> → IA organiza em nota estruturada e salva na Inbox',
    '• /resumir <título ou texto> → resume uma nota do Zurea ou texto enviado',
    '• /flashcards <tema ou texto> → gera flashcards SM-2 e salva no Zurea',
    '',
    '🔒 Privacidade: notas trancadas no Cofre nunca são lidas pela IA nem pelo bot.',
  ].join('\n');
}

interface WorkspaceStateBlob {
  spaces?: Array<WorkspaceSpaceLite & { color?: string; createdAt?: string }>;
  documents?: Array<WorkspaceDocLite & Record<string, unknown>>;
  [key: string]: unknown;
}

function loadUserWorkspace(userId: string): {
  state: WorkspaceStateBlob;
  wsRow: { state_json: string; version: number } | undefined;
} {
  const wsRow = db
    .prepare('SELECT state_json, version FROM workspaces WHERE user_id = ?')
    .get(userId) as { state_json: string; version: number } | undefined;

  const state: WorkspaceStateBlob = wsRow
    ? (JSON.parse(wsRow.state_json) as WorkspaceStateBlob)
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
  if (!Array.isArray(state.spaces)) state.spaces = [];
  if (!Array.isArray(state.documents)) state.documents = [];
  return { state, wsRow };
}

function saveUserWorkspace(
  userId: string,
  state: WorkspaceStateBlob,
  wsRow: { state_json: string; version: number } | undefined
): number {
  const now = new Date().toISOString();
  const nextVersion = (wsRow?.version ?? 0) + 1;
  const serialized = JSON.stringify(state);
  if (wsRow) {
    db.prepare(
      'UPDATE workspaces SET state_json = ?, version = ?, updated_at = ? WHERE user_id = ?'
    ).run(serialized, nextVersion, now, userId);
  } else {
    db.prepare(
      'INSERT INTO workspaces (user_id, state_json, version, updated_at) VALUES (?, ?, ?, ?)'
    ).run(userId, serialized, nextVersion, now);
  }
  return nextVersion;
}

function ensureSpaceByName(
  state: WorkspaceStateBlob,
  name: string,
  defaultIcon: string,
  defaultColor: string
): WorkspaceSpaceLite & { color?: string; createdAt?: string } {
  const spaces = state.spaces!;
  const targetNorm = name.trim().toLowerCase();
  let found = spaces.find(
    (s) => !s.deletedAt && (s.name || '').trim().toLowerCase() === targetNorm
  );
  if (!found) {
    found = {
      id: `space-tg-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      icon: defaultIcon,
      color: defaultColor,
      createdAt: new Date().toISOString(),
    };
    spaces.push(found);
  }
  return found;
}

function appendToTodayDailyNote(
  state: WorkspaceStateBlob,
  htmlFragment: string
): { docId: string; title: string } {
  const now = new Date().toISOString();
  const dateStr = getLocalDateStrServer();
  const documents = state.documents!;
  const existing = documents.find(
    (d) => !d.deletedAt && !d.isLocked && (d as { dailyDate?: string }).dailyDate === dateStr
  );
  if (existing) {
    existing.content = `${existing.content || ''}${htmlFragment}`;
    existing.updatedAt = now;
    return { docId: existing.id, title: existing.title || formatDailyTitlePtBr(dateStr) };
  }

  const diarySpace = ensureSpaceByName(state, 'Diário', '📅', '#6366F1');
  const title = formatDailyTitlePtBr(dateStr);
  const newDoc = {
    id: `doc-daily-${dateStr}-${crypto.randomUUID().slice(0, 6)}`,
    spaceId: diarySpace.id,
    title,
    icon: '📅',
    dailyDate: dateStr,
    isPrivate: false,
    content: `<h2>Registro do Dia</h2>${htmlFragment}`,
    createdAt: now,
    updatedAt: now,
  };
  documents.unshift(newDoc);
  return { docId: newDoc.id, title };
}

function parseSlashCommand(rawText: string): { cmd: string; arg: string } | null {
  const match = rawText.match(/^\/([a-zA-Z0-9_]+)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]*))?$/);
  if (!match) return null;
  return { cmd: match[1].toLowerCase(), arg: (match[2] || '').trim() };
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

  const parsedCmd = parseSlashCommand(rawText);

  if (parsedCmd?.cmd === 'start') {
    await replyTelegram(
      cfg.botToken,
      chatId,
      `✅ Bot Zurea conectado! Seu Chat ID é: ${chatId}\n\n${buildHelpText(cfg.ai.enabled)}`
    );
    return { status: 200, body: { ok: true } };
  }

  if (parsedCmd?.cmd === 'ajuda' || parsedCmd?.cmd === 'help') {
    await replyTelegram(cfg.botToken, chatId, buildHelpText(cfg.ai.enabled));
    return { status: 200, body: { ok: true } };
  }

  const targetUser = (cfg.targetUserEmail
    ? db
        .prepare("SELECT id, email FROM users WHERE lower(email) = ? AND status = 'active' LIMIT 1")
        .get(cfg.targetUserEmail)
    : db
        .prepare(
          "SELECT id, email FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at ASC LIMIT 1"
        )
        .get()) as { id: string; email: string } | undefined;

  if (!targetUser) {
    await replyTelegram(cfg.botToken, chatId, '❌ Nenhum usuário ativo encontrado no servidor Zurea.');
    return { status: 404, body: { error: 'Usuário destino não encontrado.' } };
  }

  const { state, wsRow } = loadUserWorkspace(targetUser.id);
  const now = new Date().toISOString();

  // ---- /espacos ----
  if (parsedCmd?.cmd === 'espacos') {
    const visibleSpaces = (state.spaces || []).filter((s) => !s.deletedAt && !s.isLocked);
    if (visibleSpaces.length === 0) {
      await replyTelegram(cfg.botToken, chatId, '📂 Nenhum espaço encontrado no seu workspace.');
    } else {
      const list = visibleSpaces
        .slice(0, 30)
        .map((s) => `• ${s.icon || '📁'} ${s.name || 'Sem nome'}`)
        .join('\n');
      await replyTelegram(
        cfg.botToken,
        chatId,
        `📂 Seus espaços (${visibleSpaces.length}):\n\n${list}\n\nDica: use /salvar Nome do Espaço | seu texto`
      );
    }
    return { status: 200, body: { ok: true } };
  }

  // ---- /buscar <termo> ----
  if (parsedCmd?.cmd === 'buscar') {
    if (!parsedCmd.arg) {
      await replyTelegram(cfg.botToken, chatId, '🔎 Use: /buscar termo que deseja encontrar');
      return { status: 200, body: { ok: true } };
    }
    const hits = searchRelevantDocs(parsedCmd.arg, state.documents || [], state.spaces || [], 5);
    if (hits.length === 0) {
      await replyTelegram(cfg.botToken, chatId, `🔎 Nenhuma nota encontrada para "${parsedCmd.arg}".`);
    } else {
      const lines = hits.map((h, i) => {
        const snippet = h.plain.slice(0, 140).replace(/\n+/g, ' ');
        return `${i + 1}. 📄 ${h.doc.title || 'Sem título'}\n   ${snippet}${h.plain.length > 140 ? '…' : ''}`;
      });
      await replyTelegram(
        cfg.botToken,
        chatId,
        `🔎 Resultados para "${parsedCmd.arg}":\n\n${lines.join('\n\n')}`
      );
    }
    return { status: 200, body: { ok: true } };
  }

  // ---- /diario <texto> ----
  if (parsedCmd?.cmd === 'diario') {
    if (!parsedCmd.arg) {
      await replyTelegram(cfg.botToken, chatId, '📅 Use: /diario anotação para adicionar na Nota de Hoje');
      return { status: 200, body: { ok: true } };
    }
    const timeStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const fragment = `<p><strong>[${timeStr} · Telegram]</strong></p>${textToHtml(parsedCmd.arg)}`;
    const { docId, title } = appendToTodayDailyNote(state, fragment);
    const version = saveUserWorkspace(targetUser.id, state, wsRow);
    await replyTelegram(cfg.botToken, chatId, `📅 Adicionado à Nota de Hoje (${title}).`);
    return { status: 200, body: { ok: true, documentId: docId, version } };
  }

  // ---- /tarefa <texto> ----
  if (parsedCmd?.cmd === 'tarefa') {
    if (!parsedCmd.arg) {
      await replyTelegram(cfg.botToken, chatId, '✅ Use: /tarefa descrição da tarefa (pode enviar várias linhas)');
      return { status: 200, body: { ok: true } };
    }
    const items = parsedCmd.arg
      .split('\n')
      .map((l) => l.replace(/^[-*•\[\]\s]+/, '').trim())
      .filter(Boolean);
    const listHtml = `<ul data-type="taskList">${items
      .map(
        (item) =>
          `<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>${escapeHtml(item)}</p></div></li>`
      )
      .join('')}</ul>`;
    const { docId, title } = appendToTodayDailyNote(state, listHtml);
    const version = saveUserWorkspace(targetUser.id, state, wsRow);
    await replyTelegram(
      cfg.botToken,
      chatId,
      `✅ ${items.length === 1 ? 'Tarefa adicionada' : `${items.length} tarefas adicionadas`} em "${title}".`
    );
    return { status: 200, body: { ok: true, documentId: docId, version } };
  }

  // ---- /salvar <Espaço> | <texto> ----
  if (parsedCmd?.cmd === 'salvar') {
    const sepIdx = parsedCmd.arg.indexOf('|');
    if (sepIdx < 1 || !parsedCmd.arg.slice(sepIdx + 1).trim()) {
      await replyTelegram(
        cfg.botToken,
        chatId,
        '📂 Formato: /salvar Nome do Espaço | texto da nota\nEx.: /salvar Estudos | Revisar art. 5º da CF'
      );
      return { status: 200, body: { ok: true } };
    }
    const spaceName = parsedCmd.arg.slice(0, sepIdx).trim();
    const noteBody = parsedCmd.arg.slice(sepIdx + 1).trim();
    const targetSpace = ensureSpaceByName(state, spaceName, '📁', '#6366F1');
    const title = (noteBody.split('\n')[0] || 'Nota via Telegram').slice(0, 72);
    const newDoc = {
      id: `doc-tg-${crypto.randomUUID().slice(0, 12)}`,
      spaceId: targetSpace.id,
      title,
      icon: '✈️',
      isPrivate: false,
      content: `<p><em>Capturado via Telegram em ${new Date().toLocaleString('pt-BR')}</em></p>${textToHtml(noteBody)}`,
      createdAt: now,
      updatedAt: now,
    };
    state.documents!.unshift(newDoc);
    const version = saveUserWorkspace(targetUser.id, state, wsRow);
    await replyTelegram(cfg.botToken, chatId, `✅ Salvo em "${targetSpace.name}": "${title}"`);
    return { status: 200, body: { ok: true, documentId: newDoc.id, version } };
  }

  // ---- AI COMMANDS (/ia, /p, /nota, /resumir, /flashcards) ----
  if (
    parsedCmd &&
    (parsedCmd.cmd === 'ia' ||
      parsedCmd.cmd === 'p' ||
      parsedCmd.cmd === 'nota' ||
      parsedCmd.cmd === 'resumir' ||
      parsedCmd.cmd === 'flashcards')
  ) {
    if (!cfg.ai.enabled) {
      await replyTelegram(
        cfg.botToken,
        chatId,
        '✨ A IA no Bot do Telegram ainda não está ativada.\nAbra o Zurea → Configurações → IA & Integrações → Bot do Telegram e ative "IA no Bot do Telegram".'
      );
      return { status: 200, body: { ok: true, aiDisabled: true } };
    }

    if (!parsedCmd.arg) {
      const usageMap: Record<string, string> = {
        ia: '✨ Use: /ia sua pergunta sobre suas notas do Zurea',
        p: '✨ Use: /p sua pergunta sobre suas notas do Zurea',
        nota: '✨ Use: /nota cole ou escreva um texto bagunçado para a IA organizar e salvar na Inbox',
        resumir: '✨ Use: /resumir título da nota no Zurea OU cole um texto longo para resumir',
        flashcards: '✨ Use: /flashcards tema ou texto (ex.: /flashcards Direito Constitucional)',
      };
      await replyTelegram(cfg.botToken, chatId, usageMap[parsedCmd.cmd] || buildHelpText(true));
      return { status: 200, body: { ok: true } };
    }

    await sendTypingAction(cfg.botToken, chatId);

    try {
      // 1) /ia ou /p — Pergunta com contexto RAG das notas do usuário
      if (parsedCmd.cmd === 'ia' || parsedCmd.cmd === 'p') {
        const relevant = searchRelevantDocs(
          parsedCmd.arg,
          state.documents || [],
          state.spaces || [],
          4
        );
        const contextBlock =
          relevant.length > 0
            ? relevant
                .map(
                  (r, i) =>
                    `[Nota ${i + 1}: ${r.doc.title || 'Sem título'}]\n${r.plain.slice(0, 1400)}`
                )
                .join('\n\n---\n\n')
            : 'Nenhuma nota específica encontrada no workspace para este tema.';

        const answer = await runServerAiChat(
          cfg.ai,
          'Você é o assistente de IA pessoal do Zurea respondendo pelo Telegram em português do Brasil. Seja claro, objetivo e bem estruturado. Quando usar informações das notas fornecidas, cite o título da nota.',
          `Contexto das notas do usuário:\n${contextBlock}\n\nPergunta do usuário:\n${parsedCmd.arg}`
        );

        const sourcesFooter =
          relevant.length > 0
            ? `\n\n📚 Notas consultadas: ${relevant.map((r) => r.doc.title || 'Sem título').join(' · ')}`
            : '';
        await replyTelegram(cfg.botToken, chatId, `${answer}${sourcesFooter}`);
        return { status: 200, body: { ok: true, command: 'ia' } };
      }

      // 2) /nota — IA estrutura texto bagunçado e salva direto na Inbox
      if (parsedCmd.cmd === 'nota') {
        const structured = await runServerAiChat(
          cfg.ai,
          'Você é um editor sênior do Zurea. Transforme o texto recebido em uma nota limpa em Markdown em português do Brasil: comece com "# Título curto", depois "## Resumo", "## Pontos principais" (bullets) e "## Próximas ações" (se houver). Seja fiel ao conteúdo original.',
          parsedCmd.arg
        );

        const firstHeading = structured.match(/^#\s+(.+)$/m)?.[1]?.trim();
        const title = (firstHeading || parsedCmd.arg.split('\n')[0] || 'Nota estruturada pela IA').slice(0, 72);
        const inboxSpace = ensureSpaceByName(state, 'Inbox', '📥', '#6366F1');
        const newDoc = {
          id: `doc-tg-ai-${crypto.randomUUID().slice(0, 10)}`,
          spaceId: inboxSpace.id,
          title,
          icon: '✨',
          isPrivate: false,
          content: `<p><em>Estruturado pela IA via Telegram em ${new Date().toLocaleString('pt-BR')}</em></p>${simpleMarkdownToHtml(structured)}`,
          createdAt: now,
          updatedAt: now,
        };
        state.documents!.unshift(newDoc);
        const version = saveUserWorkspace(targetUser.id, state, wsRow);

        await replyTelegram(
          cfg.botToken,
          chatId,
          `✨ Nota estruturada e salva na Inbox: "${title}"\n\n${structured.slice(0, 1200)}`
        );
        return { status: 200, body: { ok: true, command: 'nota', documentId: newDoc.id, version } };
      }

      // 3) /resumir — Resume uma nota do Zurea (se texto curto) ou o próprio texto enviado
      if (parsedCmd.cmd === 'resumir') {
        let sourceTitle = 'Texto enviado';
        let sourceText = parsedCmd.arg;

        if (parsedCmd.arg.length < 100) {
          const hits = searchRelevantDocs(
            parsedCmd.arg,
            state.documents || [],
            state.spaces || [],
            1
          );
          if (hits.length > 0 && hits[0].plain.length > 40) {
            sourceTitle = hits[0].doc.title || 'Sem título';
            sourceText = hits[0].plain.slice(0, 4500);
          }
        }

        const summary = await runServerAiChat(
          cfg.ai,
          'Resuma o conteúdo abaixo em português do Brasil de forma concisa para leitura rápida no Telegram: 1 frase de visão geral + 3 a 6 tópicos essenciais.',
          `Título: ${sourceTitle}\n\nConteúdo:\n${sourceText}`
        );

        await replyTelegram(cfg.botToken, chatId, `📝 Resumo — ${sourceTitle}\n\n${summary}`);
        return { status: 200, body: { ok: true, command: 'resumir' } };
      }

      // 4) /flashcards — Gera flashcards SM-2 (Pergunta :: Resposta) e salva no Zurea
      if (parsedCmd.cmd === 'flashcards') {
        const hits = searchRelevantDocs(
          parsedCmd.arg,
          state.documents || [],
          state.spaces || [],
          3
        );
        const contextText =
          hits.length > 0
            ? hits.map((h) => `[${h.doc.title}]\n${h.plain.slice(0, 1200)}`).join('\n\n')
            : parsedCmd.arg;

        const cardsRaw = await runServerAiChat(
          cfg.ai,
          'Crie exatamente 4 flashcards de estudo em português do Brasil no formato rigoroso de uma linha por cartão:\nPergunta :: Resposta objetiva\n\nNão adicione numeração, nem markdown extra, nem texto antes ou depois. Apenas as linhas "Pergunta :: Resposta".',
          `Tema/Conteúdo:\n${parsedCmd.arg}\n\nNotas relacionadas:\n${contextText}`
        );

        const cardLines = cardsRaw
          .split('\n')
          .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
          .filter((l) => l.includes('::'));

        if (cardLines.length === 0) {
          await replyTelegram(
            cfg.botToken,
            chatId,
            `🃏 Flashcards sugeridos:\n\n${cardsRaw}`
          );
          return { status: 200, body: { ok: true, command: 'flashcards' } };
        }

        const inboxSpace = ensureSpaceByName(state, 'Inbox', '📥', '#6366F1');
        const title = `Flashcards: ${parsedCmd.arg.slice(0, 52)}`;
        const cardsHtml = cardLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
        const newDoc = {
          id: `doc-tg-fc-${crypto.randomUUID().slice(0, 10)}`,
          spaceId: inboxSpace.id,
          title,
          icon: '🃏',
          isPrivate: false,
          content: `<p><em>Flashcards gerados pela IA via Telegram (${new Date().toLocaleString('pt-BR')}) — prontos na aba Flashcards SM-2</em></p>${cardsHtml}`,
          createdAt: now,
          updatedAt: now,
        };
        state.documents!.unshift(newDoc);
        const version = saveUserWorkspace(targetUser.id, state, wsRow);

        await replyTelegram(
          cfg.botToken,
          chatId,
          `🃏 ${cardLines.length} flashcards criados e adicionados ao Zurea ("${title}"):\n\n${cardLines
            .map((c, i) => `${i + 1}. ${c}`)
            .join('\n\n')}`
        );
        return { status: 200, body: { ok: true, command: 'flashcards', documentId: newDoc.id, version } };
      }
    } catch (err) {
      await replyTelegram(
        cfg.botToken,
        chatId,
        `❌ Erro ao executar comando de IA: ${err instanceof Error ? err.message : String(err)}`
      );
      return { status: 200, body: { ok: false, error: err instanceof Error ? err.message : String(err) } };
    }
  }

  // ---- DEFAULT: Plain text / link → save directly to Inbox ----
  const inboxSpace = ensureSpaceByName(state, 'Inbox', '📥', '#6366F1');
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

  state.documents!.unshift(newDoc);
  const nextVersion = saveUserWorkspace(targetUser.id, state, wsRow);

  await replyTelegram(cfg.botToken, chatId, `✅ Salvo na Inbox do Zurea: "${title}"`);
  return { status: 200, body: { ok: true, documentId: newDoc.id, version: nextVersion } };
}

// ==================== BACKGROUND LONG POLLING WORKER ====================
// Allows Telegram Bot to work on private Tailscale / LAN / Docker servers with ZERO public URL!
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
    // Transient network error — retry quietly after backoff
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
    aiEnabled: cfg.ai.enabled,
    aiProvider: cfg.ai.provider,
    aiModel: cfg.ai.model,
    aiBaseUrl: cfg.ai.baseUrl,
    hasAiApiKey: Boolean(cfg.ai.apiKey),
    aiApiKeyMasked: maskToken(cfg.ai.apiKey),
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
    aiEnabled?: boolean;
    aiProvider?: ServerAiProvider;
    aiApiKey?: string;
    aiModel?: string;
    aiBaseUrl?: string;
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

  const nextAiProvider =
    typeof body.aiProvider === 'string'
      ? normalizeProvider(body.aiProvider)
      : current.ai.provider;
  const nextAiApiKey =
    typeof body.aiApiKey === 'string' && body.aiApiKey.trim().length > 0
      ? body.aiApiKey.trim()
      : current.ai.apiKey;
  const nextAiModel =
    typeof body.aiModel === 'string' && body.aiModel.trim().length > 0
      ? body.aiModel.trim()
      : current.ai.model || getDefaultModelForProvider(nextAiProvider);
  const nextAiBaseUrl =
    typeof body.aiBaseUrl === 'string' && body.aiBaseUrl.trim().length > 0
      ? body.aiBaseUrl.trim()
      : current.ai.baseUrl || getDefaultBaseUrlForProvider(nextAiProvider);
  const nextAiEnabled =
    typeof body.aiEnabled === 'boolean' ? body.aiEnabled : current.ai.enabled;

  writeSetting(SETTING_KEYS.enabled, nextEnabled ? 'true' : 'false');
  writeSetting(SETTING_KEYS.mode, nextMode);
  writeSetting(SETTING_KEYS.webhookSecret, nextSecret);
  if (typeof body.botToken === 'string' && body.botToken.trim().length > 0) {
    writeSetting(SETTING_KEYS.botToken, body.botToken.trim());
  }
  writeSetting(SETTING_KEYS.allowedChatIds, nextChatIds);
  writeSetting(SETTING_KEYS.targetUserEmail, nextEmail);

  writeSetting(SETTING_KEYS.aiEnabled, nextAiEnabled ? 'true' : 'false');
  writeSetting(SETTING_KEYS.aiProvider, nextAiProvider);
  if (typeof body.aiApiKey === 'string' && body.aiApiKey.trim().length > 0) {
    writeSetting(SETTING_KEYS.aiApiKey, body.aiApiKey.trim());
  }
  writeSetting(SETTING_KEYS.aiModel, nextAiModel);
  writeSetting(SETTING_KEYS.aiBaseUrl, nextAiBaseUrl);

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
      JSON.stringify({
        enabled: nextEnabled,
        mode: nextMode,
        hasToken: Boolean(nextToken),
        aiEnabled: nextAiEnabled,
        aiProvider: nextAiProvider,
      })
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
    aiEnabled: nextAiEnabled && (nextAiProvider === 'ollama' || Boolean(nextAiApiKey)),
    aiProvider: nextAiProvider,
    aiModel: nextAiModel,
    aiBaseUrl: nextAiBaseUrl,
    hasAiApiKey: Boolean(nextAiApiKey),
    aiApiKeyMasked: maskToken(nextAiApiKey),
  });
});

/**
 * Admin: activate Telegram Bot in Long Polling mode (works behind NAT, LAN, private Tailscale & Docker
 * with ZERO public domain or port forwarding required!).
 */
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

      // Clear any previous webhook so getUpdates polling receives all messages
      await telegramApiRequest(cfg.botToken, 'deleteWebhook', { drop_pending_updates: false });
      await registerTelegramBotCommands(cfg.botToken);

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

/**
 * Admin: validate bot token via Telegram getMe and register public HTTPS webhook URL.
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

      const hookData = await telegramApiRequest(cfg.botToken, 'setWebhook', { url: webhookUrl });
      if (!hookData.ok) {
        res.status(400).json({
          error: `Falha ao registrar webhook no Telegram: ${hookData.description || 'verifique se a URL é acessível publicamente na internet'}`,
        });
        return;
      }
      await registerTelegramBotCommands(cfg.botToken);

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

  const result = await processIncomingTelegramMessage(chatId, rawText, cfg);
  res.status(result.status).json(result.body);
});
