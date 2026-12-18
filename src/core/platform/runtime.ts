export type PlatformRuntimeEnv = 'tauri-desktop' | 'mobile-capacitor' | 'web-pwa';

export interface PlatformRuntimeInfo {
  env: PlatformRuntimeEnv;
  label: string;
  dataLocationLabel: string;
  canOpenNativeFolder: boolean;
}

interface TauriWindowLike {
  __TAURI__?: {
    core?: { invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> };
    path?: { appDataDir?: () => Promise<string> };
    opener?: { openPath?: (path: string) => Promise<void>; openUrl?: (url: string) => Promise<void> };
  };
  __TAURI_INTERNALS__?: unknown;
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
}

export function detectPlatformRuntime(): PlatformRuntimeEnv {
  if (typeof window === 'undefined') return 'web-pwa';
  const w = window as unknown as TauriWindowLike;
  if (
    w.__TAURI__ ||
    w.__TAURI_INTERNALS__ ||
    window.location?.protocol === 'tauri:' ||
    window.location?.hostname === 'tauri.localhost'
  ) {
    return 'tauri-desktop';
  }
  if (
    w.Capacitor?.isNativePlatform?.() ||
    window.location?.protocol === 'capacitor:' ||
    window.location?.protocol === 'ionic:'
  ) {
    return 'mobile-capacitor';
  }
  return 'web-pwa';
}

export async function getPlatformRuntimeInfo(): Promise<PlatformRuntimeInfo> {
  const env = detectPlatformRuntime();
  const origin = typeof window !== 'undefined' ? window.location?.origin || 'local' : 'local';

  if (env === 'tauri-desktop') {
    let dataDir = 'Diretório de dados do Zurea (Desktop)';
    try {
      const pathMod = await import('@tauri-apps/api/path');
      if (typeof pathMod.appDataDir === 'function') {
        dataDir = await pathMod.appDataDir();
      }
    } catch {
      const w = window as unknown as TauriWindowLike;
      try {
        if (w.__TAURI__?.path?.appDataDir) {
          dataDir = await w.__TAURI__.path.appDataDir();
        }
      } catch {
        // keep fallback label
      }
    }
    return {
      env,
      label: 'Desktop (Tauri)',
      dataLocationLabel: dataDir,
      canOpenNativeFolder: true,
    };
  }

  if (env === 'mobile-capacitor') {
    return {
      env,
      label: 'Android (Capacitor)',
      dataLocationLabel: `Armazenamento privado do app · ${origin}`,
      canOpenNativeFolder: false,
    };
  }

  return {
    env,
    label: 'Web / PWA',
    dataLocationLabel: `IndexedDB · ${origin}`,
    canOpenNativeFolder: false,
  };
}

export async function openNativeDataLocation(targetPath: string): Promise<boolean> {
  if (typeof window === 'undefined' || detectPlatformRuntime() !== 'tauri-desktop') return false;
  try {
    const opener = await import('@tauri-apps/plugin-opener');
    if (typeof opener.openPath === 'function') {
      await opener.openPath(targetPath);
      return true;
    }
  } catch {
    // fallback below
  }
  const w = window as unknown as TauriWindowLike;
  try {
    if (w.__TAURI__?.opener?.openPath) {
      await w.__TAURI__.opener.openPath(targetPath);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function openExternalUrl(url: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (detectPlatformRuntime() === 'tauri-desktop') {
    try {
      const opener = await import('@tauri-apps/plugin-opener');
      if (typeof opener.openUrl === 'function') {
        await opener.openUrl(url);
        return true;
      }
    } catch {
      // fallback to window.open
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

let shellListenersInstalled = false;

/**
 * Installs runtime-specific native shell behaviors once at startup:
 * - Tauri Desktop: routes external links (`target="_blank"` or external http/https) to OS browser via `openUrl`.
 * - Capacitor Android: initializes hardware back button & status bar bridge.
 */
export function initNativeShellIntegrations(): void {
  if (shellListenersInstalled || typeof window === 'undefined') return;
  shellListenersInstalled = true;

  const env = detectPlatformRuntime();

  if (env === 'tauri-desktop') {
    document.addEventListener(
      'click',
      (e) => {
        const target = e.target as HTMLElement | null;
        const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
        if (!anchor) return;
        const href = anchor.getAttribute('href') || '';
        if (!/^https?:\/\//i.test(href)) return;
        const isExternal =
          anchor.target === '_blank' ||
          (() => {
            try {
              return new URL(href).origin !== window.location.origin;
            } catch {
              return false;
            }
          })();
        if (isExternal) {
          e.preventDefault();
          void openExternalUrl(href);
        }
      },
      { capture: true }
    );
  } else if (env === 'mobile-capacitor') {
    void import('./capacitorBridge').then((m) => m.initCapacitorBridge()).catch(() => {});
  }
}
