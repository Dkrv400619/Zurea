import http from 'node:http';
import https from 'node:https';
import { URL } from 'node:url';

export type ServerAiProvider = 'gemini' | 'openai' | 'groq' | 'ollama';

export interface ServerAiConfig {
  enabled: boolean;
  provider: ServerAiProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface WorkspaceDocLite {
  id: string;
  spaceId?: string | null;
  title?: string;
  content?: string;
  isLocked?: boolean;
  isTutorial?: boolean;
  encryptedPayload?: unknown;
  deletedAt?: string | null;
  updatedAt?: string;
}

export interface WorkspaceSpaceLite {
  id: string;
  name?: string;
  icon?: string;
  isLocked?: boolean;
  deletedAt?: string | null;
}

const DEFAULT_ENDPOINTS: Record<ServerAiProvider, { baseUrl: string; model: string }> = {
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
  },
  ollama: {
    baseUrl: 'http://127.0.0.1:11434',
    model: 'llama3.2',
  },
};

export function normalizeProvider(raw: string): ServerAiProvider {
  if (raw === 'openai' || raw === 'groq' || raw === 'ollama' || raw === 'gemini') return raw;
  return 'gemini';
}

export function getDefaultModelForProvider(provider: ServerAiProvider): string {
  return DEFAULT_ENDPOINTS[provider].model;
}

export function getDefaultBaseUrlForProvider(provider: ServerAiProvider): string {
  return DEFAULT_ENDPOINTS[provider].baseUrl;
}

/**
 * Performs an HTTP/HTTPS JSON POST forcing IPv4 (`family: 4`) for external HTTPS hosts
 * so Linux/Docker/Tailscale servers never hit undici IPv6 timeouts.
 */
function postJson(
  rawUrl: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs = 35_000
): Promise<{ status: number; data: unknown; rawText: string }> {
  return new Promise((resolve, reject) => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      reject(new Error(`URL de IA inválida: ${rawUrl}`));
      return;
    }

    const isHttps = parsed.protocol === 'https:';
    const transport = isHttps ? https : http;
    const payload = JSON.stringify(body);
    const isLocalhost =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1';

    const req = transport.request(
      {
        hostname: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : isHttps ? 443 : 80,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        family: isLocalhost ? undefined : 4,
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const rawText = Buffer.concat(chunks).toString('utf8');
          let data: unknown = null;
          try {
            data = JSON.parse(rawText);
          } catch {
            data = null;
          }
          resolve({ status: res.statusCode ?? 0, data, rawText });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Tempo limite excedido (${Math.round(timeoutMs / 1000)}s) ao consultar a IA.`));
    });

    req.on('error', (err: NodeJS.ErrnoException) => {
      const code = err.code ? ` [${err.code}]` : '';
      reject(new Error(`Falha ao contatar provedor de IA: ${err.message}${code}`));
    });

    req.write(payload);
    req.end();
  });
}

export async function runServerAiChat(
  cfg: ServerAiConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const provider = normalizeProvider(cfg.provider);
  const model = (cfg.model || getDefaultModelForProvider(provider)).trim();
  const baseUrl = (cfg.baseUrl || getDefaultBaseUrlForProvider(provider)).trim().replace(/\/+$/, '');

  if (provider !== 'ollama' && !cfg.apiKey.trim()) {
    throw new Error('Chave de API da IA não configurada para o Bot do Telegram.');
  }

  if (provider === 'gemini') {
    const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
    const res = await postJson(
      endpoint,
      {},
      {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 1400 },
      }
    );
    if (res.status < 200 || res.status >= 300) {
      const errMsg =
        (res.data as { error?: { message?: string } } | null)?.error?.message ||
        `HTTP ${res.status}`;
      throw new Error(`Gemini retornou erro: ${errMsg}`);
    }
    const candidates = (res.data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> } | null)
      ?.candidates;
    const text = candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!text) throw new Error('A IA não retornou texto.');
    return text;
  }

  if (provider === 'ollama') {
    const endpoint = `${baseUrl}/api/chat`;
    const res = await postJson(
      endpoint,
      {},
      {
        model,
        stream: false,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      },
      60_000
    );
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Ollama retornou HTTP ${res.status}. Verifique se o serviço está rodando.`);
    }
    const text = (res.data as { message?: { content?: string } } | null)?.message?.content?.trim();
    if (!text) throw new Error('Ollama não retornou resposta.');
    return text;
  }

  // OpenAI & Groq (OpenAI-compatible)
  const endpoint = `${baseUrl}/chat/completions`;
  const res = await postJson(
    endpoint,
    { Authorization: `Bearer ${cfg.apiKey.trim()}` },
    {
      model,
      temperature: 0.35,
      max_tokens: 1400,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }
  );
  if (res.status < 200 || res.status >= 300) {
    const errMsg =
      (res.data as { error?: { message?: string } } | null)?.error?.message ||
      `HTTP ${res.status}`;
    throw new Error(`${provider.toUpperCase()} retornou erro: ${errMsg}`);
  }
  const text = (
    res.data as { choices?: Array<{ message?: { content?: string } }> } | null
  )?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('A IA não retornou resposta.');
  return text;
}

export function stripHtmlToPlain(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STOPWORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma',
  'para', 'por', 'com', 'sem', 'que', 'qual', 'quais', 'como', 'sobre', 'meu',
  'minha', 'meus', 'minhas', 'suas', 'seu', 'sua', 'the', 'and', 'for', 'with',
]);

export function filterAccessibleDocs(
  documents: WorkspaceDocLite[],
  spaces: WorkspaceSpaceLite[]
): WorkspaceDocLite[] {
  const lockedSpaceIds = new Set(
    spaces.filter((s) => s.isLocked || s.deletedAt).map((s) => s.id)
  );
  return documents.filter((d) => {
    if (!d || d.deletedAt || d.isLocked || d.encryptedPayload) return false;
    if (d.spaceId && lockedSpaceIds.has(d.spaceId)) return false;
    return true;
  });
}

export function searchRelevantDocs(
  query: string,
  documents: WorkspaceDocLite[],
  spaces: WorkspaceSpaceLite[],
  limit = 4
): Array<{ doc: WorkspaceDocLite; plain: string; score: number }> {
  const accessible = filterAccessibleDocs(documents, spaces);
  const tokens = normalizeSearchText(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  const scored: Array<{ doc: WorkspaceDocLite; plain: string; score: number }> = [];

  for (const doc of accessible) {
    const titleNorm = normalizeSearchText(doc.title || '');
    const plain = stripHtmlToPlain(doc.content || '');
    const bodyNorm = normalizeSearchText(plain);

    let score = 0;
    if (tokens.length === 0) {
      score = 1;
    } else {
      for (const tok of tokens) {
        if (titleNorm.includes(tok)) score += 6;
        if (bodyNorm.includes(tok)) score += 2;
      }
    }

    if (score > 0) {
      // Slight boost for non-tutorial user notes
      if (!doc.isTutorial) score += 1.5;
      scored.push({ doc, plain, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function simpleMarkdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inList = false;

  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (line.startsWith('### ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h3>${esc(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2>${esc(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h1>${esc(line.slice(2))}</h1>`);
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li><p>${esc(line.replace(/^[-*•]\s+/, ''))}</p></li>`);
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p>${esc(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('');
}
