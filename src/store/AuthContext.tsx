import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { httpRequest } from '../core/http/httpClient';
import { AuthFailure, ConflictFailure, NetworkFailure, toAppFailure } from '../core/errors/AppFailure';
import { reportFailure } from '../core/errors/globalErrorHandler';
import {
  clearSessionEncryptionKey,
  deriveAndActivateSessionKey,
} from '../core/security/crypto';
import {
  ConnectionMode,
  getConnectionMode,
  getSavedServerUrl,
  hasExplicitConnectionMode,
  probeSameOriginApi,
  setApiBaseUrl,
  setConnectionMode,
  subscribeApiConfig,
} from '../core/config/apiConfig';
import { getOrCreateCryptoSalt } from './db';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role?: 'admin' | 'user';
  status?: 'active' | 'disabled';
  isLocalOnly?: boolean;
}

const LOCAL_ONLY_USER: AuthUser = {
  id: 'local-workspace',
  name: 'Workspace Local',
  email: 'local@dispositivo',
  isLocalOnly: true,
};

export interface RecentAccount {
  email: string;
  name: string;
}

interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  user: AuthUser;
}

interface LocalAccountRecord {
  id: string;
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const LOCAL_ACCOUNTS_KEY = 'zurea-local-accounts-v1';
const LOCAL_SESSION_KEY = 'zurea-local-session-v1';
const LOCAL_REFRESH_TOKEN_KEY = 'zurea-refresh-token-v1';
const LOCAL_RESET_CODES_KEY = 'zurea-local-reset-codes-v1';
const RECENT_ACCOUNTS_KEY = 'zurea-recent-accounts-v1';
const ONBOARDING_DONE_KEY = 'zurea_onboarding_done_v1';

function isSameOriginWebRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const isTauri = '__TAURI_INTERNALS__' in window;
  const isCapacitor = 'Capacitor' in window || window.location.protocol === 'capacitor:' || window.location.protocol === 'ionic:';
  if (isTauri || isCapacitor) return false;
  const savedServer = getSavedServerUrl();
  if (!savedServer) return true;
  try {
    return new URL(savedServer).origin === window.location.origin;
  } catch {
    return false;
  }
}

function getAuthClientHeaders(): Record<string, string> | undefined {
  return isSameOriginWebRuntime() ? undefined : { 'X-Zurea-Client': 'native' };
}

function readStoredRefreshToken(): string | null {
  if (isSameOriginWebRuntime()) return null;
  try {
    return localStorage.getItem(LOCAL_REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredRefreshToken(token: string | null): void {
  try {
    // On same-origin Web/PWA, rely strictly on the HttpOnly cookie (never expose refresh token in localStorage)
    if (!token || isSameOriginWebRuntime()) {
      localStorage.removeItem(LOCAL_REFRESH_TOKEN_KEY);
    } else {
      localStorage.setItem(LOCAL_REFRESH_TOKEN_KEY, token);
    }
  } catch {
    // ignore
  }
}

const LOCAL_PBKDF2_PREFIX = 'pbkdf2-v1:';
const LOCAL_PBKDF2_ITERATIONS = 310_000;

function generateSecureSaltHex(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < enc.length; i++) {
    h ^= enc[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

async function hashLocalPassword(salt: string, password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const enc = new TextEncoder();
      const baseKey = await crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const bits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          hash: 'SHA-256',
          salt: enc.encode(salt),
          iterations: LOCAL_PBKDF2_ITERATIONS,
        },
        baseKey,
        256
      );
      const hex = Array.from(new Uint8Array(bits))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `${LOCAL_PBKDF2_PREFIX}${hex}`;
    } catch {
      // Fallback on insecure HTTP contexts where subtle is unavailable
    }
  }
  return sha256Hex(`${salt}:${password}`);
}

async function verifyLocalPassword(
  salt: string,
  password: string,
  storedHash: string
): Promise<boolean> {
  if (storedHash.startsWith(LOCAL_PBKDF2_PREFIX)) {
    const computed = await hashLocalPassword(salt, password);
    return computed === storedHash;
  }
  // Transparent backward compatibility for legacy single-round sha256 records
  const legacy = await sha256Hex(`${salt}:${password}`);
  return legacy === storedHash;
}

function readLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as LocalAccountRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(list: LocalAccountRecord[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

async function upsertLocalAccountVerifier(user: AuthUser, password: string): Promise<void> {
  const normEmail = user.email.trim().toLowerCase();
  const accounts = readLocalAccounts();
  const salt = generateSecureSaltHex();
  const passwordHash = await hashLocalPassword(salt, password);
  const idx = accounts.findIndex((a) => a.email === normEmail);
  const record: LocalAccountRecord = {
    id: user.id,
    name: user.name,
    email: normEmail,
    salt,
    passwordHash,
    createdAt: idx >= 0 ? accounts[idx].createdAt : new Date().toISOString(),
  };
  if (idx >= 0) {
    accounts[idx] = record;
    writeLocalAccounts(accounts);
  } else {
    writeLocalAccounts([...accounts, record]);
  }
}

function readRecentAccounts(): RecentAccount[] {
  try {
    const raw = localStorage.getItem(RECENT_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentAccount[];
    return Array.isArray(parsed)
      ? parsed.filter((a) => a?.email && a.email !== 'offline@zurea.local')
      : [];
  } catch {
    return [];
  }
}

function writeRecentAccounts(list: RecentAccount[]): void {
  try {
    localStorage.setItem(RECENT_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {
    // ignore
  }
}

function readLocalSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (
      !parsed ||
      !parsed.id ||
      !parsed.email ||
      parsed.id === 'local-offline-user' ||
      parsed.email === 'offline@zurea.local'
    ) {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalSession(user: AuthUser | null): void {
  try {
    if (!user) localStorage.removeItem(LOCAL_SESSION_KEY);
    else localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

function isServerUnavailableError(err: unknown): boolean {
  if (err instanceof NetworkFailure) return true;
  const f = toAppFailure(err);
  if (f.code === 'NETWORK_ERROR' || f.code === 'TIMEOUT') return true;
  if (f.statusCode !== undefined && f.statusCode >= 500) return true;
  return false;
}

export type AuthModalMode = 'login' | 'register' | 'forgot' | 'change-password';
export type AuthModalView = 'auth' | 'server';

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  authLoading: boolean;
  encryptionActive: boolean;
  connectionMode: ConnectionMode;
  isLocalMode: boolean;
  isServerAdmin: boolean;
  serverUrl: string;
  hasConfiguredServer: boolean;
  isFirstRun: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  authModalView: AuthModalView;
  needsOnboardingChoice: boolean;
  completeOnboardingChoice: () => void;
  prefillEmail: string | null;
  recentAccounts: RecentAccount[];
  openAuthModal: (mode?: AuthModalMode, view?: AuthModalView) => void;
  openConnectionModal: (view?: AuthModalView) => void;
  closeAuthModal: () => void;
  clearPrefillEmail: () => void;
  removeRecentAccount: (email: string) => void;
  startLocalMode: () => void;
  updateServerUrl: (url: string | null) => { valid: boolean; normalized: string; error?: string };
  register: (name: string, email: string, password: string, acceptedTerms?: boolean) => Promise<AuthUser>;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  deleteAccount: (currentPassword: string) => Promise<string>;
  switchAccount: (prefillEmail?: string) => Promise<void>;
  refreshSession: () => Promise<string | null>;
  forgotPassword: (email: string) => Promise<{ message: string; devResetCode?: string }>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<string>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [encryptionActive, setEncryptionActive] = useState(false);
  const [connectionMode, setConnectionModeState] = useState<ConnectionMode>(() => getConnectionMode());
  const [serverUrl, setServerUrlState] = useState<string>(() => getSavedServerUrl());
  const [sameOriginHealthy, setSameOriginHealthy] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [authModalView, setAuthModalView] = useState<AuthModalView>('auth');
  const [needsOnboardingChoice, setNeedsOnboardingChoice] = useState(false);
  const [prefillEmail, setPrefillEmail] = useState<string | null>(null);
  const [recentAccounts, setRecentAccounts] = useState<RecentAccount[]>(() => readRecentAccounts());

  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    return subscribeApiConfig(() => {
      setConnectionModeState(getConnectionMode());
      setServerUrlState(getSavedServerUrl());
    });
  }, []);

  const envApiUrl = ((import.meta.env?.VITE_API_URL as string | undefined) || '').trim();
  const hasConfiguredServer = Boolean(serverUrl || envApiUrl || sameOriginHealthy);
  const isFirstRun = !hasExplicitConnectionMode() && !user;
  const isLocalMode = (hasExplicitConnectionMode() && connectionMode === 'local') || Boolean(user?.isLocalOnly);
  const isServerAdmin = Boolean(
    connectionMode === 'server' &&
      !isLocalMode &&
      accessToken &&
      user?.role === 'admin' &&
      user?.status !== 'disabled'
  );

  const rememberAccount = useCallback((u: AuthUser) => {
    const normEmail = u.email.trim().toLowerCase();
    setRecentAccounts((prev) => {
      const next = [
        { email: normEmail, name: u.name },
        ...prev.filter((a) => a.email !== normEmail),
      ].slice(0, 6);
      writeRecentAccounts(next);
      return next;
    });
  }, []);

  const removeRecentAccount = useCallback((email: string) => {
    const norm = email.trim().toLowerCase();
    setRecentAccounts((prev) => {
      const next = prev.filter((a) => a.email !== norm);
      writeRecentAccounts(next);
      return next;
    });
  }, []);

  const clearPrefillEmail = useCallback(() => {
    setPrefillEmail(null);
  }, []);

  const openAuthModal = useCallback(
    (mode: AuthModalMode = 'login', view: AuthModalView = 'auth') => {
      setAuthModalMode(mode);
      setAuthModalView(view);
      setAuthModalOpen(true);
    },
    []
  );

  const openConnectionModal = useCallback((view: AuthModalView = 'server') => {
    setAuthModalMode('login');
    setAuthModalView(view);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const completeOnboardingChoice = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
    } catch {
      // ignore
    }
    setNeedsOnboardingChoice(false);
  }, []);

  const startLocalMode = useCallback(() => {
    setConnectionMode('local');
    setConnectionModeState('local');
    setAccessToken(null);
    setUser(LOCAL_ONLY_USER);
    setAuthModalOpen(false);
    setAuthLoading(false);
    try {
      if (localStorage.getItem(ONBOARDING_DONE_KEY) !== 'true') {
        setNeedsOnboardingChoice(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const updateServerUrl = useCallback((url: string | null) => {
    const res = setApiBaseUrl(url);
    if (res.valid) {
      setServerUrlState(res.normalized);
      setConnectionModeState('server');
      setAuthModalView('auth');
    }
    return res;
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    const explicitMode = hasExplicitConnectionMode();
    const currentMode = getConnectionMode();

    // Only auto-enter Local Mode if the user ALREADY explicitly chose it previously
    if (explicitMode && currentMode === 'local') {
      setAccessToken(null);
      setUser(LOCAL_ONLY_USER);
      return null;
    }

    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const p = (async () => {
      try {
        const savedUrl = getSavedServerUrl();
        const envUrl = ((import.meta.env?.VITE_API_URL as string | undefined) || '').trim();
        const isNativeProto =
          typeof window !== 'undefined' &&
          ['file:', 'tauri:', 'capacitor:', 'ionic:'].includes(window.location?.protocol || '');

        // First-time launch with no explicit mode and no configured server URL:
        if (!explicitMode && !savedUrl && !envUrl) {
          if (isNativeProto) {
            // Native app (Desktop/Android) with no server configured yet:
            // Show the initial Login / Mode Choice screen immediately.
            setSameOriginHealthy(false);
            setAccessToken(null);
            setUser(null);
            return null;
          }
          const healthy = await probeSameOriginApi(2000);
          setSameOriginHealthy(healthy);
          if (!healthy) {
            // Web/PWA without same-origin API: show Login / Mode Choice screen so user can pick Local or Server.
            setAccessToken(null);
            setUser(null);
            return null;
          }
        }

        const storedRefresh = readStoredRefreshToken();
        const res = await httpRequest<AuthResponse>('/auth/refresh', {
          method: 'POST',
          headers: getAuthClientHeaders(),
          body: storedRefresh ? { refreshToken: storedRefresh } : undefined,
          maxRetries: 0,
          timeoutMs: 4000,
        });
        if (!res || !res.accessToken || !res.user?.id) {
          throw new AuthFailure('Invalid refresh response', 'Resposta inválida do servidor.');
        }
        if (res.refreshToken) {
          writeStoredRefreshToken(res.refreshToken);
        }
        setConnectionMode('server');
        setConnectionModeState('server');
        setAccessToken(res.accessToken);
        setUser(res.user);
        writeLocalSession(res.user);
        rememberAccount(res.user);
        return res.accessToken;
      } catch (err) {
        if (isServerUnavailableError(err)) {
          const localUser = readLocalSession();
          if (localUser) {
            setUser(localUser);
            setAccessToken(null);
            return null;
          }
        }
        setAccessToken(null);
        setUser(null);
        return null;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = p;
    return p;
  }, [rememberAccount]);

  // Silent session restore on startup via HttpOnly refresh cookie or verified local session
  useEffect(() => {
    let active = true;
    refreshSession().finally(() => {
      if (active) setAuthLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const activateLocalEncryption = useCallback(async (email: string, password: string) => {
    try {
      const salt = await getOrCreateCryptoSalt(email.toLowerCase());
      await deriveAndActivateSessionKey(password, salt);
      setEncryptionActive(true);
    } catch (err) {
      reportFailure(err, 'AuthContext.activateLocalEncryption', false);
    }
  }, []);

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      acceptedTerms = true
    ): Promise<AuthUser> => {
      const normEmail = email.trim().toLowerCase();
      try {
        const res = await httpRequest<AuthResponse>('/auth/register', {
          method: 'POST',
          headers: getAuthClientHeaders(),
          body: {
            name,
            email: normEmail,
            password,
            acceptedTerms,
            privacyVersion: '2026-01',
          },
          maxRetries: 0,
          timeoutMs: 8000,
        });
        if (!res || !res.accessToken || !res.user?.email) {
          throw new NetworkFailure(
            'Invalid register response',
            'O endereço configurado não respondeu como uma API Zurea válida. Verifique a URL do servidor.'
          );
        }
        if (res.refreshToken) {
          writeStoredRefreshToken(res.refreshToken);
        }
        await activateLocalEncryption(res.user.email, password);
        await upsertLocalAccountVerifier(res.user, password);
        setConnectionMode('server');
        setConnectionModeState('server');
        setAccessToken(res.accessToken);
        setUser(res.user);
        writeLocalSession(res.user);
        rememberAccount(res.user);
        setPrefillEmail(null);
        setAuthModalOpen(false);
        setNeedsOnboardingChoice(true);
        return res.user;
      } catch (err) {
        if (!isServerUnavailableError(err)) throw err;
        throw new NetworkFailure(
          'Server unavailable during register',
          'Não foi possível criar conta: o servidor está desligado ou não respondeu. Ligue o servidor ou clique em "Iniciar Zurea sem uma conta".'
        );
      }
    },
    [activateLocalEncryption, rememberAccount]
  );

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const normEmail = email.trim().toLowerCase();
      try {
        const res = await httpRequest<AuthResponse>('/auth/login', {
          method: 'POST',
          headers: getAuthClientHeaders(),
          body: { email: normEmail, password },
          maxRetries: 0,
          timeoutMs: 8000,
        });
        if (!res || !res.accessToken || !res.user?.email) {
          throw new NetworkFailure(
            'Invalid login response',
            'O endereço configurado não respondeu como uma API Zurea válida. Verifique a URL do servidor.'
          );
        }
        if (res.refreshToken) {
          writeStoredRefreshToken(res.refreshToken);
        }
        await activateLocalEncryption(res.user.email, password);
        await upsertLocalAccountVerifier(res.user, password);
        setConnectionMode('server');
        setConnectionModeState('server');
        setAccessToken(res.accessToken);
        setUser(res.user);
        writeLocalSession(res.user);
        rememberAccount(res.user);
        try {
          localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
        } catch {
          // ignore
        }
        setNeedsOnboardingChoice(false);
        setPrefillEmail(null);
        setAuthModalOpen(false);
        return res.user;
      } catch (err) {
        if (!isServerUnavailableError(err)) throw err;
        // Offline credential verification (ONLY succeeds with valid email + password)
        const accounts = readLocalAccounts();
        const found = accounts.find((a) => a.email === normEmail);
        if (!found) {
          throw new AuthFailure(
            'Local account not found',
            'Não foi possível fazer login: o servidor está desligado ou não respondeu e esta conta ainda não possui login offline salvo neste dispositivo. Ligue o servidor ou clique em "Iniciar Zurea sem uma conta".'
          );
        }
        const okLocal = await verifyLocalPassword(found.salt, password, found.passwordHash);
        if (!okLocal) {
          throw new AuthFailure(
            'Invalid local password',
            'Não foi possível fazer login: o servidor está desligado e a senha não confere com a última senha salva neste dispositivo.'
          );
        }
        // Auto-upgrade legacy sha256 hash to PBKDF2-310k on successful offline login
        if (!found.passwordHash.startsWith(LOCAL_PBKDF2_PREFIX)) {
          await upsertLocalAccountVerifier({ id: found.id, name: found.name, email: found.email }, password);
        }
        const localUser: AuthUser = { id: found.id, name: found.name, email: found.email };
        await activateLocalEncryption(localUser.email, password);
        setAccessToken(null);
        setUser(localUser);
        writeLocalSession(localUser);
        rememberAccount(localUser);
        setPrefillEmail(null);
        setAuthModalOpen(false);
        try {
          const { useWorkspaceSyncStore } = await import('./stores/useWorkspaceSyncStore');
          useWorkspaceSyncStore.setState({
            syncToast:
              'Servidor desligado — você entrou em modo offline local. A sincronização voltará quando o servidor ficar online.',
          });
        } catch {
          // ignore
        }
        return localUser;
      }
    },
    [activateLocalEncryption, rememberAccount]
  );

  const performLogout = useCallback(
    async (nextPrefillEmail?: string) => {
      const wasLocalOnly = Boolean(user?.isLocalOnly);
      if (wasLocalOnly) {
        setConnectionMode('server');
        setConnectionModeState('server');
        setUser(null);
        setAuthModalMode('login');
        setAuthModalView('auth');
        setPrefillEmail(nextPrefillEmail ?? null);
        return;
      }

      const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | void> =>
        Promise.race([p, new Promise<void>((resolve) => setTimeout(resolve, ms))]);

      try {
        // Best-effort final sync capped at 1.5s so logout NEVER hangs when server is off
        if (accessToken) {
          const { useWorkspaceSyncStore } = await import('./stores/useWorkspaceSyncStore');
          await withTimeout(
            useWorkspaceSyncStore.getState().syncNow().catch(() => {}),
            1500
          );
        }
      } catch {
        // ignore
      }

      try {
        const { useVaultStore } = await import('./stores/useVaultStore');
        await withTimeout(useVaultStore.getState().lockVault().catch(() => {}), 1000);
      } catch {
        // ignore
      }

      try {
        const storedRefresh = readStoredRefreshToken();
        writeStoredRefreshToken(null);
        await httpRequest('/auth/logout', {
          method: 'POST',
          body: storedRefresh ? { refreshToken: storedRefresh } : undefined,
          maxRetries: 0,
          timeoutMs: 1500,
        });
      } catch {
        // ignore if offline
      }

      try {
        const { useWorkspaceSyncStore } = await import('./stores/useWorkspaceSyncStore');
        await useWorkspaceSyncStore.getState().resetForLogout();
      } catch {
        // ignore
      }

      clearSessionEncryptionKey();
      writeLocalSession(null);
      setEncryptionActive(false);
      setAccessToken(null);
      setUser(null);
      setAuthModalMode('login');
      setAuthModalView('auth');
      setPrefillEmail(nextPrefillEmail ?? null);
    },
    [accessToken, user?.isLocalOnly]
  );

  const logout = useCallback(async () => {
    await performLogout();
  }, [performLogout]);

  const deleteAccount = useCallback(
    async (currentPassword: string): Promise<string> => {
      const res = await httpRequest<{ ok: boolean; message: string }>('/auth/me', {
        method: 'DELETE',
        body: { currentPassword },
        accessToken,
        onUnauthorized: refreshSession,
        maxRetries: 0,
        timeoutMs: 15000,
      });

      const deletedEmail = user?.email?.trim().toLowerCase();

      try {
        const { useVaultStore } = await import('./stores/useVaultStore');
        await useVaultStore.getState().lockVault().catch(() => {});
      } catch {
        // ignore
      }

      try {
        const { useWorkspaceSyncStore } = await import('./stores/useWorkspaceSyncStore');
        await useWorkspaceSyncStore.getState().resetForLogout();
      } catch {
        // ignore
      }

      if (deletedEmail) {
        const accounts = readLocalAccounts().filter((a) => a.email !== deletedEmail);
        writeLocalAccounts(accounts);
        removeRecentAccount(deletedEmail);
      }

      writeStoredRefreshToken(null);
      clearSessionEncryptionKey();
      writeLocalSession(null);
      setEncryptionActive(false);
      setAccessToken(null);
      setUser(null);
      setAuthModalMode('login');
      setAuthModalView('auth');
      setPrefillEmail(null);

      return res.message || 'Conta e dados excluídos definitivamente.';
    },
    [accessToken, refreshSession, removeRecentAccount, user?.email]
  );

  const switchAccount = useCallback(
    async (targetEmail?: string) => {
      await performLogout(targetEmail ?? '');
    },
    [performLogout]
  );

  const forgotPassword = useCallback(async (email: string) => {
    const normEmail = email.trim().toLowerCase();
    try {
      return await httpRequest<{ ok: boolean; message: string; devResetCode?: string }>(
        '/auth/forgot-password',
        { method: 'POST', body: { email: normEmail }, maxRetries: 0, timeoutMs: 6000 }
      );
    } catch (err) {
      if (!isServerUnavailableError(err)) throw err;
      const code = String(Math.floor(100000 + Math.random() * 900000));
      try {
        const raw = localStorage.getItem(LOCAL_RESET_CODES_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
        map[normEmail] = code;
        localStorage.setItem(LOCAL_RESET_CODES_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
      return {
        message: 'Código de recuperação gerado localmente.',
        devResetCode: code,
      };
    }
  }, []);

  const resetPassword = useCallback(
    async (email: string, code: string, newPassword: string): Promise<string> => {
      const normEmail = email.trim().toLowerCase();
      try {
        const res = await httpRequest<{ ok: boolean; message: string }>('/auth/reset-password', {
          method: 'POST',
          body: { email: normEmail, code, newPassword },
          maxRetries: 0,
          timeoutMs: 6000,
        });
        return res.message;
      } catch (err) {
        if (!isServerUnavailableError(err)) throw err;
        const raw = localStorage.getItem(LOCAL_RESET_CODES_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
        if (!map[normEmail] || map[normEmail] !== code.trim()) {
          throw new AuthFailure('Invalid local reset code', 'Código de recuperação inválido.');
        }
        const accounts = readLocalAccounts();
        const idx = accounts.findIndex((a) => a.email === normEmail);
        if (idx < 0) {
          throw new AuthFailure('Local account not found', 'Conta não encontrada.');
        }
        const salt = generateSecureSaltHex();
        const passwordHash = await hashLocalPassword(salt, newPassword);
        accounts[idx] = { ...accounts[idx], salt, passwordHash };
        writeLocalAccounts(accounts);
        delete map[normEmail];
        localStorage.setItem(LOCAL_RESET_CODES_KEY, JSON.stringify(map));
        return 'Senha redefinida com sucesso! Faça login com a nova senha.';
      }
    },
    []
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<string> => {
      try {
        const res = await httpRequest<{ ok: boolean; message: string }>('/auth/change-password', {
          method: 'POST',
          body: { currentPassword, newPassword },
          accessToken,
          onUnauthorized: refreshSession,
          maxRetries: 0,
          timeoutMs: 6000,
        });
        if (user) {
          await activateLocalEncryption(user.email, newPassword);
          await upsertLocalAccountVerifier(user, newPassword);
        }
        return res.message;
      } catch (err) {
        if (!isServerUnavailableError(err) || !user?.email) throw err;
        const accounts = readLocalAccounts();
        const idx = accounts.findIndex((a) => a.email === user.email.toLowerCase());
        if (idx < 0) throw err;
        const okCur = await verifyLocalPassword(accounts[idx].salt, currentPassword, accounts[idx].passwordHash);
        if (!okCur) {
          throw new AuthFailure('Invalid current password', 'Senha atual incorreta.');
        }
        const salt = generateSecureSaltHex();
        const passwordHash = await hashLocalPassword(salt, newPassword);
        accounts[idx] = { ...accounts[idx], salt, passwordHash };
        writeLocalAccounts(accounts);
        await activateLocalEncryption(user.email, newPassword);
        return 'Senha alterada com sucesso!';
      }
    },
    [accessToken, refreshSession, user, activateLocalEncryption]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      authLoading,
      encryptionActive,
      connectionMode,
      isLocalMode,
      isServerAdmin,
      serverUrl,
      hasConfiguredServer,
      isFirstRun,
      authModalOpen,
      authModalMode,
      authModalView,
      needsOnboardingChoice,
      completeOnboardingChoice,
      prefillEmail,
      recentAccounts,
      openAuthModal,
      openConnectionModal,
      closeAuthModal,
      clearPrefillEmail,
      removeRecentAccount,
      startLocalMode,
      updateServerUrl,
      register,
      login,
      logout,
      deleteAccount,
      switchAccount,
      refreshSession,
      forgotPassword,
      resetPassword,
      changePassword,
    }),
    [
      user,
      accessToken,
      authLoading,
      encryptionActive,
      connectionMode,
      isLocalMode,
      isServerAdmin,
      serverUrl,
      hasConfiguredServer,
      isFirstRun,
      authModalOpen,
      authModalMode,
      authModalView,
      needsOnboardingChoice,
      completeOnboardingChoice,
      prefillEmail,
      recentAccounts,
      openAuthModal,
      openConnectionModal,
      closeAuthModal,
      clearPrefillEmail,
      removeRecentAccount,
      startLocalMode,
      updateServerUrl,
      register,
      login,
      logout,
      deleteAccount,
      switchAccount,
      refreshSession,
      forgotPassword,
      resetPassword,
      changePassword,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
