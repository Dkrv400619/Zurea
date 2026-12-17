import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { httpRequest } from '../core/http/httpClient';
import { AuthFailure, ConflictFailure, NetworkFailure, toAppFailure } from '../core/errors/AppFailure';
import { reportFailure } from '../core/errors/globalErrorHandler';
import {
  clearSessionEncryptionKey,
  deriveAndActivateSessionKey,
} from '../core/security/crypto';
import { getOrCreateCryptoSalt } from './db';

export interface AuthUser {
  id: string;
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

async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Simple fallback if crypto.subtle unavailable on insecure HTTP LAN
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

function readLocalSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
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

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  authLoading: boolean;
  encryptionActive: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register' | 'forgot' | 'change-password';
  openAuthModal: (mode?: 'login' | 'register' | 'forgot' | 'change-password') => void;
  closeAuthModal: () => void;
  register: (name: string, email: string, password: string) => Promise<AuthUser>;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  continueOffline: () => void;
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
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'forgot' | 'change-password'>('login');

  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);

  const openAuthModal = useCallback(
    (mode: 'login' | 'register' | 'forgot' | 'change-password' = 'login') => {
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const p = (async () => {
      try {
        const res = await httpRequest<AuthResponse>('/auth/refresh', {
          method: 'POST',
          maxRetries: 0,
          timeoutMs: 4000,
        });
        setAccessToken(res.accessToken);
        setUser(res.user);
        writeLocalSession(res.user);
        return res.accessToken;
      } catch (err) {
        // If backend is unreachable, restore persisted local session if available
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
  }, []);

  // Silent session restore on startup via HttpOnly refresh cookie or local session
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
        setAccessToken(res.accessToken);
        setUser(res.user);
        writeLocalSession(res.user);
        setAuthModalOpen(false);
        return res.user;
      } catch (err) {
        if (!isServerUnavailableError(err)) throw err;
        // Offline / Local Account Fallback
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
        setAuthModalOpen(false);
        return localUser;
      }
    },
    [activateLocalEncryption]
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
        setAccessToken(res.accessToken);
        setUser(res.user);
        writeLocalSession(res.user);
        setAuthModalOpen(false);
        return res.user;
      } catch (err) {
        if (!isServerUnavailableError(err)) throw err;
        // Offline / Local Account Fallback
        const accounts = readLocalAccounts();
        const found = accounts.find((a) => a.email === normEmail);
        if (!found) {
          throw new AuthFailure(
            'Local account not found',
            'Conta não encontrada neste dispositivo. Clique em "Criar conta" para se cadastrar.'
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
        setAuthModalOpen(false);
        return localUser;
      }
    },
    [activateLocalEncryption]
  );

  const logout = useCallback(async () => {
    try {
      await httpRequest('/auth/logout', { method: 'POST', maxRetries: 0, timeoutMs: 3000 });
    } catch {
      // ignore if offline
    } finally {
      clearSessionEncryptionKey();
      writeLocalSession(null);
      setEncryptionActive(false);
      setAccessToken(null);
      setUser(null);
    }
  }, []);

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
        if (user?.email) {
          await activateLocalEncryption(user.email, newPassword);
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
    [accessToken, refreshSession, user?.email, activateLocalEncryption]
  );

  const continueOffline = useCallback(() => {
    const existing = readLocalSession();
    const offlineUser: AuthUser = existing ?? {
      id: 'local-offline-user',
      name: 'Modo Offline',
      email: 'offline@zurea.local',
    };
    writeLocalSession(offlineUser);
    setUser(offlineUser);
    setAccessToken(null);
    setAuthModalOpen(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      authLoading,
      encryptionActive,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      register,
      login,
      logout,
      refreshSession,
      continueOffline,
      forgotPassword,
      resetPassword,
      changePassword,
    }),
    [
      user,
      accessToken,
      authLoading,
      encryptionActive,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      register,
      login,
      logout,
      refreshSession,
      continueOffline,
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
