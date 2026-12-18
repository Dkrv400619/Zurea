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
const LOCAL_RESET_CODES_KEY = 'zurea-local-reset-codes-v1';
const RECENT_ACCOUNTS_KEY = 'zurea-recent-accounts-v1';
const ONBOARDING_DONE_KEY = 'zurea_onboarding_done_v1';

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
  const salt = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const passwordHash = await sha256Hex(`${salt}:${password}`);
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
  serverUrl: string;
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
  register: (name: string, email: string, password: string) => Promise<AuthUser>;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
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

  const isLocalMode = connectionMode === 'local' || Boolean(user?.isLocalOnly);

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
    }
    return res;
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (getConnectionMode() === 'local') {
      setAccessToken(null);
      setUser(LOCAL_ONLY_USER);
      return null;
    }

    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const p = (async () => {
      try {
        // When no explicit mode or custom server URL is configured, silently probe same-origin /api/health
        if (!hasExplicitConnectionMode() && !getSavedServerUrl()) {
          const envUrl = ((import.meta.env?.VITE_API_URL as string | undefined) || '').trim();
          if (!envUrl) {
            const healthy = await probeSameOriginApi(2500);
            if (!healthy) {
              setConnectionMode('local');
              setConnectionModeState('local');
              setAccessToken(null);
              setUser(LOCAL_ONLY_USER);
              return null;
            }
          }
        }

        const res = await httpRequest<AuthResponse>('/auth/refresh', {
          method: 'POST',
          maxRetries: 0,
          timeoutMs: 4000,
        });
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
    async (name: string, email: string, password: string): Promise<AuthUser> => {
      const normEmail = email.trim().toLowerCase();
      try {
        const res = await httpRequest<AuthResponse>('/auth/register', {
          method: 'POST',
          body: { name, email: normEmail, password },
          maxRetries: 0,
          timeoutMs: 6000,
        });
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
        // Offline Local Account Registration (requires full credentials)
        const accounts = readLocalAccounts();
        if (accounts.some((a) => a.email === normEmail)) {
          throw new ConflictFailure(
            'Local account exists',
            'Este e-mail já está cadastrado neste dispositivo.'
          );
        }
        const salt = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const passwordHash = await sha256Hex(`${salt}:${password}`);
        const newAcc: LocalAccountRecord = {
          id: `local-${Date.now().toString(36)}`,
          name: name.trim(),
          email: normEmail,
          salt,
          passwordHash,
          createdAt: new Date().toISOString(),
        };
        writeLocalAccounts([...accounts, newAcc]);
        const localUser: AuthUser = { id: newAcc.id, name: newAcc.name, email: newAcc.email };
        await activateLocalEncryption(localUser.email, password);
        setAccessToken(null);
        setUser(localUser);
        writeLocalSession(localUser);
        rememberAccount(localUser);
        setPrefillEmail(null);
        setAuthModalOpen(false);
        setNeedsOnboardingChoice(true);
        return localUser;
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
          body: { email: normEmail, password },
          maxRetries: 0,
          timeoutMs: 6000,
        });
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
        return res.user;
      } catch (err) {
        if (!isServerUnavailableError(err)) throw err;
        // Offline credential verification (ONLY succeeds with valid email + password)
        const accounts = readLocalAccounts();
        const found = accounts.find((a) => a.email === normEmail);
        if (!found) {
          throw new AuthFailure(
            'Local account not found',
            'Servidor indisponível e esta conta ainda não fez login neste dispositivo.'
          );
        }
        const hash = await sha256Hex(`${found.salt}:${password}`);
        if (hash !== found.passwordHash) {
          throw new AuthFailure('Invalid local password', 'E-mail ou senha incorretos.');
        }
        const localUser: AuthUser = { id: found.id, name: found.name, email: found.email };
        await activateLocalEncryption(localUser.email, password);
        setAccessToken(null);
        setUser(localUser);
        writeLocalSession(localUser);
        rememberAccount(localUser);
        setPrefillEmail(null);
        setAuthModalOpen(false);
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

      try {
        // Best-effort final sync before revoking session so recent edits are saved to server
        if (accessToken) {
          const { useWorkspaceSyncStore } = await import('./stores/useWorkspaceSyncStore');
          await useWorkspaceSyncStore.getState().syncNow().catch(() => {});
        }
      } catch {
        // ignore
      }

      try {
        const { useVaultStore } = await import('./stores/useVaultStore');
        await useVaultStore.getState().lockVault().catch(() => {});
      } catch {
        // ignore
      }

      try {
        await httpRequest('/auth/logout', { method: 'POST', maxRetries: 0, timeoutMs: 3000 });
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
        const salt = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const passwordHash = await sha256Hex(`${salt}:${newPassword}`);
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
        const curHash = await sha256Hex(`${accounts[idx].salt}:${currentPassword}`);
        if (curHash !== accounts[idx].passwordHash) {
          throw new AuthFailure('Invalid current password', 'Senha atual incorreta.');
        }
        const salt = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const passwordHash = await sha256Hex(`${salt}:${newPassword}`);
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
      serverUrl,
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
      serverUrl,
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
