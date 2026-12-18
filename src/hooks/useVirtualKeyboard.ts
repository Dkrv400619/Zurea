import { useEffect, useState } from 'react';

export interface VirtualKeyboardState {
  isMobile: boolean;
  isKeyboardOpen: boolean;
  keyboardHeight: number;
}

function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  return Boolean(
    w.Capacitor?.isNativePlatform?.() ||
      window.location?.protocol === 'capacitor:' ||
      window.location?.protocol === 'ionic:'
  );
}

/**
 * Tracks mobile viewport (<768px) and virtual keyboard height/visibility
 * using both `window.visualViewport` (PWA/Web) and `@capacitor/keyboard` (Android APK).
 */
export function useVirtualKeyboard(): VirtualKeyboardState {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener?.('change', update);
    return () => mql.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (!isMobile || typeof window === 'undefined') {
      setKeyboardHeight(0);
      return;
    }

    let nativeHeight = 0;
    let viewportHeight = 0;
    const sync = () => {
      const next = Math.max(nativeHeight, viewportHeight);
      setKeyboardHeight(next > 60 ? next : 0);
    };

    const vv = window.visualViewport;
    const updateViewport = () => {
      if (!vv) {
        viewportHeight = 0;
        sync();
        return;
      }
      const diff = Math.round(window.innerHeight - (vv.height + vv.offsetTop));
      viewportHeight = diff > 60 ? diff : 0;
      sync();
    };

    updateViewport();
    vv?.addEventListener('resize', updateViewport);
    vv?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    let disposed = false;
    const handles: Array<{ remove: () => Promise<void> | void }> = [];

    if (isCapacitorNative()) {
      void import('@capacitor/keyboard')
        .then(async ({ Keyboard }) => {
          if (disposed) return;
          const h1 = await Keyboard.addListener('keyboardWillShow', (info) => {
            nativeHeight = Math.max(0, Math.round(info?.keyboardHeight ?? 0));
            sync();
          });
          const h2 = await Keyboard.addListener('keyboardDidShow', (info) => {
            nativeHeight = Math.max(0, Math.round(info?.keyboardHeight ?? 0));
            sync();
          });
          const h3 = await Keyboard.addListener('keyboardWillHide', () => {
            nativeHeight = 0;
            sync();
          });
          const h4 = await Keyboard.addListener('keyboardDidHide', () => {
            nativeHeight = 0;
            sync();
          });
          if (disposed) {
            void h1.remove();
            void h2.remove();
            void h3.remove();
            void h4.remove();
          } else {
            handles.push(h1, h2, h3, h4);
          }
        })
        .catch(() => {});
    }

    return () => {
      disposed = true;
      vv?.removeEventListener('resize', updateViewport);
      vv?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
      for (const h of handles) {
        try {
          void h.remove();
        } catch {
          // ignore
        }
      }
    };
  }, [isMobile]);

  return {
    isMobile,
    isKeyboardOpen: keyboardHeight > 60,
    keyboardHeight,
  };
}

export async function hideVirtualKeyboard(): Promise<void> {
  if (typeof document !== 'undefined') {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') {
      active.blur();
    }
  }
  if (isCapacitorNative()) {
    try {
      const { Keyboard } = await import('@capacitor/keyboard');
      await Keyboard.hide();
    } catch {
      // ignore
    }
  }
}
