export type ConnectionMode = 'local' | 'server';

export interface ServerConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  version?: string;
  app?: string;
  normalizedUrl: string;
  error?: string;
}

const STORAGE_SERVER_URL_KEY = 'zurea_server_url';
const STORAGE_CONNECTION_MODE_KEY = 'zurea_connection_mode';
const STORAGE_RECENT_SERVERS_KEY = 'zurea_recent_servers';
const MAX_RECENT_SERVERS = 6;

const listeners = new Set<() => void>();

export function subscribeApiConfig(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

function safeGetStorage(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore storage quota errors
  }
}

function getEnvApiUrl(): string {
  try {
    const raw = (import.meta.env?.VITE_API_URL as string | undefined) ?? '';
    return raw.trim();
  } catch {
    return '';
  }
}

/**
 * Normalizes a custom server URL entered by the user.
 * Accepts http:// or https:// URLs, removes trailing slashes and trailing `/api`.
 */
export function normalizeServerUrl(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'A URL deve começar com http:// ou https://',
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized: '',
        error: 'Apenas protocolos http:// e https:// são suportados.',
      };
    }
    if (!parsed.hostname) {
      return {
        valid: false,
        normalized: '',
        error: 'Endereço de servidor inválido.',
      };
    }

    let pathname = parsed.pathname.replace(/\/+$/, '');
    if (pathname === '/api') {
      pathname = '';
    }
    const normalized = `${parsed.protocol}//${parsed.host}${pathname}`;
    return { valid: true, normalized };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Formato de URL inválido. Ex.: https://zurea.seudominio.com',
    };
  }
}

/**
 * Returns the custom server origin saved by the user (without `/api`), or empty string if same-origin.
 */
export function getSavedServerUrl(): string {
  const saved = safeGetStorage(STORAGE_SERVER_URL_KEY);
  if (!saved) return '';
  const check = normalizeServerUrl(saved);
  return check.valid ? check.normalized : '';
}

/**
 * Resolves the effective API base URL (ending in `/api`, no trailing slash).
 * Resolution order:
 * 1. User-configured URL in localStorage (`zurea_server_url`)
 * 2. Build-time `import.meta.env.VITE_API_URL`
 * 3. Same-origin `/api`
 */
export function getApiBaseUrl(): string {
  const saved = getSavedServerUrl();
  if (saved) {
    return `${saved}/api`;
  }

  const envUrl = getEnvApiUrl();
  if (envUrl) {
    const clean = envUrl.replace(/\/+$/, '');
    if (clean === '/api' || clean.endsWith('/api')) {
      return clean;
    }
    if (/^https?:\/\//i.test(clean)) {
      return `${clean}/api`;
    }
    return clean;
  }

  return '/api';
}

export function getConnectionMode(): ConnectionMode {
  const saved = safeGetStorage(STORAGE_CONNECTION_MODE_KEY);
  if (saved === 'local' || saved === 'server') {
    return saved;
  }
  if (getSavedServerUrl() || getEnvApiUrl()) {
    return 'server';
  }
  if (typeof window !== 'undefined') {
    const proto = window.location?.protocol || '';
    if (proto === 'file:' || proto === 'tauri:' || proto === 'capacitor:' || proto === 'ionic:') {
      return 'local';
    }
  }
  return 'server';
}

export function hasExplicitConnectionMode(): boolean {
  const saved = safeGetStorage(STORAGE_CONNECTION_MODE_KEY);
  return saved === 'local' || saved === 'server';
}

export function setConnectionMode(mode: ConnectionMode): void {
  safeSetStorage(STORAGE_CONNECTION_MODE_KEY, mode);
  notifyListeners();
}

export function getRecentServerUrls(): string[] {
  try {
    const raw = safeGetStorage(STORAGE_RECENT_SERVERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && /^https?:\/\//i.test(item))
      .slice(0, MAX_RECENT_SERVERS);
  } catch {
    return [];
  }
}

export function addRecentServerUrl(url: string): void {
  const check = normalizeServerUrl(url);
  if (!check.valid || !check.normalized) return;
  const current = getRecentServerUrls();
  const next = [check.normalized, ...current.filter((u) => u !== check.normalized)].slice(
    0,
    MAX_RECENT_SERVERS
  );
  safeSetStorage(STORAGE_RECENT_SERVERS_KEY, JSON.stringify(next));
  notifyListeners();
}

export function removeRecentServerUrl(url: string): void {
  const current = getRecentServerUrls();
  const next = current.filter((u) => u !== url);
  safeSetStorage(STORAGE_RECENT_SERVERS_KEY, JSON.stringify(next));
  notifyListeners();
}

export function setApiBaseUrl(url: string | null): { valid: boolean; normalized: string; error?: string } {
  if (!url || !url.trim()) {
    safeSetStorage(STORAGE_SERVER_URL_KEY, null);
    notifyListeners();
    return { valid: true, normalized: '' };
  }

  const check = normalizeServerUrl(url);
  if (!check.valid) {
    return check;
  }

  safeSetStorage(STORAGE_SERVER_URL_KEY, check.normalized);
  safeSetStorage(STORAGE_CONNECTION_MODE_KEY, 'server');
  addRecentServerUrl(check.normalized);
  notifyListeners();
  return check;
}

export function getServerDisplayHost(): string {
  if (getConnectionMode() === 'local') {
    return 'Modo Local (este dispositivo)';
  }
  const base = getApiBaseUrl();
  if (/^https?:\/\//i.test(base)) {
    try {
      return new URL(base).host;
    } catch {
      return base;
    }
  }
  if (typeof window !== 'undefined' && window.location?.host) {
    return window.location.host;
  }
  return 'servidor Zurea';
}

export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl().replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = buildApiUrl(path);
  return fetch(url, {
    credentials: 'include',
    ...init,
  });
}

export async function testServerConnection(
  url: string,
  timeoutMs = 8000
): Promise<ServerConnectionTestResult> {
  const check = normalizeServerUrl(url);
  if (!check.valid) {
    return {
      ok: false,
      latencyMs: 0,
      normalizedUrl: '',
      error: check.error || 'URL inválida.',
    };
  }

  const targetHealthUrl = check.normalized ? `${check.normalized}/api/health` : '/api/health';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const res = await fetch(targetHealthUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    const latencyMs = Math.max(1, Date.now() - startedAt);

    if (!res.ok) {
      return {
        ok: false,
        latencyMs,
        normalizedUrl: check.normalized,
        error: `Servidor respondeu com HTTP ${res.status}.`,
      };
    }

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      app?: string;
      service?: string;
      version?: string;
    } | null;

    if (!data || data.ok !== true) {
      return {
        ok: false,
        latencyMs,
        normalizedUrl: check.normalized,
        error: 'Resposta inesperada em /api/health. Verifique se é um servidor Zurea.',
      };
    }

    return {
      ok: true,
      latencyMs,
      version: data.version || '1.0.0',
      app: data.app || data.service || 'zurea',
      normalizedUrl: check.normalized,
    };
  } catch (err) {
    clearTimeout(timer);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    const isTailscale = /\.ts\.net\b/i.test(check.normalized);
    return {
      ok: false,
      latencyMs,
      normalizedUrl: check.normalized,
      error: isAbort
        ? `Tempo limite excedido (${Math.round(timeoutMs / 1000)}s). Verifique se o servidor está online${isTailscale ? ' e se o Tailscale está conectado neste aparelho' : ''}.`
        : isTailscale
          ? 'Não foi possível alcançar o servidor Tailscale. Verifique se o app Tailscale está conectado neste aparelho e se o servidor está rodando com CORS liberado (CORS_ORIGIN=* ou atualizado).'
          : 'Não foi possível alcançar o servidor. Verifique a URL, sua conexão e a política CORS do servidor.',
    };
  }
}

export async function probeSameOriginApi(timeoutMs = 2500): Promise<boolean> {
  const result = await testServerConnection('', timeoutMs);
  return result.ok;
}
