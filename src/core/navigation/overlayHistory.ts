import { useEffect, useRef } from 'react';

interface OverlayEntry {
  id: string;
  close: () => void;
}

const overlayStack: OverlayEntry[] = [];
let overlayCounter = 0;
let suppressPopCount = 0;
let listenerInstalled = false;

function ensureOverlayListener(): void {
  if (listenerInstalled || typeof window === 'undefined') return;
  listenerInstalled = true;
  // Capture phase so overlay dismissal runs BEFORE route hash/popstate sync
  window.addEventListener(
    'popstate',
    () => {
      if (suppressPopCount > 0) {
        suppressPopCount -= 1;
        return;
      }
      if (overlayStack.length > 0) {
        const top = overlayStack.pop()!;
        top.close();
      }
    },
    true
  );
}

/**
 * Returns true if an overlay is currently open (and closes the top-most one).
 * Used by both UI Back buttons and Android hardware back handlers.
 */
export function dismissTopOverlay(): boolean {
  if (overlayStack.length === 0) return false;
  const top = overlayStack.pop()!;
  top.close();
  if (
    typeof window !== 'undefined' &&
    window.history.state &&
    typeof window.history.state === 'object' &&
    '__zureaOverlayId' in window.history.state
  ) {
    suppressPopCount += 1;
    window.history.back();
  }
  return true;
}

export function hasOpenOverlay(): boolean {
  return overlayStack.length > 0;
}

export function isOverlayPopInFlight(): boolean {
  return suppressPopCount > 0;
}

/**
 * Registers a modal, drawer, bottom sheet, or popover in the browser history stack
 * so pressing Back (browser, Android button, or swipe gesture) closes ONLY this overlay
 * instead of navigating away from the current screen.
 */
export function useOverlayBackHandler(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    ensureOverlayListener();

    const id = `ov-${++overlayCounter}`;
    const entry: OverlayEntry = {
      id,
      close: () => onCloseRef.current(),
    };
    overlayStack.push(entry);

    const prevState =
      window.history.state && typeof window.history.state === 'object'
        ? window.history.state
        : {};
    try {
      window.history.pushState(
        { ...prevState, __zureaOverlayId: id },
        '',
        window.location.href
      );
    } catch {
      // Ignore restricted history contexts
    }

    return () => {
      const idx = overlayStack.findIndex((e) => e.id === id);
      if (idx !== -1) {
        // Closed programmatically (X button, backdrop, Escape) — pop our synthetic state
        overlayStack.splice(idx, 1);
        const curState = window.history.state as { __zureaOverlayId?: string } | null;
        if (curState?.__zureaOverlayId === id) {
          suppressPopCount += 1;
          try {
            window.history.back();
          } catch {
            suppressPopCount = Math.max(0, suppressPopCount - 1);
          }
        }
      }
    };
  }, [isOpen]);
}
