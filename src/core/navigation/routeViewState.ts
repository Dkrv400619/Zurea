import { useCallback, useEffect, useState } from 'react';

const MAX_ROUTE_ENTRIES = 60;
const scrollPositions = new Map<string, number>();
const viewStates = new Map<string, Record<string, unknown>>();

function pruneMap<T>(map: Map<string, T>): void {
  while (map.size > MAX_ROUTE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
    else break;
  }
}

export function saveRouteScroll(routeKey: string, scrollTop: number): void {
  scrollPositions.set(routeKey, Math.max(0, Math.round(scrollTop)));
  pruneMap(scrollPositions);
}

export function getRouteScroll(routeKey: string): number {
  return scrollPositions.get(routeKey) ?? 0;
}

export function setRouteStateValue(routeKey: string, field: string, value: unknown): void {
  const bag = viewStates.get(routeKey) ?? {};
  bag[field] = value;
  viewStates.set(routeKey, bag);
  pruneMap(viewStates);
}

export function getRouteStateValue<T>(routeKey: string, field: string, fallback: T): T {
  const bag = viewStates.get(routeKey);
  if (!bag || !(field in bag)) return fallback;
  return bag[field] as T;
}

export function clearRouteStateValue(routeKey: string, field: string): void {
  const bag = viewStates.get(routeKey);
  if (bag && field in bag) {
    delete bag[field];
  }
}

/**
 * Preserves a piece of UI state (search query, filter, active tab, unsent draft)
 * across route transitions so navigating Back restores the exact screen state.
 */
export function useRouteViewState<T>(
  routeKey: string,
  field: string,
  initialValue: T
): [T, (next: T | ((prev: T) => T)) => void, () => void] {
  const [value, setValue] = useState<T>(() => getRouteStateValue(routeKey, field, initialValue));

  useEffect(() => {
    setValue(getRouteStateValue(routeKey, field, initialValue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, field]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        setRouteStateValue(routeKey, field, resolved);
        return resolved;
      });
    },
    [routeKey, field]
  );

  const clear = useCallback(() => {
    clearRouteStateValue(routeKey, field);
    setValue(initialValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, field]);

  return [value, update, clear];
}

/**
 * Automatically saves and restores scrollTop for a scrollable container tied to a routeKey.
 */
export function useRouteScrollRestoration(
  ref: React.RefObject<HTMLElement | null>,
  routeKey: string
): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const saved = getRouteScroll(routeKey);
    if (saved > 0) {
      requestAnimationFrame(() => {
        if (ref.current) ref.current.scrollTop = saved;
      });
    }

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (ref.current) {
          saveRouteScroll(routeKey, ref.current.scrollTop);
        }
      });
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (el) saveRouteScroll(routeKey, el.scrollTop);
      el.removeEventListener('scroll', onScroll);
    };
  }, [ref, routeKey]);
}
