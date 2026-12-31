import { useCallback, useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

const INSTALL_DISMISSED_KEY = 'zurea-pwa-install-dismissed-v1';

// Module-level store so `beforeinstallprompt` captured at app boot stays available to any screen
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();

function notifyInstallListeners(): void {
  for (const listener of installListeners) {
    listener();
  }
}

function detectInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone
  );
  const isNative =
    '__TAURI_INTERNALS__' in window ||
    'Capacitor' in window ||
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'ionic:' ||
    window.location.protocol === 'tauri:';
  return standaloneMedia || iosStandalone || isNative;
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIos && isSafari;
}

function readInstallDismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    notifyInstallListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyInstallListeners();
  });
}

export interface UsePwaResult {
  canInstall: boolean;
  isIosSafari: boolean;
  isInstalled: boolean;
  isOffline: boolean;
  installDismissed: boolean;
  dismissInstallPrompt: () => void;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  needRefresh: boolean;
  updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
  dismissRefresh: () => void;
}

export function usePwa(): UsePwaResult {
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectInstalled());
  const [isIosSafari] = useState<boolean>(() => detectIosSafari());
  const [hasPrompt, setHasPrompt] = useState<boolean>(() => Boolean(deferredInstallPrompt));
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => readInstallDismissed());
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // Silent fallback if SW registration is unavailable (e.g. insecure LAN HTTP)
    },
  });

  useEffect(() => {
    const syncState = () => {
      setHasPrompt(Boolean(deferredInstallPrompt));
      setIsInstalled(detectInstalled());
    };

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);

    installListeners.add(syncState);
    syncState();

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const mql =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    mql?.addEventListener?.('change', syncState);

    return () => {
      installListeners.delete(syncState);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      mql?.removeEventListener?.('change', syncState);
    };
  }, []);

  const dismissInstallPrompt = useCallback(() => {
    setInstallDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredInstallPrompt) return 'unavailable';
    const promptEvent = deferredInstallPrompt;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      deferredInstallPrompt = null;
      notifyInstallListeners();
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  const dismissRefresh = useCallback(() => {
    setNeedRefresh(false);
  }, [setNeedRefresh]);

  return {
    canInstall: hasPrompt && !isInstalled,
    isIosSafari: isIosSafari && !isInstalled,
    isInstalled,
    isOffline,
    installDismissed,
    dismissInstallPrompt,
    promptInstall,
    needRefresh,
    updateServiceWorker,
    dismissRefresh,
  };
}
