import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildApiUrl,
  getApiBaseUrl,
  getConnectionMode,
  getRecentServerUrls,
  getSavedServerUrl,
  normalizeServerUrl,
  removeRecentServerUrl,
  setApiBaseUrl,
  setConnectionMode,
  testServerConnection,
} from './apiConfig';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('apiConfig', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('normalizes valid http/https URLs and strips trailing slashes and /api', () => {
    expect(normalizeServerUrl('https://zurea.example.com///')).toEqual({
      valid: true,
      normalized: 'https://zurea.example.com',
    });
    expect(normalizeServerUrl('http://192.168.1.50:8080/api/')).toEqual({
      valid: true,
      normalized: 'http://192.168.1.50:8080',
    });
    expect(normalizeServerUrl('   ')).toEqual({
      valid: true,
      normalized: '',
    });
  });

  it('rejects non-http protocols and malformed URLs', () => {
    expect(normalizeServerUrl('ftp://example.com').valid).toBe(false);
    expect(normalizeServerUrl('zurea.example.com').valid).toBe(false);
    expect(normalizeServerUrl('https://').valid).toBe(false);
  });

  it('falls back to /api when no custom URL is saved and switches cleanly between local and server modes', () => {
    expect(getSavedServerUrl()).toBe('');
    expect(getApiBaseUrl()).toBe('/api');
    expect(buildApiUrl('/workspace')).toBe('/api/workspace');

    setConnectionMode('local');
    expect(getConnectionMode()).toBe('local');

    const res = setApiBaseUrl('https://sync.zurea.dev/');
    expect(res.valid).toBe(true);
    expect(getConnectionMode()).toBe('server');
    expect(getSavedServerUrl()).toBe('https://sync.zurea.dev');
    expect(getApiBaseUrl()).toBe('https://sync.zurea.dev/api');
    expect(buildApiUrl('/auth/login')).toBe('https://sync.zurea.dev/api/auth/login');
    expect(getRecentServerUrls()).toEqual(['https://sync.zurea.dev']);

    removeRecentServerUrl('https://sync.zurea.dev');
    expect(getRecentServerUrls()).toEqual([]);

    setApiBaseUrl(null);
    expect(getSavedServerUrl()).toBe('');
    expect(getApiBaseUrl()).toBe('/api');
  });

  it('validates server health response in testServerConnection', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, app: 'zurea', version: '1.2.0' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await testServerConnection('https://my-zurea.example.com/');
    expect(result.ok).toBe(true);
    expect(result.version).toBe('1.2.0');
    expect(result.normalizedUrl).toBe('https://my-zurea.example.com');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://my-zurea.example.com/api/health',
      expect.objectContaining({ method: 'GET' })
    );
  });
});
