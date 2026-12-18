import { create } from 'zustand';
import { AppFailure, toAppFailure } from '../errors/AppFailure';
import {
  getApiBaseUrl,
  getConnectionMode,
  getServerDisplayHost,
  subscribeApiConfig,
} from '../config/apiConfig';

export type ServerConnectionStatus =
  | 'online'
  | 'timeout'
  | 'unreachable'
  | 'browser-offline'
  | 'checking';

export interface ServerStatusState {
  status: ServerConnectionStatus;
  serverHost: string;
  lastError: string | null;
  lastCheckedAt: number | null;
  consecutiveFailures: number;
  dismissedBanner: boolean;
  reconnectedToast: boolean;

  reportServerSuccess: () => void;
  reportServerFailure: (err: unknown) => void;
  setBrowserOffline: (offline: boolean) => void;
  dismissBanner: () => void;
  clearReconnectedToast: () => void;
  checkServerHealth: () => Promise<boolean>;
}

function detectServerHost(): string {
  return getServerDisplayHost();
}

function classifyFailure(err: unknown): {
  status: 'timeout' | 'unreachable' | 'browser-offline';
  message: string;
} {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'browser-offline',
      message: 'Sem conexão com a internet. O Zurea continua funcionando localmente.',
    };
  }
  const f: AppFailure = toAppFailure(err);
  const tech = (f.technicalMessage || '').toLowerCase();
  if (
    f.code === 'TIMEOUT' ||
    f.statusCode === 408 ||
    f.statusCode === 504 ||
    tech.includes('abort') ||
    tech.includes('timed out') ||
    tech.includes('timeout')
  ) {
    return {
      status: 'timeout',
      message:
        'O servidor demorou muito para responder (ERR_CONNECTION_TIMED_OUT). Verifique sua conexão ou o Tailscale.',
    };
  }
  return {
    status: 'unreachable',
    message:
      'Não foi possível alcançar o servidor no momento. Suas alterações continuam salvas localmente.',
  };
}

export const useServerStatusStore = create<ServerStatusState>((set, get) => ({
  status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'browser-offline' : 'online',
  serverHost: detectServerHost(),
  lastError: null,
  lastCheckedAt: null,
  consecutiveFailures: 0,
  dismissedBanner: false,
  reconnectedToast: false,

  reportServerSuccess: () => {
    const prev = get().status;
    const wasOffline = prev === 'timeout' || prev === 'unreachable' || prev === 'browser-offline';
    set({
      status: 'online',
      lastError: null,
      lastCheckedAt: Date.now(),
      consecutiveFailures: 0,
      dismissedBanner: false,
      reconnectedToast: wasOffline ? true : get().reconnectedToast,
    });
    if (wasOffline && typeof window !== 'undefined') {
      window.setTimeout(() => {
        useServerStatusStore.getState().clearReconnectedToast();
      }, 3500);
    }
  },

  reportServerFailure: (err) => {
    const { status, message } = classifyFailure(err);
    set((s) => ({
      status,
      lastError: message,
      lastCheckedAt: Date.now(),
      consecutiveFailures: s.consecutiveFailures + 1,
      // Re-show banner if previously online and now went offline
      dismissedBanner: s.status === 'online' ? false : s.dismissedBanner,
    }));
  },

  setBrowserOffline: (offline) => {
    if (offline) {
      set({
        status: 'browser-offline',
        lastError: 'Sem conexão com a internet. O Zurea continua funcionando localmente.',
        lastCheckedAt: Date.now(),
        dismissedBanner: false,
      });
    } else {
      // Trigger health check when browser reports back online
      get().checkServerHealth().catch(() => {});
    }
  },

  dismissBanner: () => set({ dismissedBanner: true }),

  clearReconnectedToast: () => set({ reconnectedToast: false }),

  checkServerHealth: async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      set({
        status: 'browser-offline',
        lastError: 'Sem conexão com a internet no dispositivo.',
        lastCheckedAt: Date.now(),
      });
      return false;
    }

    const prevStatus = get().status;
    set({ status: 'checking' });

    const apiBase = getApiBaseUrl();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(`${apiBase}/health`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const wasOffline =
          prevStatus === 'timeout' || prevStatus === 'unreachable' || prevStatus === 'browser-offline';
        set({
          status: 'online',
          lastError: null,
          lastCheckedAt: Date.now(),
          consecutiveFailures: 0,
          dismissedBanner: false,
          reconnectedToast: wasOffline,
        });
        if (wasOffline && typeof window !== 'undefined') {
          window.setTimeout(() => {
            useServerStatusStore.getState().clearReconnectedToast();
          }, 3500);
        }
        return true;
      }
      get().reportServerFailure(new Error(`HTTP ${res.status} on /api/health`));
      return false;
    } catch (err) {
      window.clearTimeout(timer);
      get().reportServerFailure(err);
      return false;
    }
  },
}));

// Keep serverHost synchronized when user changes server URL or connection mode
subscribeApiConfig(() => {
  const mode = getConnectionMode();
  useServerStatusStore.setState({
    serverHost: getServerDisplayHost(),
    ...(mode === 'local' ? { status: 'online', lastError: null, dismissedBanner: true } : {}),
  });
});
