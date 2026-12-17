import {
  AuthFailure,
  ConflictFailure,
  NetworkFailure,
  ValidationFailure,
  toAppFailure,
} from '../errors/AppFailure';
import { useServerStatusStore } from './serverStatus';

export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  signal?: AbortSignal;
  accessToken?: string | null;
  onUnauthorized?: () => Promise<string | null>;
}

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || '/api';

export function getApiBaseUrl(): string {
  return API_BASE;
}

export interface HttpBinaryRequestOptions {
  method?: 'GET' | 'HEAD' | 'POST';
  body?: BodyInit | null;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
  accessToken?: string | null;
  onUnauthorized?: () => Promise<string | null>;
}

export async function httpBinaryRequest(
  path: string,
  options: HttpBinaryRequestOptions = {}
): Promise<Response> {
  const {
    method = 'GET',
    body,
    headers = {},
    timeoutMs = 30000,
    signal,
    accessToken,
    onUnauthorized,
  } = options;

  const url = path.startsWith('http')
    ? path
    : `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;

  let currentToken = accessToken ?? null;
  let refreshedOnce = false;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const reqHeaders: Record<string, string> = { ...headers };
      if (currentToken) {
        reqHeaders.Authorization = `Bearer ${currentToken}`;
      }

      const res = await fetch(url, {
        method,
        headers: reqHeaders,
        body: body ?? undefined,
        credentials: 'include',
        signal: controller.signal,
      });

      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);

      if (res.status === 401 && onUnauthorized && !refreshedOnce) {
        refreshedOnce = true;
        const newToken = await onUnauthorized();
        if (newToken) {
          currentToken = newToken;
          continue;
        }
      }

      if (res.status < 500) {
        useServerStatusStore.getState().reportServerSuccess();
      } else {
        useServerStatusStore.getState().reportServerFailure(
          new NetworkFailure(`HTTP ${res.status} on ${method} ${path}`, undefined, res.status)
        );
      }

      return res;
    } catch (err) {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      const failure = toAppFailure(err);
      if (failure.code === 'NETWORK_ERROR' || failure.code === 'TIMEOUT') {
        useServerStatusStore.getState().reportServerFailure(failure);
      }
      throw failure;
    }
  }

  throw new NetworkFailure(`Binary request failed on ${method} ${path}`, 'Falha ao transferir anexo.');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

export async function httpRequest<T>(
  path: string,
  options: HttpRequestOptions = {}
): Promise<T> {
  const {
    method = 'GET',
    body,
    headers = {},
    timeoutMs = 15000,
    maxRetries = method === 'GET' ? 3 : 2,
    baseDelayMs = 450,
    signal,
    accessToken,
    onUnauthorized,
  } = options;

  const url = path.startsWith('http') ? path : `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;

  let currentToken = accessToken ?? null;
  let refreshedOnce = false;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const reqHeaders: Record<string, string> = {
        Accept: 'application/json',
        ...headers,
      };
      if (body !== undefined) {
        reqHeaders['Content-Type'] = 'application/json';
      }
      if (currentToken) {
        reqHeaders.Authorization = `Bearer ${currentToken}`;
      }

      const res = await fetch(url, {
        method,
        headers: reqHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        credentials: 'include',
        signal: controller.signal,
      });

      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);

      // Automatic refresh token flow on 401
      if (res.status === 401 && onUnauthorized && !refreshedOnce) {
        refreshedOnce = true;
        const newToken = await onUnauthorized();
        if (newToken) {
          currentToken = newToken;
          continue;
        }
      }

      const contentType = res.headers.get('content-type') || '';
      const payload = contentType.includes('application/json')
        ? await res.json().catch(() => ({}))
        : await res.text().catch(() => '');

      if (res.ok) {
        useServerStatusStore.getState().reportServerSuccess();
        return payload as T;
      }

      if (res.status < 500) {
        useServerStatusStore.getState().reportServerSuccess();
      }

      const serverMsg =
        typeof payload === 'object' && payload !== null && 'error' in payload
          ? String((payload as { error?: unknown }).error ?? '')
          : '';

      if (isRetryableStatus(res.status) && attempt < maxRetries) {
        const jitter = Math.random() * 180;
        const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
        await sleep(delay);
        continue;
      }

      if (res.status === 401) {
        throw new AuthFailure(
          `HTTP 401 on ${method} ${path}`,
          serverMsg || 'Sessão expirada ou credenciais inválidas.',
          401,
          'AUTH_UNAUTHORIZED'
        );
      }
      if (res.status === 403) {
        throw new AuthFailure(
          `HTTP 403 on ${method} ${path}`,
          serverMsg || 'Você não tem permissão para esta ação.',
          403,
          'AUTH_FORBIDDEN'
        );
      }
      if (res.status === 423 || res.status === 429) {
        throw new AuthFailure(
          `HTTP ${res.status} on ${method} ${path}`,
          serverMsg || 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.',
          res.status,
          'AUTH_LOCKED'
        );
      }
      if (res.status === 400 || res.status === 422) {
        const fieldErrors =
          typeof payload === 'object' && payload !== null && 'fieldErrors' in payload
            ? ((payload as { fieldErrors?: Record<string, string> }).fieldErrors ?? undefined)
            : undefined;
        throw new ValidationFailure(
          `HTTP ${res.status} on ${method} ${path}: ${serverMsg}`,
          serverMsg || 'Dados inválidos. Verifique os campos informados.',
          fieldErrors
        );
      }
      if (res.status === 409) {
        throw new ConflictFailure(
          `HTTP 409 on ${method} ${path}: ${serverMsg}`,
          serverMsg || 'Conflito de versão detectado. Sincronizando dados...'
        );
      }

      throw new NetworkFailure(
        `HTTP ${res.status} on ${method} ${path}: ${serverMsg}`,
        serverMsg || 'O servidor encontrou um erro temporário. Tente novamente.',
        res.status
      );
    } catch (err) {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);

      const failure = toAppFailure(err);
      if (failure.retryable && attempt < maxRetries && !(err instanceof AuthFailure) && !(err instanceof ValidationFailure)) {
        const jitter = Math.random() * 180;
        const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
        await sleep(delay);
        continue;
      }
      if (
        failure.code === 'NETWORK_ERROR' ||
        failure.code === 'TIMEOUT' ||
        (failure.statusCode !== undefined && failure.statusCode >= 500)
      ) {
        useServerStatusStore.getState().reportServerFailure(failure);
      }
      throw failure;
    }
  }

  throw new NetworkFailure(`Max retries exceeded for ${method} ${path}`);
}
