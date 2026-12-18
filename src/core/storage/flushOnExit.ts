import { detectPlatformRuntime } from '../platform/runtime';

export type FlushCallback = () => void | Promise<void>;

const flushCallbacks = new Set<FlushCallback>();
let listenersInstalled = false;
let flushInProgress: Promise<void> | null = null;

/**
 * Registers a synchronous or asynchronous flush callback to run before
 * tab hide, page unload, or Tauri desktop window close.
 */
export function registerPendingFlush(fn: FlushCallback): () => void {
  flushCallbacks.add(fn);
  return () => {
    flushCallbacks.delete(fn);
  };
}

/**
 * Executes all registered flush callbacks safely with a timeout guard
 * so closing the window never hangs.
 */
export async function runPendingFlushes(timeoutMs = 2500): Promise<void> {
  if (flushInProgress) return flushInProgress;

  const runAll = Promise.allSettled(
    Array.from(flushCallbacks).map((fn) => {
      try {
        return Promise.resolve(fn());
      } catch {
        return Promise.resolve();
      }
    })
  ).then(() => undefined);

  const guard = new Promise<void>((resolve) => {
    setTimeout(resolve, timeoutMs);
  });

  flushInProgress = Promise.race([runAll, guard]).finally(() => {
    flushInProgress = null;
  });

  return flushInProgress;
}

export function installFlushOnExitListeners(): void {
  if (listenersInstalled || typeof window === 'undefined') return;
  listenersInstalled = true;

  const triggerFlush = () => {
    void runPendingFlushes();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      triggerFlush();
    }
  });

  window.addEventListener('pagehide', triggerFlush);
  window.addEventListener('beforeunload', triggerFlush);

  // Tauri Desktop: flush pending edits before allowing the native window to close
  if (detectPlatformRuntime() === 'tauri-desktop') {
    void import('@tauri-apps/api/window')
      .then(async ({ getCurrentWindow }) => {
        const appWindow = getCurrentWindow();
        let closingConfirmed = false;
        await appWindow.onCloseRequested(async (event) => {
          if (closingConfirmed) return;
          event.preventDefault();
          closingConfirmed = true;
          try {
            await runPendingFlushes(2500);
          } catch {
            // Never block closing on flush failure
          }
          try {
            await appWindow.destroy();
          } catch {
            await appWindow.close().catch(() => {});
          }
        });
      })
      .catch(() => {
        // Ignore if window API is unavailable
      });
  }
}
