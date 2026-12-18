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
    opener?: { openPath?: (path: string) => Promise<void> };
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
  if (w.__TAURI__ || w.__TAURI_INTERNALS__ || window.location?.protocol === 'tauri:') {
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
    const w = window as unknown as TauriWindowLike;
    let dataDir = 'Diretório de dados do Zurea (Desktop)';
    try {
      if (w.__TAURI__?.path?.appDataDir) {
        dataDir = await w.__TAURI__.path.appDataDir();
      } else if (w.__TAURI__?.core?.invoke) {
        const res = await w.__TAURI__.core.invoke('get_data_dir').catch(() => null);
        if (typeof res === 'string' && res.trim()) dataDir = res;
      }
    } catch {
      // fallback label
    }
    return {
      env,
      label: 'Desktop (Tauri)',
      dataLocationLabel: dataDir,
      canOpenNativeFolder: Boolean(w.__TAURI__?.opener?.openPath || w.__TAURI__?.core?.invoke),
    };
  }

  if (env === 'mobile-capacitor') {
    return {
      env,
      label: 'Aplicativo Mobile',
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
  if (typeof window === 'undefined') return false;
  const w = window as unknown as TauriWindowLike;
  try {
    if (w.__TAURI__?.opener?.openPath) {
      await w.__TAURI__.opener.openPath(targetPath);
      return true;
    }
    if (w.__TAURI__?.core?.invoke) {
      await w.__TAURI__.core.invoke('open_data_dir', { path: targetPath });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
