import express, { Express, Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db, recordSecurityEvent } from '../db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import {
  buildGeminiChatDocumentHtml,
  escapeHtml,
  GeminiChatMessage,
  isDocumentRestrictedForAi,
  isSpaceRestrictedForAi,
  stripHtmlToPlainText,
  WorkspaceDocLike,
  WorkspaceSpaceLike,
} from '../utils/chatToZureaHtml.js';
import {
  appendToAllowedNote,
  appendToDailyNote,
  createAllowedEntity,
  listAllowedDatabases,
  queryAllowedEntities,
  updateAllowedEntity,
  updateAllowedNote,
} from '../utils/geminiWorkspaceOps.js';

export const geminiConnectorRouter = Router();

const connectorLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Limite de requisições do conector Gemini atingido. Tente novamente em 1 minuto.' },
});

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sha256Base64Url(value: string): string {
  return crypto.createHash('sha256').update(value).digest('base64url');
}

function getPublicOrigin(req: Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3001')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function isAllowedOAuthRedirectUri(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Mounts RFC 9728 (Protected Resource Metadata) and RFC 8414 (Authorization Server Metadata)
 * at the server root so Gemini Web (gemini.google.com) can discover OAuth 2.1 + PKCE automatically.
 */
export function mountGeminiOAuthDiscovery(app: Express): void {
  const protectedResourceHandler = (req: Request, res: Response) => {
    const origin = getPublicOrigin(req);
    res.json({
      resource: `${origin}/api/connectors/gemini/mcp`,
      authorization_servers: [origin],
      bearer_methods_supported: ['header'],
      scopes_supported: ['notes:read', 'notes:write'],
      resource_name: 'Zurea MCP Server',
    });
  };

  app.get('/.well-known/oauth-protected-resource', protectedResourceHandler);
  app.get('/.well-known/oauth-protected-resource/api/connectors/gemini/mcp', protectedResourceHandler);

  app.get('/.well-known/oauth-authorization-server', (req: Request, res: Response) => {
    const origin = getPublicOrigin(req);
    res.json({
      issuer: origin,
      authorization_endpoint: `${origin}/api/connectors/gemini/oauth/authorize`,
      token_endpoint: `${origin}/api/connectors/gemini/oauth/token`,
      registration_endpoint: `${origin}/api/connectors/gemini/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
      scopes_supported: ['notes:read', 'notes:write'],
    });
  });
}

interface ConnectorAuthRequest extends Request {
  connectorAuth?: {
    tokenId: string;
    userId: string;
    userEmail: string;
    scopes: Set<string>;
  };
}

function extractConnectorToken(req: Request): string | null {
  const auth = String(req.headers.authorization || '').trim();
  if (auth.toLowerCase().startsWith('bearer ')) {
    const raw = auth.slice(7).trim();
    if (raw.startsWith('zrc_')) return raw;
  }
  const headerToken = String(req.headers['x-zurea-connector-token'] || '').trim();
  if (headerToken.startsWith('zrc_')) return headerToken;
  const apiKeyHeader = String(req.headers['x-api-key'] || '').trim();
  if (apiKeyHeader.startsWith('zrc_')) return apiKeyHeader;
  return null;
}

function requireConnectorToken(requiredScope?: 'notes:read' | 'notes:write') {
  return (req: ConnectorAuthRequest, res: Response, next: NextFunction) => {
    const origin = getPublicOrigin(req);
    const setWwwAuth = () => {
      res.setHeader(
        'WWW-Authenticate',
        `Bearer realm="zurea", resource_metadata="${origin}/.well-known/oauth-protected-resource"`
      );
    };

    const rawToken = extractConnectorToken(req);
    if (!rawToken) {
      setWwwAuth();
      res.status(401).json({
        error: 'Token de conector ausente. Autentique via OAuth 2.1 ou envie Authorization: Bearer zrc_...',
      });
      return;
    }

    const tokenHash = sha256(rawToken);
    const row = db
      .prepare(
        `SELECT ct.id, ct.user_id, ct.scopes, ct.revoked_at, u.email, u.status
         FROM connector_tokens ct
         JOIN users u ON u.id = ct.user_id
         WHERE ct.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          id: string;
          user_id: string;
          scopes: string;
          revoked_at: number | null;
          email: string;
          status: string;
        }
      | undefined;

    if (!row || row.revoked_at !== null || row.status !== 'active') {
      setWwwAuth();
      res.status(401).json({ error: 'Token de conector inválido ou revogado.' });
      return;
    }

    const scopes = new Set(
      row.scopes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );

    if (requiredScope && !scopes.has(requiredScope)) {
      res.status(403).json({ error: `Este token não possui permissão '${requiredScope}'.` });
      return;
    }

    db.prepare('UPDATE connector_tokens SET last_used_at = ? WHERE id = ?').run(Date.now(), row.id);

    req.connectorAuth = {
      tokenId: row.id,
      userId: row.user_id,
      userEmail: row.email,
      scopes,
    };
    next();
  };
}

interface ParsedWorkspaceRow {
  version: number;
  data: Record<string, unknown>;
  spaces: WorkspaceSpaceLike[];
  documents: WorkspaceDocLike[];
  spaceMap: Map<string, WorkspaceSpaceLike>;
}

function loadUserWorkspace(userId: string): ParsedWorkspaceRow {
  const row = db
    .prepare('SELECT data_json, version FROM workspaces WHERE user_id = ?')
    .get(userId) as { data_json: string; version: number } | undefined;

  let data: Record<string, unknown> = {};
  if (row?.data_json) {
    try {
      const parsed = JSON.parse(row.data_json);
      if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  const spaces = Array.isArray(data.spaces) ? (data.spaces as WorkspaceSpaceLike[]) : [];
  const documents = Array.isArray(data.documents) ? (data.documents as WorkspaceDocLike[]) : [];
  const spaceMap = new Map<string, WorkspaceSpaceLike>();
  for (const sp of spaces) {
    if (sp && typeof sp.id === 'string') spaceMap.set(sp.id, sp);
  }

  return {
    version: row ? Number(row.version ?? 0) : 0,
    data,
    spaces,
    documents,
    spaceMap,
  };
}

function listAllowedSpaces(ws: ParsedWorkspaceRow) {
  return ws.spaces
    .filter((sp) => sp && typeof sp.id === 'string' && !isSpaceRestrictedForAi(sp))
    .map((sp) => ({
      id: sp.id,
      name: sp.name || 'Sem nome',
      icon: sp.icon || '📁',
    }));
}

function searchAllowedNotes(
  ws: ParsedWorkspaceRow,
  opts: { query?: string; spaceId?: string; limit?: number }
) {
  const q = (opts.query || '').trim().toLowerCase();
  const spaceId = (opts.spaceId || '').trim();
  const limit = Math.max(1, Math.min(50, Number(opts.limit || 20) || 20));

  const results: Array<{
    id: string;
    title: string;
    icon: string;
    spaceId: string | null;
    spaceName: string;
    tags: string[];
    updatedAt: string;
    excerpt: string;
    score: number;
  }> = [];

  for (const doc of ws.documents) {
    if (isDocumentRestrictedForAi(doc, ws.spaceMap)) continue;
    if (spaceId && doc.spaceId !== spaceId) continue;

    const title = String(doc.title || 'Sem título');
    const plain = stripHtmlToPlainText(String(doc.content || ''));
    const tags = Array.isArray(doc.tags) ? doc.tags.map(String) : [];

    let score = 1;
    if (q) {
      const titleLower = title.toLowerCase();
      const plainLower = plain.toLowerCase();
      const tagsLower = tags.join(' ').toLowerCase();
      const terms = q.split(/\s+/).filter(Boolean);
      let matched = false;
      score = 0;
      for (const t of terms) {
        if (titleLower.includes(t)) {
          score += 5;
          matched = true;
        }
        if (tagsLower.includes(t)) {
          score += 3;
          matched = true;
        }
        if (plainLower.includes(t)) {
          score += 1;
          matched = true;
        }
      }
      if (!matched) continue;
    }

    const sp = doc.spaceId ? ws.spaceMap.get(doc.spaceId) : undefined;
    results.push({
      id: doc.id,
      title,
      icon: doc.icon || '📄',
      spaceId: doc.spaceId ?? null,
      spaceName: sp?.name || 'Privado (Sem espaço)',
      tags,
      updatedAt: String(doc.updatedAt || doc.createdAt || ''),
      excerpt: plain.slice(0, 400),
      score,
    });
  }

  results.sort((a, b) => {
    if (q && b.score !== a.score) return b.score - a.score;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return results.slice(0, limit).map(({ score: _s, ...item }) => item);
}

function readAllowedNote(ws: ParsedWorkspaceRow, noteId: string) {
  const doc = ws.documents.find((d) => d && d.id === noteId);
  if (!doc || doc.deletedAt) {
    return { status: 404 as const, error: 'Nota não encontrada.' };
  }
  if (isDocumentRestrictedForAi(doc, ws.spaceMap)) {
    return {
      status: 403 as const,
      error: 'Esta nota é restrita (Cofre Privado ou bloqueada para IA) e não pode ser lida pelo conector.',
    };
  }
  const sp = doc.spaceId ? ws.spaceMap.get(doc.spaceId) : undefined;
  return {
    status: 200 as const,
    note: {
      id: doc.id,
      title: String(doc.title || 'Sem título'),
      icon: doc.icon || '📄',
      spaceId: doc.spaceId ?? null,
      spaceName: sp?.name || 'Privado (Sem espaço)',
      tags: Array.isArray(doc.tags) ? doc.tags.map(String) : [],
      createdAt: String(doc.createdAt || ''),
      updatedAt: String(doc.updatedAt || ''),
      contentText: stripHtmlToPlainText(String(doc.content || '')),
    },
  };
}

const saveChatSchema = z
  .object({
    title: z.string().trim().max(180).optional(),
    spaceId: z.string().trim().max(120).nullable().optional(),
    icon: z.string().trim().max(12).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    sourceLabel: z.string().trim().max(60).optional(),
    markdown: z.string().max(400_000).optional(),
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant', 'model']),
          content: z.string().max(150_000),
        })
      )
      .max(200)
      .optional(),
  })
  .refine(
    (d) =>
      (typeof d.markdown === 'string' && d.markdown.trim().length > 0) ||
      (Array.isArray(d.messages) && d.messages.length > 0),
    { message: 'Envie "messages" ou "markdown" para salvar no Zurea.' }
  );

function findInboxSpace(ws: ParsedWorkspaceRow): WorkspaceSpaceLike | undefined {
  return ws.spaces.find((sp) => {
    if (!sp || isSpaceRestrictedForAi(sp)) return false;
    const idLower = String(sp.id || '').toLowerCase();
    const nameLower = String(sp.name || '').trim().toLowerCase();
    return (
      idLower.includes('inbox') ||
      nameLower === 'inbox' ||
      nameLower === 'caixa de entrada' ||
      nameLower.includes('inbox')
    );
  });
}

function deriveChatTitle(payload: z.infer<typeof saveChatSchema>): string {
  const explicit = (payload.title || '').trim();
  if (explicit) return explicit.slice(0, 180);

  if (payload.markdown) {
    const heading = payload.markdown.match(/^\s*#{1,3}\s+(.+)$/m);
    if (heading?.[1]?.trim()) {
      return heading[1].replace(/[*_`~]/g, '').trim().slice(0, 120);
    }
    const firstLine = payload.markdown
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*+>\s#`]+/, '').trim())
      .find((l) => l.length >= 4);
    if (firstLine) return firstLine.slice(0, 90);
  }

  if (Array.isArray(payload.messages) && payload.messages.length > 0) {
    const firstUser = payload.messages.find((m) => m.role === 'user' && m.content.trim());
    const sample = (firstUser?.content || payload.messages[0]?.content || '').trim();
    if (sample) return sample.replace(/\s+/g, ' ').slice(0, 90);
  }

  const today = new Date().toLocaleDateString('pt-BR');
  return `Resumo Gemini — ${today}`;
}

function saveGeminiChatToWorkspace(
  userId: string,
  payload: z.infer<typeof saveChatSchema>
): {
  documentId: string;
  title: string;
  spaceId: string | null;
  spaceName: string;
  tags: string[];
  version: number;
} {
  const ws = loadUserWorkspace(userId);
  const nowIso = new Date().toISOString();

  // Default to Inbox space unless the user explicitly requested another valid non-restricted space
  const inboxSpace = findInboxSpace(ws);
  let targetSpace: WorkspaceSpaceLike | undefined;
  if (payload.spaceId) {
    const sp = ws.spaceMap.get(payload.spaceId);
    if (sp && !isSpaceRestrictedForAi(sp)) {
      targetSpace = sp;
    }
  }
  if (!targetSpace && inboxSpace) {
    targetSpace = inboxSpace;
  }
  const targetSpaceId = targetSpace?.id ?? null;
  const targetSpaceName = targetSpace?.name || 'Privado (Sem espaço)';
  const finalTitle = deriveChatTitle(payload);

  const htmlContent = buildGeminiChatDocumentHtml({
    messages: payload.messages as GeminiChatMessage[] | undefined,
    markdown: payload.markdown,
    sourceLabel: payload.sourceLabel || 'Gemini',
  });

  const tags = Array.from(
    new Set(['gemini', ...(payload.tags || []).map((t) => t.trim()).filter(Boolean)])
  ).slice(0, 12);

  const newDocId = `doc-gemini-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const newDoc = {
    id: newDocId,
    spaceId: targetSpaceId,
    parentId: null,
    title: finalTitle,
    icon: payload.icon || '✨',
    content: htmlContent,
    tags,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextDocs = [newDoc, ...ws.documents];
  const nextData = {
    ...ws.data,
    documents: nextDocs,
  };
  const nextVersion = ws.version + 1;
  const serialized = JSON.stringify(nextData);

  const exists = db.prepare('SELECT 1 FROM workspaces WHERE user_id = ?').get(userId);
  if (exists) {
    db.prepare(
      'UPDATE workspaces SET data_json = ?, version = ?, updated_at = ? WHERE user_id = ?'
    ).run(serialized, nextVersion, nowIso, userId);
  } else {
    db.prepare(
      'INSERT INTO workspaces (user_id, data_json, version, updated_at) VALUES (?, ?, ?, ?)'
    ).run(userId, serialized, nextVersion, nowIso);
  }

  return {
    documentId: newDocId,
    title: finalTitle,
    spaceId: targetSpaceId,
    spaceName: targetSpaceName,
    tags,
    version: nextVersion,
  };
}

// ============================================================================
// 1. TOKEN MANAGEMENT ENDPOINTS (Authenticated Zurea User via JWT)
// ============================================================================

const createTokenSchema = z.object({
  name: z.string().trim().min(2, 'Informe um nome (mín. 2 caracteres).').max(80),
  scopes: z
    .array(z.enum(['notes:read', 'notes:write']))
    .min(1)
    .optional(),
});

geminiConnectorRouter.get('/tokens', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, name, token_prefix, scopes, last_used_at, created_at
       FROM connector_tokens
       WHERE user_id = ? AND revoked_at IS NULL
       ORDER BY created_at DESC`
    )
    .all(req.auth!.userId) as Array<{
    id: string;
    name: string;
    token_prefix: string;
    scopes: string;
    last_used_at: number | null;
    created_at: number;
  }>;

  res.json({
    tokens: rows.map((r) => ({
      id: r.id,
      name: r.name,
      tokenPrefix: r.token_prefix,
      scopes: r.scopes.split(',').filter(Boolean),
      lastUsedAt: r.last_used_at,
      createdAt: r.created_at,
    })),
  });
});

geminiConnectorRouter.post('/tokens', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = createTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dados inválidos.' });
    return;
  }

  const userId = req.auth!.userId;
  const activeCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM connector_tokens WHERE user_id = ? AND revoked_at IS NULL')
    .get(userId) as { cnt: number } | undefined;
  if (Number(activeCountRow?.cnt ?? 0) >= 10) {
    res.status(400).json({ error: 'Limite de 10 tokens ativos atingido. Revogue um token antigo.' });
    return;
  }

  const rawToken = `zrc_${crypto.randomBytes(32).toString('base64url')}`;
  const tokenHash = sha256(rawToken);
  const tokenPrefix = rawToken.slice(0, 12);
  const scopes = (parsed.data.scopes ?? ['notes:read', 'notes:write']).join(',');
  const id = crypto.randomUUID();
  const now = Date.now();

  db.prepare(
    `INSERT INTO connector_tokens (id, user_id, name, token_hash, token_prefix, scopes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, parsed.data.name, tokenHash, tokenPrefix, scopes, now);

  recordSecurityEvent({
    userId,
    eventType: 'connector.token_created',
    ipAddress: req.ip,
    userAgent: String(req.headers['user-agent'] || ''),
    details: `name=${parsed.data.name};scopes=${scopes}`,
  });

  res.status(201).json({
    id,
    name: parsed.data.name,
    token: rawToken,
    tokenPrefix,
    scopes: scopes.split(','),
    createdAt: now,
  });
});

geminiConnectorRouter.delete(
  '/tokens/:id',
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const info = db
      .prepare(
        'UPDATE connector_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL'
      )
      .run(Date.now(), id, req.auth!.userId);

    if (Number(info.changes ?? 0) === 0) {
      res.status(404).json({ error: 'Token não encontrado.' });
      return;
    }

    recordSecurityEvent({
      userId: req.auth!.userId,
      eventType: 'connector.token_revoked',
      ipAddress: req.ip,
      userAgent: String(req.headers['user-agent'] || ''),
      details: `tokenId=${id}`,
    });

    res.json({ ok: true });
  }
);

// ============================================================================
// 2. CONNECTOR REST API (Authenticated via Bearer zrc_... token)
// ============================================================================

geminiConnectorRouter.get('/openapi.json', (req: Request, res: Response) => {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https');
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3001');
  const baseUrl = `${proto}://${host}/api/connectors/gemini`;

  res.json({
    openapi: '3.1.0',
    info: {
      title: 'Zurea Gemini Connector API',
      version: '1.0.0',
      description:
        'Lê notas não restritas do Zurea (excluindo Cofre Privado e notas bloqueadas para IA) e salva conversas do Gemini diretamente no formato nativo do app.',
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'zrc_token' },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/spaces': {
        get: {
          operationId: 'listZureaSpaces',
          summary: 'Lista espaços não restritos disponíveis no Zurea',
          responses: { '200': { description: 'Lista de espaços' } },
        },
      },
      '/notes': {
        get: {
          operationId: 'searchZureaNotes',
          summary: 'Busca ou lista notas não restritas no Zurea',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Termo de busca' },
            { name: 'spaceId', in: 'query', schema: { type: 'string' }, description: 'Filtrar por espaço' },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 50 } },
          ],
          responses: { '200': { description: 'Lista de notas não restritas' } },
        },
      },
      '/notes/{id}': {
        get: {
          operationId: 'readZureaNote',
          summary: 'Lê o conteúdo completo de uma nota não restrita',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Conteúdo da nota' },
            '403': { description: 'Nota restrita (Cofre ou bloqueada para IA)' },
            '404': { description: 'Nota não encontrada' },
          },
        },
      },
      '/save-chat': {
        post: {
          operationId: 'saveGeminiChatToZurea',
          summary: 'Salva uma conversa ou resposta do Gemini como nota no formato nativo do Zurea',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['title'],
                  properties: {
                    title: { type: 'string' },
                    spaceId: { type: 'string', nullable: true },
                    icon: { type: 'string' },
                    tags: { type: 'array', items: { type: 'string' } },
                    markdown: { type: 'string' },
                    messages: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['role', 'content'],
                        properties: {
                          role: { type: 'string', enum: ['user', 'assistant', 'model'] },
                          content: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Nota salva com sucesso' } },
        },
      },
    },
  });
});

geminiConnectorRouter.get(
  '/spaces',
  connectorLimiter,
  requireConnectorToken('notes:read'),
  (req: ConnectorAuthRequest, res: Response) => {
    const ws = loadUserWorkspace(req.connectorAuth!.userId);
    res.json({ spaces: listAllowedSpaces(ws) });
  }
);

geminiConnectorRouter.get(
  '/notes',
  connectorLimiter,
  requireConnectorToken('notes:read'),
  (req: ConnectorAuthRequest, res: Response) => {
    const ws = loadUserWorkspace(req.connectorAuth!.userId);
    const notes = searchAllowedNotes(ws, {
      query: typeof req.query.q === 'string' ? req.query.q : undefined,
      spaceId: typeof req.query.spaceId === 'string' ? req.query.spaceId : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    res.json({ notes, totalReturned: notes.length });
  }
);

geminiConnectorRouter.get(
  '/notes/:id',
  connectorLimiter,
  requireConnectorToken('notes:read'),
  (req: ConnectorAuthRequest, res: Response) => {
    const ws = loadUserWorkspace(req.connectorAuth!.userId);
    const result = readAllowedNote(ws, String(req.params.id || ''));
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ note: result.note });
  }
);

geminiConnectorRouter.post(
  '/save-chat',
  connectorLimiter,
  requireConnectorToken('notes:write'),
  (req: ConnectorAuthRequest, res: Response) => {
    const parsed = saveChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload inválido.' });
      return;
    }

    const saved = saveGeminiChatToWorkspace(req.connectorAuth!.userId, parsed.data);
    recordSecurityEvent({
      userId: req.connectorAuth!.userId,
      eventType: 'connector.chat_saved',
      ipAddress: req.ip,
      userAgent: String(req.headers['user-agent'] || ''),
      details: `docId=${saved.documentId}`,
    });

    res.status(201).json({
      ok: true,
      ...saved,
      message: `Conversa salva no Zurea como "${saved.title}".`,
    });
  }
);

// Additional REST endpoints for notes (append/update/daily) & databases/Kanban
const appendNoteSchema = z.object({
  markdown: z.string().trim().min(1, 'Informe o conteúdo em Markdown.').max(200_000),
  sectionTitle: z.string().trim().max(140).optional(),
});

const updateNoteSchema = z
  .object({
    title: z.string().trim().min(1).max(180).optional(),
    markdown: z.string().max(400_000).optional(),
  })
  .refine((d) => Boolean(d.title || typeof d.markdown === 'string'), {
    message: 'Informe "title" ou "markdown" para atualizar.',
  });

const dailyNoteAppendSchema = z.object({
  markdown: z.string().trim().min(1, 'Informe o conteúdo em Markdown.').max(200_000),
  heading: z.string().trim().max(140).optional(),
  dateIso: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const createEntitySchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do item/tarefa.').max(180),
  icon: z.string().trim().max(12).optional(),
  values: z.record(z.string(), z.unknown()).optional(),
  markdown: z.string().max(200_000).optional(),
});

const updateEntitySchema = z.object({
  name: z.string().trim().min(1).max(180).optional(),
  values: z.record(z.string(), z.unknown()).optional(),
  markdown: z.string().max(200_000).optional(),
  appendMarkdown: z.string().max(200_000).optional(),
});

geminiConnectorRouter.post(
  '/notes/:id/append',
  connectorLimiter,
  requireConnectorToken('notes:write'),
  (req: ConnectorAuthRequest, res: Response) => {
    const parsed = appendNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload inválido.' });
      return;
    }
    const out = appendToAllowedNote(
      req.connectorAuth!.userId,
      String(req.params.id || ''),
      parsed.data.markdown,
      parsed.data.sectionTitle
    );
    if (out.status !== 200) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json({ ok: true, ...out });
  }
);

geminiConnectorRouter.patch(
  '/notes/:id',
  connectorLimiter,
  requireConnectorToken('notes:write'),
  (req: ConnectorAuthRequest, res: Response) => {
    const parsed = updateNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload inválido.' });
      return;
    }
    const out = updateAllowedNote(
      req.connectorAuth!.userId,
      String(req.params.id || ''),
      parsed.data
    );
    if (out.status !== 200) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json({ ok: true, ...out });
  }
);

geminiConnectorRouter.post(
  '/daily-note/append',
  connectorLimiter,
  requireConnectorToken('notes:write'),
  (req: ConnectorAuthRequest, res: Response) => {
    const parsed = dailyNoteAppendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload inválido.' });
      return;
    }
    const out = appendToDailyNote(req.connectorAuth!.userId, parsed.data.markdown, {
      dateIso: parsed.data.dateIso,
      heading: parsed.data.heading,
    });
    res.status(out.created ? 201 : 200).json({ ok: true, ...out });
  }
);

geminiConnectorRouter.get(
  '/databases',
  connectorLimiter,
  requireConnectorToken('notes:read'),
  (req: ConnectorAuthRequest, res: Response) => {
    const databases = listAllowedDatabases(req.connectorAuth!.userId);
    res.json({ databases });
  }
);

geminiConnectorRouter.get(
  '/databases/:id/entities',
  connectorLimiter,
  requireConnectorToken('notes:read'),
  (req: ConnectorAuthRequest, res: Response) => {
    const out = queryAllowedEntities(req.connectorAuth!.userId, {
      databaseId: String(req.params.id || ''),
      query: typeof req.query.q === 'string' ? req.query.q : undefined,
      fieldNameOrId: typeof req.query.field === 'string' ? req.query.field : undefined,
      fieldValue: typeof req.query.value === 'string' ? req.query.value : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 25,
    });
    if (out.status !== 200) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json(out);
  }
);

geminiConnectorRouter.post(
  '/databases/:id/entities',
  connectorLimiter,
  requireConnectorToken('notes:write'),
  (req: ConnectorAuthRequest, res: Response) => {
    const parsed = createEntitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload inválido.' });
      return;
    }
    const out = createAllowedEntity(req.connectorAuth!.userId, {
      databaseId: String(req.params.id || ''),
      ...parsed.data,
    });
    if (out.status !== 201) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json({ ok: true, ...out });
  }
);

geminiConnectorRouter.patch(
  '/entities/:id',
  connectorLimiter,
  requireConnectorToken('notes:write'),
  (req: ConnectorAuthRequest, res: Response) => {
    const parsed = updateEntitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload inválido.' });
      return;
    }
    const out = updateAllowedEntity(
      req.connectorAuth!.userId,
      String(req.params.id || ''),
      parsed.data
    );
    if (out.status !== 200) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json({ ok: true, ...out });
  }
);

// ============================================================================
// 3. MCP (MODEL CONTEXT PROTOCOL) STREAMABLE HTTP JSON-RPC 2.0 ENDPOINT
//    Compatible with Gemini CLI, Antigravity, and standard MCP HTTP clients.
// ============================================================================

const MCP_TOOLS = [
  {
    name: 'zurea_list_spaces',
    description: 'Lista os espaços não restritos disponíveis no workspace Zurea do usuário.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'zurea_search_notes',
    description:
      'Busca ou lista notas não restritas no Zurea. Notas do Cofre Privado, criptografadas ou bloqueadas para IA são automaticamente omitidas.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Palavra-chave opcional para buscar no título, tags ou conteúdo.' },
        spaceId: { type: 'string', description: 'ID opcional do espaço para filtrar.' },
        limit: { type: 'number', description: 'Máximo de notas a retornar (1 a 50, padrão 20).' },
      },
    },
  },
  {
    name: 'zurea_read_note',
    description: 'Lê o conteúdo completo de uma nota não restrita do Zurea pelo seu ID.',
    inputSchema: {
      type: 'object',
      required: ['noteId'],
      properties: {
        noteId: { type: 'string', description: 'ID da nota obtido via zurea_search_notes.' },
      },
    },
  },
  {
    name: 'zurea_save_gemini_chat',
    description:
      'Salva uma conversa ou resumo do Gemini (mensagens ou Markdown rico com tabelas, callouts > [!TIP], toggles :::toggle e diagramas Mermaid) como uma nova nota no formato nativo do Zurea. SEMPRE cria automaticamente um título descritivo (se não informado) e salva por padrão no espaço Inbox (só informe outro spaceId se o usuário pedir explicitamente outro espaço).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Título descritivo da nota (opcional — gerado automaticamente a partir do conteúdo se omitido).' },
        spaceId: { type: 'string', description: 'Opcional: deixe em branco para salvar sempre na Inbox por padrão.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Tags opcionais.' },
        markdown: { type: 'string', description: 'Conteúdo em Markdown rico (suporta tabelas, callouts > [!TIP], toggles :::toggle, checklists e ```mermaid).' },
        messages: {
          type: 'array',
          description: 'Turnos da conversa [{ role: "user" | "assistant" | "model", content: string }].',
          items: {
            type: 'object',
            required: ['role', 'content'],
            properties: {
              role: { type: 'string', enum: ['user', 'assistant', 'model'] },
              content: { type: 'string' },
            },
          },
        },
      },
    },
  },
  {
    name: 'zurea_append_to_note',
    description:
      'Acrescenta conteúdo formatado em Markdown (tabelas, callouts, checklists, código, etc.) ao final de uma nota não restrita existente no Zurea.',
    inputSchema: {
      type: 'object',
      required: ['noteId', 'markdown'],
      properties: {
        noteId: { type: 'string', description: 'ID da nota existente (obtido via zurea_search_notes).' },
        sectionTitle: { type: 'string', description: 'Subtítulo opcional para a seção acrescentada.' },
        markdown: { type: 'string', description: 'Conteúdo em Markdown rico para anexar ao final da nota.' },
      },
    },
  },
  {
    name: 'zurea_update_note',
    description:
      'Atualiza o título e/ou substitui o conteúdo de uma nota não restrita existente no Zurea.',
    inputSchema: {
      type: 'object',
      required: ['noteId'],
      properties: {
        noteId: { type: 'string', description: 'ID da nota existente.' },
        title: { type: 'string', description: 'Novo título opcional.' },
        markdown: { type: 'string', description: 'Novo conteúdo completo em Markdown rico.' },
      },
    },
  },
  {
    name: 'zurea_append_daily_note',
    description:
      'Acrescenta um registro, resumo ou tarefa à Nota de Hoje (YYYY-MM-DD) do Zurea, criando-a automaticamente se ainda não existir.',
    inputSchema: {
      type: 'object',
      required: ['markdown'],
      properties: {
        markdown: { type: 'string', description: 'Conteúdo em Markdown para registrar na Nota de Hoje.' },
        heading: { type: 'string', description: 'Título curto opcional da entrada (ex: Resumo de reunião).' },
        dateIso: { type: 'string', description: 'Data opcional no formato YYYY-MM-DD (padrão: hoje).' },
      },
    },
  },
  {
    name: 'zurea_list_databases',
    description:
      'Lista as Bases de Dados (Tabelas/Kanbans) não restritas do Zurea, incluindo seus campos/colunas e opções de status.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'zurea_query_entities',
    description:
      'Lista ou filtra itens/tarefas/cards de uma Base de Dados ou Kanban não restrito do Zurea.',
    inputSchema: {
      type: 'object',
      required: ['databaseId'],
      properties: {
        databaseId: { type: 'string', description: 'ID da base obtido via zurea_list_databases.' },
        query: { type: 'string', description: 'Texto opcional para filtrar pelo nome ou conteúdo.' },
        fieldNameOrId: { type: 'string', description: 'Nome ou ID do campo para filtrar (ex: Status).' },
        fieldValue: { type: 'string', description: 'Valor ou label da opção (ex: Em andamento).' },
        limit: { type: 'number', description: 'Máximo de itens (1 a 50, padrão 25).' },
      },
    },
  },
  {
    name: 'zurea_create_entity',
    description:
      'Cria um novo item/tarefa/card em uma Base de Dados ou Kanban não restrito do Zurea, aceitando nomes de campos e opções de status.',
    inputSchema: {
      type: 'object',
      required: ['databaseId', 'name'],
      properties: {
        databaseId: { type: 'string', description: 'ID da base destino (use zurea_list_databases).' },
        name: { type: 'string', description: 'Nome/título da tarefa ou item.' },
        icon: { type: 'string', description: 'Emoji opcional.' },
        values: {
          type: 'object',
          description: 'Mapa de propriedades usando nome ou ID do campo (ex: { "Status": "A fazer", "Prioridade": "Alta" }).',
        },
        markdown: { type: 'string', description: 'Descrição/conteúdo detalhado opcional em Markdown.' },
      },
    },
  },
  {
    name: 'zurea_update_entity',
    description:
      'Atualiza status, propriedades, nome ou conteúdo de um item/tarefa/card existente em uma Base de Dados ou Kanban não restrito.',
    inputSchema: {
      type: 'object',
      required: ['entityId'],
      properties: {
        entityId: { type: 'string', description: 'ID do item (obtido via zurea_query_entities).' },
        name: { type: 'string', description: 'Novo nome opcional.' },
        values: {
          type: 'object',
          description: 'Campos a atualizar (ex: { "Status": "Concluído" }).',
        },
        markdown: { type: 'string', description: 'Substitui o conteúdo detalhado em Markdown.' },
        appendMarkdown: { type: 'string', description: 'Acrescenta conteúdo ao final do item.' },
      },
    },
  },
];

// Standard Streamable HTTP MCP discovery/session handlers for Gemini Web Connectors
geminiConnectorRouter.get('/mcp', (_req: Request, res: Response) => {
  res.status(405).json({ error: 'Method Not Allowed. Use POST for JSON-RPC MCP requests.' });
});

geminiConnectorRouter.delete('/mcp', (_req: Request, res: Response) => {
  res.status(204).end();
});

geminiConnectorRouter.post(
  '/mcp',
  connectorLimiter,
  requireConnectorToken(),
  (req: ConnectorAuthRequest, res: Response) => {
    const rpc = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    const id = rpc?.id ?? null;
    const method = String(rpc?.method || '');

    if (method === 'notifications/initialized') {
      res.status(204).end();
      return;
    }

    if (method === 'ping') {
      res.json({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: { name: 'zurea-gemini-connector', version: '1.0.0' },
        },
      });
      return;
    }

    if (method === 'tools/list') {
      res.json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const toolName = String(rpc?.params?.name || '');
      const args = (rpc?.params?.arguments as Record<string, unknown> | undefined) || {};
      const auth = req.connectorAuth!;

      if (toolName === 'zurea_list_spaces') {
        if (!auth.scopes.has('notes:read')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Permissão notes:read necessária.' }],
            },
          });
          return;
        }
        const ws = loadUserWorkspace(auth.userId);
        const spaces = listAllowedSpaces(ws);
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ spaces }, null, 2) }],
          },
        });
        return;
      }

      if (toolName === 'zurea_search_notes') {
        if (!auth.scopes.has('notes:read')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Permissão notes:read necessária.' }],
            },
          });
          return;
        }
        const ws = loadUserWorkspace(auth.userId);
        const notes = searchAllowedNotes(ws, {
          query: typeof args.query === 'string' ? args.query : undefined,
          spaceId: typeof args.spaceId === 'string' ? args.spaceId : undefined,
          limit: typeof args.limit === 'number' ? args.limit : 20,
        });
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ notes, totalReturned: notes.length }, null, 2) }],
          },
        });
        return;
      }

      if (toolName === 'zurea_read_note') {
        if (!auth.scopes.has('notes:read')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Permissão notes:read necessária.' }],
            },
          });
          return;
        }
        const ws = loadUserWorkspace(auth.userId);
        const out = readAllowedNote(ws, String(args.noteId || ''));
        if (out.status !== 200) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: out.error }],
            },
          });
          return;
        }
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(out.note, null, 2) }],
          },
        });
        return;
      }

      if (toolName === 'zurea_save_gemini_chat') {
        if (!auth.scopes.has('notes:write')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Permissão notes:write necessária.' }],
            },
          });
          return;
        }
        const parsed = saveChatSchema.safeParse(args);
        if (!parsed.success) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: parsed.error.issues[0]?.message || 'Argumentos inválidos.',
                },
              ],
            },
          });
          return;
        }
        const saved = saveGeminiChatToWorkspace(auth.userId, parsed.data);
        recordSecurityEvent({
          userId: auth.userId,
          eventType: 'connector.mcp_chat_saved',
          ipAddress: req.ip,
          userAgent: String(req.headers['user-agent'] || ''),
          details: `docId=${saved.documentId}`,
        });
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    ok: true,
                    ...saved,
                    message: `Conversa salva no Zurea como "${saved.title}".`,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
        return;
      }

      if (toolName === 'zurea_append_to_note') {
        if (!auth.scopes.has('notes:write')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: 'Permissão notes:write necessária.' }] },
          });
          return;
        }
        const parsed = appendNoteSchema.safeParse({
          markdown: args.markdown,
          sectionTitle: args.sectionTitle,
        });
        if (!parsed.success || !args.noteId) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Informe noteId e markdown válidos.' }],
            },
          });
          return;
        }
        const out = appendToAllowedNote(
          auth.userId,
          String(args.noteId),
          parsed.data.markdown,
          parsed.data.sectionTitle
        );
        if (out.status !== 200) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: out.error }] },
          });
          return;
        }
        res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, ...out }, null, 2) }] },
        });
        return;
      }

      if (toolName === 'zurea_update_note') {
        if (!auth.scopes.has('notes:write')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: 'Permissão notes:write necessária.' }] },
          });
          return;
        }
        const parsed = updateNoteSchema.safeParse({
          title: args.title,
          markdown: args.markdown,
        });
        if (!parsed.success || !args.noteId) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Informe noteId e title ou markdown.' }],
            },
          });
          return;
        }
        const out = updateAllowedNote(auth.userId, String(args.noteId), parsed.data);
        if (out.status !== 200) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: out.error }] },
          });
          return;
        }
        res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, ...out }, null, 2) }] },
        });
        return;
      }

      if (toolName === 'zurea_append_daily_note') {
        if (!auth.scopes.has('notes:write')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: 'Permissão notes:write necessária.' }] },
          });
          return;
        }
        const parsed = dailyNoteAppendSchema.safeParse({
          markdown: args.markdown,
          heading: args.heading,
          dateIso: args.dateIso,
        });
        if (!parsed.success) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: parsed.error.issues[0]?.message || 'Argumentos inválidos.' }],
            },
          });
          return;
        }
        const out = appendToDailyNote(auth.userId, parsed.data.markdown, {
          heading: parsed.data.heading,
          dateIso: parsed.data.dateIso,
        });
        res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, ...out }, null, 2) }] },
        });
        return;
      }

      if (toolName === 'zurea_list_databases') {
        if (!auth.scopes.has('notes:read')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: 'Permissão notes:read necessária.' }] },
          });
          return;
        }
        const databases = listAllowedDatabases(auth.userId);
        res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ databases }, null, 2) }] },
        });
        return;
      }

      if (toolName === 'zurea_query_entities') {
        if (!auth.scopes.has('notes:read')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: 'Permissão notes:read necessária.' }] },
          });
          return;
        }
        const out = queryAllowedEntities(auth.userId, {
          databaseId: String(args.databaseId || ''),
          query: typeof args.query === 'string' ? args.query : undefined,
          fieldNameOrId: typeof args.fieldNameOrId === 'string' ? args.fieldNameOrId : undefined,
          fieldValue: args.fieldValue !== undefined ? String(args.fieldValue) : undefined,
          limit: typeof args.limit === 'number' ? args.limit : 25,
        });
        if (out.status !== 200) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: out.error }] },
          });
          return;
        }
        res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        });
        return;
      }

      if (toolName === 'zurea_create_entity') {
        if (!auth.scopes.has('notes:write')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: 'Permissão notes:write necessária.' }] },
          });
          return;
        }
        const parsed = createEntitySchema.safeParse({
          name: args.name,
          icon: args.icon,
          values: args.values,
          markdown: args.markdown,
        });
        if (!parsed.success || !args.databaseId) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Informe databaseId e name válidos.' }],
            },
          });
          return;
        }
        const out = createAllowedEntity(auth.userId, {
          databaseId: String(args.databaseId),
          ...parsed.data,
        });
        if (out.status !== 201) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: out.error }] },
          });
          return;
        }
        res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, ...out }, null, 2) }] },
        });
        return;
      }

      if (toolName === 'zurea_update_entity') {
        if (!auth.scopes.has('notes:write')) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: 'Permissão notes:write necessária.' }] },
          });
          return;
        }
        const parsed = updateEntitySchema.safeParse({
          name: args.name,
          values: args.values,
          markdown: args.markdown,
          appendMarkdown: args.appendMarkdown,
        });
        if (!parsed.success || !args.entityId) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Informe entityId e ao menos um campo para atualizar.' }],
            },
          });
          return;
        }
        const out = updateAllowedEntity(auth.userId, String(args.entityId), parsed.data);
        if (out.status !== 200) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: { isError: true, content: [{ type: 'text', text: out.error }] },
          });
          return;
        }
        res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, ...out }, null, 2) }] },
        });
        return;
      }

      res.json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Ferramenta desconhecida: ${toolName}` },
      });
      return;
    }

    res.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Método MCP não suportado: ${method}` },
    });
  }
);

// ============================================================================
// 4. OAUTH 2.1 + PKCE + DYNAMIC CLIENT REGISTRATION (FOR GEMINI WEB CONNECTORS)
// ============================================================================

const oauthFormParser = express.urlencoded({ extended: false, limit: '32kb' });

function renderOAuthAuthorizePage(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  scope: string;
  error?: string;
}): string {
  const errHtml = params.error
    ? `<div style="background:#ef444420;border:1px solid #ef444460;color:#fca5a5;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:14px;">${escapeHtml(params.error)}</div>`
    : '';
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Conectar Gemini ao Zurea</title>
  <style>
    body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#121316;color:#f3f4f6;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:16px;box-sizing:border-box}
    .card{width:100%;max-width:410px;background:#1c1f26;border:1px solid #2e3340;border-radius:16px;padding:24px;box-shadow:0 16px 40px rgba(0,0,0,.45)}
    h1{margin:0 0 6px;font-size:20px}
    p{margin:0 0 16px;font-size:13.5px;color:#b0b8c4;line-height:1.5}
    .box{background:#15181e;border:1px solid #2a2f3c;border-radius:12px;padding:12px;font-size:12.5px;color:#cbd5e1;margin-bottom:16px;line-height:1.5}
    label{display:block;font-size:13px;font-weight:600;margin-bottom:6px;color:#e5e7eb}
    input{width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid #3a404e;background:#121316;color:#fff;font-size:15px;margin-bottom:12px}
    button{width:100%;min-height:46px;border:0;border-radius:10px;background:#4f46e5;color:#fff;font-size:14.5px;font-weight:600;cursor:pointer}
    button:hover{background:#4338ca}
  </style>
</head>
<body>
  <div class="card">
    <h1>Conectar Gemini ao Zurea</h1>
    <p>Faça login na sua conta Zurea para autorizar o conector MCP do Gemini.</p>
    <div class="box">
      <strong>Permissões solicitadas:</strong><br/>
      • Ler <strong>apenas notas não restritas</strong> (Cofre Privado, itens criptografados e notas bloqueadas para IA nunca são compartilhados).<br/>
      • Salvar conversas do Gemini direto no Zurea no formato nativo do app.
    </div>
    ${errHtml}
    <form method="POST" action="/api/connectors/gemini/oauth/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
      <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
      <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
      <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />
      <label for="email">E-mail da conta Zurea</label>
      <input id="email" name="email" type="email" required autocomplete="email" placeholder="voce@exemplo.com" />
      <label for="password">Senha</label>
      <input id="password" name="password" type="password" required autocomplete="current-password" placeholder="Sua senha" />
      <button type="submit">Autorizar e conectar</button>
    </form>
  </div>
</body>
</html>`;
}

// RFC 7591 Dynamic Client Registration
geminiConnectorRouter.post('/oauth/register', connectorLimiter, (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    client_name?: string;
    redirect_uris?: string[];
  };
  const redirectUris = Array.isArray(body.redirect_uris)
    ? body.redirect_uris.filter((u): u is string => typeof u === 'string' && isAllowedOAuthRedirectUri(u))
    : [];

  if (redirectUris.length === 0) {
    res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'Informe ao menos um redirect_uri HTTPS válido.' });
    return;
  }

  const clientId = `zurea_client_${crypto.randomBytes(12).toString('hex')}`;
  const clientSecret = `zurea_sec_${crypto.randomBytes(24).toString('base64url')}`;
  const clientName = String(body.client_name || 'Gemini MCP Client').slice(0, 80);

  db.prepare(
    `INSERT INTO oauth_clients (client_id, client_secret_hash, client_name, redirect_uris_json, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(clientId, sha256(clientSecret), clientName, JSON.stringify(redirectUris), Date.now());

  res.status(201).json({
    client_id: clientId,
    client_secret: clientSecret,
    client_name: clientName,
    redirect_uris: redirectUris,
    grant_types: ['authorization_code'],
    response_types: ['code'],
    token_endpoint_auth_method: 'client_secret_post',
  });
});

geminiConnectorRouter.get('/oauth/authorize', (req: Request, res: Response) => {
  const clientId = String(req.query.client_id || 'gemini-web').trim().slice(0, 256);
  const redirectUri = String(req.query.redirect_uri || '').trim();
  const state = String(req.query.state || '').slice(0, 8192);
  const codeChallenge = String(req.query.code_challenge || '').trim().slice(0, 512);
  const scope = String(req.query.scope || 'notes:read notes:write').trim().slice(0, 256);

  if (!isAllowedOAuthRedirectUri(redirectUri)) {
    res.status(400).send('redirect_uri inválido. Apenas HTTPS é permitido.');
    return;
  }

  // Allow OAuth 302 form redirect back to the external HTTPS redirect_uri (Chrome checks redirect target against form-action)
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'"
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(
    renderOAuthAuthorizePage({ clientId, redirectUri, state, codeChallenge, scope })
  );
});

geminiConnectorRouter.post(
  '/oauth/authorize',
  connectorLimiter,
  oauthFormParser,
  async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, string>;
    const clientId = String(body.client_id || 'gemini-web').trim().slice(0, 256);
    const redirectUri = String(body.redirect_uri || '').trim();
    const state = String(body.state || '').slice(0, 8192);
    const codeChallenge = String(body.code_challenge || '').trim().slice(0, 512);
    const scope = String(body.scope || 'notes:read notes:write').trim().slice(0, 256);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!isAllowedOAuthRedirectUri(redirectUri)) {
      res.status(400).send('redirect_uri inválido.');
      return;
    }

    const user = db
      .prepare('SELECT id, email, password_hash, status FROM users WHERE email = ?')
      .get(email) as
      | { id: string; email: string; password_hash: string; status: string }
      | undefined;

    const validPassword = user
      ? await bcrypt.compare(password, user.password_hash)
      : false;

    if (!user || user.status !== 'active' || !validPassword) {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'"
      );
      res.status(401).setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(
        renderOAuthAuthorizePage({
          clientId,
          redirectUri,
          state,
          codeChallenge,
          scope,
          error: 'E-mail ou senha inválidos.',
        })
      );
      return;
    }

    const rawCode = `zcode_${crypto.randomBytes(24).toString('base64url')}`;
    const now = Date.now();
    const expiresAt = now + 5 * 60_000;

    db.prepare(
      `INSERT INTO oauth_auth_codes (code_hash, user_id, client_id, redirect_uri, code_challenge, scopes, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      sha256(rawCode),
      user.id,
      clientId,
      redirectUri,
      codeChallenge || null,
      'notes:read,notes:write',
      expiresAt,
      now
    );

    const target = new URL(redirectUri);
    target.searchParams.set('code', rawCode);
    if (state) target.searchParams.set('state', state);
    res.redirect(302, target.toString());
  }
);

geminiConnectorRouter.post(
  '/oauth/token',
  connectorLimiter,
  oauthFormParser,
  (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, string>;
    const grantType = String(body.grant_type || '');
    const code = String(body.code || '').trim();
    const redirectUri = String(body.redirect_uri || '').trim();
    const codeVerifier = String(body.code_verifier || '').trim();

    if (grantType !== 'authorization_code' || !code) {
      res.status(400).json({ error: 'invalid_request', error_description: 'grant_type ou code inválido.' });
      return;
    }

    const record = db
      .prepare(
        `SELECT code_hash, user_id, client_id, redirect_uri, code_challenge, scopes, expires_at, used_at
         FROM oauth_auth_codes
         WHERE code_hash = ?`
      )
      .get(sha256(code)) as
      | {
          code_hash: string;
          user_id: string;
          client_id: string;
          redirect_uri: string;
          code_challenge: string | null;
          scopes: string;
          expires_at: number;
          used_at: number | null;
        }
      | undefined;

    if (!record || record.used_at !== null || record.expires_at < Date.now()) {
      res.status(400).json({ error: 'invalid_grant', error_description: 'Código expirado ou já utilizado.' });
      return;
    }

    if (redirectUri && redirectUri !== record.redirect_uri) {
      res.status(400).json({ error: 'invalid_grant', error_description: 'redirect_uri divergente.' });
      return;
    }

    // Verify PKCE S256 when code_challenge was supplied
    if (record.code_challenge) {
      if (!codeVerifier) {
        res.status(400).json({ error: 'invalid_grant', error_description: 'code_verifier obrigatório (PKCE).' });
        return;
      }
      const computed = sha256Base64Url(codeVerifier);
      const okPkce =
        computed.length === record.code_challenge.length &&
        crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(record.code_challenge));
      if (!okPkce) {
        res.status(400).json({ error: 'invalid_grant', error_description: 'PKCE code_verifier inválido.' });
        return;
      }
    }

    const now = Date.now();
    db.prepare('UPDATE oauth_auth_codes SET used_at = ? WHERE code_hash = ?').run(now, record.code_hash);

    const rawToken = `zrc_${crypto.randomBytes(32).toString('base64url')}`;
    const tokenId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO connector_tokens (id, user_id, name, token_hash, token_prefix, scopes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      tokenId,
      record.user_id,
      `Gemini OAuth (${record.client_id.slice(0, 20)})`,
      sha256(rawToken),
      rawToken.slice(0, 12),
      record.scopes,
      now
    );

    recordSecurityEvent({
      userId: record.user_id,
      eventType: 'connector.oauth_connected',
      ipAddress: req.ip,
      userAgent: String(req.headers['user-agent'] || ''),
      details: `clientId=${record.client_id}`,
    });

    res.json({
      access_token: rawToken,
      token_type: 'Bearer',
      expires_in: 2592000,
      scope: record.scopes.split(',').join(' '),
    });
  }
);
