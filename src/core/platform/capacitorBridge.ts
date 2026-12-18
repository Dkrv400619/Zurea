import type { SurfaceTheme } from '../../types/workspace';
import { useNavigationStore } from '../../store/stores/useNavigationStore';

let initialized = false;

/**
 * Initializes Android/Capacitor native integrations:
 * 1. Hardware/gesture Back button interception (modals -> internal history -> home -> minimize).
 * 2. Initial StatusBar sync with active theme.
 */
export async function initCapacitorBridge(): Promise<void> {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  try {
    const { App } = await import('@capacitor/app');
    await App.addListener('backButton', async () => {
      // 1. Close open search / quick capture / dialogs / popovers first
      const nav = useNavigationStore.getState();
      if (nav.searchOpen) {
        nav.setSearchOpen(false);
        return;
      }
      if (nav.quickCaptureOpen) {
        nav.setQuickCaptureOpen(false);
        return;
      }

      const openDialog = document.querySelector(
        '[role="dialog"], [aria-modal="true"], [data-zurea-popover="open"]'
      );
      if (openDialog) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }

      // 2. Navigate back inside Zurea's internal navigation history
      const activeTab = nav.tabs.find((t) => t.id === nav.activeTabId);
      if (activeTab && activeTab.historyIndex > 0) {
        nav.goBack();
        return;
      }

      // 3. If not on Home yet, go to Home before minimizing
      if (nav.route.page !== 'home') {
        nav.setRoute({ page: 'home' });
        return;
      }

      // 4. On Home with no history: minimize app instead of hard-crashing
      if (typeof App.minimizeApp === 'function') {
        await App.minimizeApp();
      } else {
        await App.exitApp();
      }
    });
  } catch {
    // Ignore if @capacitor/app plugin is unavailable
  }
}

/**
 * Synchronizes Android StatusBar color and icon contrast with Zurea's 4 themes:
 * - `pure`, `warm-paper`: dark icons on light background (`Style.Light`)
 * - `graphite`, `amoled`: light icons on dark background (`Style.Dark`)
 */
export async function syncCapacitorStatusBar(
  theme: SurfaceTheme,
  themeColor: string
): Promise<void> {
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    const isDark = theme === 'graphite' || theme === 'amoled';
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    if (themeColor && /^#[0-9a-f]{6}$/i.test(themeColor)) {
      await StatusBar.setBackgroundColor({ color: themeColor });
    }
  } catch {
    // Ignore on platforms where StatusBar plugin is unavailable
  }
}
