import { create } from 'zustand';
import { AppRoute } from '../../types/workspace';
import {
  extractRouteIds,
  loadLastSession,
  saveLastSession,
} from '../../core/navigation/sessionRestore';
import {
  dismissTopOverlay,
  hasOpenOverlay,
  isOverlayPopInFlight,
} from '../../core/navigation/overlayHistory';
import { registerPendingFlush } from '../../core/storage/flushOnExit';

export type NavTargetKind =
  | 'home'
  | 'document'
  | 'entity'
  | 'database'
  | 'view'
  | 'space'
  | 'graph'
  | 'flashcards'
  | 'whiteboard'
  | 'investigation'
  | 'settings'
  | 'inbox'
  | 'reports'
  | 'tutorial'
  | 'trash'
  | 'templates';

export interface NavTarget {
  kind: NavTargetKind;
  id?: string;
  spaceId?: string;
  parentDocId?: string | null;
  tab?: 'fields' | 'relations' | 'automations' | 'buttons';
}

export interface NavigateOptions {
  openInNewTab?: boolean;
  replaceHistory?: boolean;
}

export interface NavigationTab {
  id: string;
  route: AppRoute;
  pinned: boolean;
  history: AppRoute[];
  historyIndex: number;
}

const NAV_STORAGE_KEY = 'zurea-nav-tabs-v1';
const MAX_HISTORY_ENTRIES = 50;
const MAX_CLOSED_TABS = 10;

let nextNavOpenInNewTab = false;
export function markNextNavigationInNewTab(): void {
  nextNavOpenInNewTab = true;
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      nextNavOpenInNewTab = false;
    }, 50);
  }
}

let tabCounter = 0;
function nextTabId(): string {
  tabCounter += 1;
  return `tab-${Date.now().toString(36)}-${tabCounter}`;
}

export function routeToHash(r: AppRoute): string {
  switch (r.page) {
    case 'space':
      return r.parentDocId
        ? `#/space/${encodeURIComponent(r.id)}/${encodeURIComponent(r.parentDocId)}`
        : `#/space/${encodeURIComponent(r.id)}`;
    case 'document':
      return `#/document/${encodeURIComponent(r.id)}`;
    case 'entity':
      return `#/entity/${encodeURIComponent(r.id)}`;
    case 'view':
      return `#/view/${encodeURIComponent(r.id)}`;
    case 'whiteboard':
      return `#/whiteboard/${encodeURIComponent(r.id)}`;
    case 'database':
      return `#/database/${encodeURIComponent(r.id)}/${r.tab}`;
    default:
      return `#/${r.page}`;
  }
}

export function hashToRoute(hash: string): AppRoute | null {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean) return null;
  const parts = clean.split('/').map((p) => decodeURIComponent(p));
  const [page, id, tab] = parts;
  switch (page) {
    case 'home':
    case 'inbox':
    case 'graph':
    case 'flashcards':
    case 'reports':
    case 'investigation':
    case 'tutorial':
    case 'settings':
    case 'trash':
    case 'templates':
      return { page };
    case 'space':
      return id ? { page: 'space', id, parentDocId: tab || null } : null;
    case 'document':
      return id ? { page: 'document', id } : null;
    case 'entity':
      return id ? { page: 'entity', id } : null;
    case 'view':
      return id ? { page: 'view', id } : null;
    case 'whiteboard':
      return id ? { page: 'whiteboard', id } : null;
    case 'database':
      if (!id) return null;
      return {
        page: 'database',
        id,
        tab:
          tab === 'relations' || tab === 'automations' || tab === 'buttons'
            ? tab
            : 'fields',
      };
    default:
      return null;
  }
}

export function isSameRoute(a: AppRoute | null | undefined, b: AppRoute | null | undefined): boolean {
  if (!a || !b) return false;
  return routeToHash(a) === routeToHash(b);
}

export function navTargetToRoute(target: NavTarget | AppRoute): AppRoute {
  if ('page' in target) return target;
  switch (target.kind) {
    case 'space':
      return target.id || target.spaceId
        ? {
            page: 'space',
            id: (target.id || target.spaceId)!,
            parentDocId: target.parentDocId ?? null,
          }
        : { page: 'home' };
    case 'document':
      return target.id ? { page: 'document', id: target.id } : { page: 'home' };
    case 'entity':
      return target.id ? { page: 'entity', id: target.id } : { page: 'home' };
    case 'view':
      return target.id ? { page: 'view', id: target.id } : { page: 'home' };
    case 'whiteboard':
      return target.id ? { page: 'whiteboard', id: target.id } : { page: 'home' };
    case 'database':
      return target.id
        ? { page: 'database', id: target.id, tab: target.tab ?? 'fields' }
        : { page: 'home' };
    default:
      return { page: target.kind };
  }
}

export function routeToNavTarget(route: AppRoute): NavTarget {
  switch (route.page) {
    case 'space':
      return { kind: 'space', id: route.id, spaceId: route.id, parentDocId: route.parentDocId ?? null };
    case 'document':
      return { kind: 'document', id: route.id };
    case 'entity':
      return { kind: 'entity', id: route.id };
    case 'view':
      return { kind: 'view', id: route.id };
    case 'whiteboard':
      return { kind: 'whiteboard', id: route.id };
    case 'database':
      return { kind: 'database', id: route.id, tab: route.tab };
    default:
      return { kind: route.page };
  }
}

function createTabForRoute(route: AppRoute, pinned = false): NavigationTab {
  return {
    id: nextTabId(),
    route,
    pinned,
    history: [route],
    historyIndex: 0,
  };
}

function sortPinnedFirst(tabs: NavigationTab[]): NavigationTab[] {
  const pinned = tabs.filter((t) => t.pinned);
  const regular = tabs.filter((t) => !t.pinned);
  return [...pinned, ...regular];
}

let browserNavDepth = 0;

function syncWindowHash(route: AppRoute, replace = false): void {
  if (typeof window === 'undefined') return;
  const targetHash = routeToHash(route);
  const currentState =
    window.history.state && typeof window.history.state === 'object'
      ? (window.history.state as { __zureaDepth?: number })
      : {};
  const curDepth = typeof currentState.__zureaDepth === 'number' ? currentState.__zureaDepth : browserNavDepth;

  if (window.location.hash !== targetHash) {
    if (replace) {
      window.history.replaceState({ __zureaDepth: curDepth, __zureaHash: targetHash }, '', targetHash);
    } else {
      browserNavDepth = curDepth + 1;
      window.history.pushState({ __zureaDepth: browserNavDepth, __zureaHash: targetHash }, '', targetHash);
    }
  }
}

interface PersistedNavState {
  tabs: NavigationTab[];
  activeTabId: string;
  closedTabs: AppRoute[];
}

function loadPersistedNav(): {
  route: AppRoute;
  tabs: NavigationTab[];
  activeTabId: string;
  closedTabs: AppRoute[];
} {
  const hashRoute = typeof window !== 'undefined' ? hashToRoute(window.location.hash) : null;
  const fallbackRoute: AppRoute = hashRoute ?? { page: 'document', id: 'doc-getting-started' };

  if (typeof window !== 'undefined') {
    try {
      const savedSession = loadLastSession();
      const raw = localStorage.getItem(NAV_STORAGE_KEY);
      const parsed: Partial<PersistedNavState> | null = raw
        ? (JSON.parse(raw) as Partial<PersistedNavState>)
        : savedSession && savedSession.openTabs.length > 0
          ? {
              tabs: savedSession.openTabs,
              activeTabId: savedSession.activeTabId,
              closedTabs: [],
            }
          : null;
      if (parsed) {
        if (Array.isArray(parsed.tabs) && parsed.tabs.length > 0) {
          const validTabs: NavigationTab[] = parsed.tabs
            .filter((t): t is NavigationTab => Boolean(t && t.id && t.route && t.route.page))
            .map((t) => {
              const hist =
                Array.isArray(t.history) && t.history.length > 0
                  ? t.history.slice(-MAX_HISTORY_ENTRIES)
                  : [t.route];
              const idx = Math.max(0, Math.min(Number(t.historyIndex) || 0, hist.length - 1));
              return {
                id: t.id,
                route: hist[idx] ?? t.route,
                pinned: Boolean(t.pinned),
                history: hist,
                historyIndex: idx,
              };
            });

          if (validTabs.length > 0) {
            const active =
              validTabs.find((t) => t.id === parsed.activeTabId) ?? validTabs[0];
            const closedTabs = Array.isArray(parsed.closedTabs)
              ? parsed.closedTabs.filter((r): r is AppRoute => Boolean(r && r.page)).slice(0, MAX_CLOSED_TABS)
              : [];
            // If URL hash explicitly points to a different route, honor it in the active tab
            if (hashRoute && !isSameRoute(active.route, hashRoute)) {
              const nextHist = [...active.history.slice(0, active.historyIndex + 1), hashRoute].slice(
                -MAX_HISTORY_ENTRIES
              );
              active.route = hashRoute;
              active.history = nextHist;
              active.historyIndex = nextHist.length - 1;
            }
            return {
              route: active.route,
              tabs: sortPinnedFirst(validTabs),
              activeTabId: active.id,
              closedTabs,
            };
          }
        }
      }
    } catch {
      // Ignore corrupt localStorage
    }
  }

  const initialTab = createTabForRoute(fallbackRoute);
  return {
    route: fallbackRoute,
    tabs: [initialTab],
    activeTabId: initialTab.id,
    closedTabs: [],
  };
}

function captureActiveScrollTop(): number {
  if (typeof document === 'undefined') return 0;
  const scroller = document.querySelector('main [class*="overflow-y-auto"]') as HTMLElement | null;
  return scroller ? Math.max(0, Math.round(scroller.scrollTop)) : 0;
}

function persistNav(tabs: NavigationTab[], activeTabId: string, closedTabs: AppRoute[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmedTabs = tabs.map((t) => ({
      ...t,
      history: t.history.slice(-MAX_HISTORY_ENTRIES),
    }));
    const payload: PersistedNavState = {
      tabs: trimmedTabs,
      activeTabId,
      closedTabs: closedTabs.slice(0, MAX_CLOSED_TABS),
    };
    localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(payload));

    const active = trimmedTabs.find((t) => t.id === activeTabId) ?? trimmedTabs[0];
    if (active) {
      const ids = extractRouteIds(active.route);
      saveLastSession({
        activeRoute: active.route,
        ...ids,
        openTabs: trimmedTabs,
        activeTabId: active.id,
        layoutMode: '2-col',
        scrollTop: captureActiveScrollTop(),
        updatedAt: new Date().toISOString(),
      });
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface NavigationStoreState {
  route: AppRoute;
  secondaryRoute: AppRoute | null;
  searchOpen: boolean;
  quickCaptureOpen: boolean;
  historyDrawerOpen: boolean;
  focusMode: boolean;

  // Browser/Obsidian-style tabs & per-tab history (local per device)
  tabs: NavigationTab[];
  activeTabId: string;
  closedTabs: AppRoute[];

  navigateTo: (target: NavTarget | AppRoute, options?: NavigateOptions) => void;
  setRoute: (next: AppRoute, options?: NavigateOptions) => void;
  syncRouteFromHash: () => void;

  goBack: (isValid?: (route: AppRoute) => boolean, parentFallback?: AppRoute | null) => void;
  goForward: (isValid?: (route: AppRoute) => boolean) => void;
  jumpToHistoryIndex: (index: number) => void;

  activateTab: (tabId: string) => void;
  activateTabByNumber: (oneBasedIndex: number) => void;
  openNewTab: (route?: AppRoute) => void;
  closeTab: (tabId: string, options?: { force?: boolean }) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  duplicateTab: (tabId: string) => void;
  togglePinTab: (tabId: string) => void;
  reopenClosedTab: () => void;
  pruneInvalidRoutes: (isValid: (route: AppRoute) => boolean) => void;

  setSecondaryRoute: (next: AppRoute | null) => void;
  openInSplit: (target: AppRoute) => void;
  setSearchOpen: (open: boolean) => void;
  toggleSearchOpen: () => void;
  setQuickCaptureOpen: (open: boolean) => void;
  setHistoryDrawerOpen: (open: boolean) => void;
  toggleQuickCapture: () => void;
  setFocusMode: (open: boolean) => void;
  toggleFocusMode: () => void;
}

const initial = loadPersistedNav();

export const useNavigationStore = create<NavigationStoreState>((set, get) => ({
  route: initial.route,
  secondaryRoute: null,
  searchOpen: false,
  quickCaptureOpen: false,
  historyDrawerOpen: false,
  focusMode: false,

  tabs: initial.tabs,
  activeTabId: initial.activeTabId,
  closedTabs: initial.closedTabs,

  navigateTo: (target, options) => {
    const nextRoute = navTargetToRoute(target);
    const { tabs, activeTabId, closedTabs } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

    const openInNewTabFlag = Boolean(options?.openInNewTab) || nextNavOpenInNewTab;
    nextNavOpenInNewTab = false;

    const shouldOpenNewTab =
      openInNewTabFlag ||
      Boolean(activeTab?.pinned && !isSameRoute(activeTab.route, nextRoute));

    if (shouldOpenNewTab) {
      // If active tab was pinned and an existing unpinned tab already holds nextRoute, switch to it
      if (!openInNewTabFlag) {
        const existing = tabs.find((t) => !t.pinned && isSameRoute(t.route, nextRoute));
        if (existing) {
          set({ route: existing.route, activeTabId: existing.id });
          syncWindowHash(existing.route);
          persistNav(tabs, existing.id, closedTabs);
          return;
        }
      }
      const newTab = createTabForRoute(nextRoute, false);
      const nextTabs = sortPinnedFirst([...tabs, newTab]);
      set({
        route: nextRoute,
        tabs: nextTabs,
        activeTabId: newTab.id,
      });
      syncWindowHash(nextRoute);
      persistNav(nextTabs, newTab.id, closedTabs);
      return;
    }

    if (!activeTab) {
      const fresh = createTabForRoute(nextRoute);
      set({ route: nextRoute, tabs: [fresh], activeTabId: fresh.id });
      syncWindowHash(nextRoute);
      persistNav([fresh], fresh.id, closedTabs);
      return;
    }

    // Ignore duplicate consecutive navigation to the exact same target
    if (isSameRoute(activeTab.route, nextRoute) && !options?.replaceHistory) {
      return;
    }

    let nextHistory: AppRoute[];
    let nextIndex: number;
    if (options?.replaceHistory) {
      nextHistory = [...activeTab.history];
      nextHistory[activeTab.historyIndex] = nextRoute;
      nextIndex = activeTab.historyIndex;
    } else {
      // Truncate forward stack & push new entry (capped at MAX_HISTORY_ENTRIES)
      nextHistory = [...activeTab.history.slice(0, activeTab.historyIndex + 1), nextRoute];
      if (nextHistory.length > MAX_HISTORY_ENTRIES) {
        nextHistory = nextHistory.slice(nextHistory.length - MAX_HISTORY_ENTRIES);
      }
      nextIndex = nextHistory.length - 1;
    }

    const nextTabs = tabs.map((t) =>
      t.id === activeTab.id
        ? { ...t, route: nextRoute, history: nextHistory, historyIndex: nextIndex }
        : t
    );

    set({ route: nextRoute, tabs: nextTabs });
    syncWindowHash(nextRoute, options?.replaceHistory);
    persistNav(nextTabs, activeTab.id, closedTabs);
  },

  setRoute: (next, options) => {
    get().navigateTo(next, options);
  },

  syncRouteFromHash: () => {
    if (typeof window === 'undefined') return;
    if (hasOpenOverlay() || isOverlayPopInFlight()) return;
    const parsed = hashToRoute(window.location.hash);
    if (!parsed) return;
    if (isSameRoute(get().route, parsed)) return;

    const { tabs, activeTabId, closedTabs } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (activeTab) {
      // Match previous entry in tab history (browser Back) without destroying forward stack
      if (
        activeTab.historyIndex > 0 &&
        isSameRoute(activeTab.history[activeTab.historyIndex - 1], parsed)
      ) {
        const nextIdx = activeTab.historyIndex - 1;
        const nextTabs = tabs.map((t) =>
          t.id === activeTab.id ? { ...t, route: parsed, historyIndex: nextIdx } : t
        );
        set({ route: parsed, tabs: nextTabs });
        persistNav(nextTabs, activeTab.id, closedTabs);
        return;
      }
      // Match next entry in tab history (browser Forward)
      if (
        activeTab.historyIndex < activeTab.history.length - 1 &&
        isSameRoute(activeTab.history[activeTab.historyIndex + 1], parsed)
      ) {
        const nextIdx = activeTab.historyIndex + 1;
        const nextTabs = tabs.map((t) =>
          t.id === activeTab.id ? { ...t, route: parsed, historyIndex: nextIdx } : t
        );
        set({ route: parsed, tabs: nextTabs });
        persistNav(nextTabs, activeTab.id, closedTabs);
        return;
      }
    }

    get().navigateTo(parsed, { replaceHistory: true });
  },

  goBack: (isValid, parentFallback) => {
    // If any modal/drawer/sheet is open, Back closes ONLY that element
    if (dismissTopOverlay()) return;

    const { tabs, activeTabId, closedTabs } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);

    if (!activeTab || activeTab.historyIndex <= 0) {
      // Direct link with no prior history -> navigate to logical parent screen
      if (parentFallback) {
        get().navigateTo(parentFallback, { replaceHistory: true });
      }
      return;
    }

    let targetIdx = activeTab.historyIndex - 1;
    while (targetIdx >= 0) {
      const candidate = activeTab.history[targetIdx];
      if (!isValid || isValid(candidate)) {
        const stateDepth =
          typeof window !== 'undefined' &&
          window.history.state &&
          typeof (window.history.state as { __zureaDepth?: number }).__zureaDepth === 'number'
            ? (window.history.state as { __zureaDepth: number }).__zureaDepth
            : 0;

        // If browser history matches a single-step back, use native history.back() so stacks stay synced
        if (targetIdx === activeTab.historyIndex - 1 && stateDepth > 0) {
          window.history.back();
          return;
        }

        const nextTabs = tabs.map((t) =>
          t.id === activeTab.id
            ? { ...t, route: candidate, historyIndex: targetIdx }
            : t
        );
        set({ route: candidate, tabs: nextTabs });
        syncWindowHash(candidate, true);
        persistNav(nextTabs, activeTab.id, closedTabs);
        return;
      }
      targetIdx -= 1;
    }

    if (parentFallback) {
      get().navigateTo(parentFallback, { replaceHistory: true });
    }
  },

  goForward: (isValid) => {
    const { tabs, activeTabId, closedTabs } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;

    let targetIdx = activeTab.historyIndex + 1;
    while (targetIdx < activeTab.history.length) {
      const candidate = activeTab.history[targetIdx];
      if (!isValid || isValid(candidate)) {
        const nextTabs = tabs.map((t) =>
          t.id === activeTab.id
            ? { ...t, route: candidate, historyIndex: targetIdx }
            : t
        );
        set({ route: candidate, tabs: nextTabs });
        syncWindowHash(candidate, true);
        persistNav(nextTabs, activeTab.id, closedTabs);
        return;
      }
      targetIdx += 1;
    }
  },

  jumpToHistoryIndex: (index) => {
    const { tabs, activeTabId, closedTabs } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (!activeTab) return;
    const clamped = Math.max(0, Math.min(index, activeTab.history.length - 1));
    const target = activeTab.history[clamped];
    if (!target) return;
    const nextTabs = tabs.map((t) =>
      t.id === activeTab.id ? { ...t, route: target, historyIndex: clamped } : t
    );
    set({ route: target, tabs: nextTabs });
    syncWindowHash(target, true);
    persistNav(nextTabs, activeTab.id, closedTabs);
  },

  activateTab: (tabId) => {
    const { tabs, closedTabs } = get();
    const target = tabs.find((t) => t.id === tabId);
    if (!target) return;
    set({ activeTabId: target.id, route: target.route });
    syncWindowHash(target.route, true);
    persistNav(tabs, target.id, closedTabs);
  },

  activateTabByNumber: (oneBasedIndex) => {
    const { tabs } = get();
    const idx = oneBasedIndex - 1;
    if (idx < 0 || idx >= tabs.length) return;
    get().activateTab(tabs[idx].id);
  },

  openNewTab: (route = { page: 'home' }) => {
    const { tabs, closedTabs } = get();
    const newTab = createTabForRoute(route, false);
    const nextTabs = sortPinnedFirst([...tabs, newTab]);
    set({ tabs: nextTabs, activeTabId: newTab.id, route: newTab.route });
    syncWindowHash(newTab.route);
    persistNav(nextTabs, newTab.id, closedTabs);
  },

  closeTab: (tabId, options) => {
    const { tabs, activeTabId, closedTabs } = get();
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const target = tabs[idx];
    if (target.pinned && !options?.force) return;

    const nextClosed = [target.route, ...closedTabs].slice(0, MAX_CLOSED_TABS);
    const remaining = tabs.filter((t) => t.id !== tabId);

    if (remaining.length === 0) {
      const homeTab = createTabForRoute({ page: 'home' });
      set({
        tabs: [homeTab],
        activeTabId: homeTab.id,
        route: homeTab.route,
        closedTabs: nextClosed,
      });
      syncWindowHash(homeTab.route, true);
      persistNav([homeTab], homeTab.id, nextClosed);
      return;
    }

    let nextActiveId = activeTabId;
    let nextRoute = get().route;
    if (activeTabId === tabId) {
      const fallback = remaining[Math.min(idx, remaining.length - 1)];
      nextActiveId = fallback.id;
      nextRoute = fallback.route;
      syncWindowHash(nextRoute, true);
    }

    set({
      tabs: remaining,
      activeTabId: nextActiveId,
      route: nextRoute,
      closedTabs: nextClosed,
    });
    persistNav(remaining, nextActiveId, nextClosed);
  },

  closeOtherTabs: (tabId) => {
    const { tabs, closedTabs } = get();
    const keep = tabs.filter((t) => t.id === tabId || t.pinned);
    const removed = tabs.filter((t) => t.id !== tabId && !t.pinned).map((t) => t.route);
    if (keep.length === 0) return;
    const active = keep.find((t) => t.id === tabId) ?? keep[0];
    const nextClosed = [...removed, ...closedTabs].slice(0, MAX_CLOSED_TABS);
    set({
      tabs: keep,
      activeTabId: active.id,
      route: active.route,
      closedTabs: nextClosed,
    });
    syncWindowHash(active.route, true);
    persistNav(keep, active.id, nextClosed);
  },

  closeTabsToRight: (tabId) => {
    const { tabs, activeTabId, closedTabs } = get();
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const keep = tabs.filter((t, i) => i <= idx || t.pinned);
    const removed = tabs.filter((t, i) => i > idx && !t.pinned).map((t) => t.route);
    if (removed.length === 0) return;
    const nextClosed = [...removed, ...closedTabs].slice(0, MAX_CLOSED_TABS);
    const activeStillExists = keep.some((t) => t.id === activeTabId);
    const nextActive = activeStillExists
      ? keep.find((t) => t.id === activeTabId)!
      : keep[keep.length - 1];
    set({
      tabs: keep,
      activeTabId: nextActive.id,
      route: nextActive.route,
      closedTabs: nextClosed,
    });
    syncWindowHash(nextActive.route, true);
    persistNav(keep, nextActive.id, nextClosed);
  },

  duplicateTab: (tabId) => {
    const { tabs, closedTabs } = get();
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const source = tabs[idx];
    const copy: NavigationTab = {
      id: nextTabId(),
      route: source.route,
      pinned: false,
      history: [...source.history],
      historyIndex: source.historyIndex,
    };
    const nextTabs = sortPinnedFirst([...tabs.slice(0, idx + 1), copy, ...tabs.slice(idx + 1)]);
    set({ tabs: nextTabs, activeTabId: copy.id, route: copy.route });
    syncWindowHash(copy.route);
    persistNav(nextTabs, copy.id, closedTabs);
  },

  togglePinTab: (tabId) => {
    const { tabs, activeTabId, closedTabs } = get();
    const nextTabs = sortPinnedFirst(
      tabs.map((t) => (t.id === tabId ? { ...t, pinned: !t.pinned } : t))
    );
    set({ tabs: nextTabs });
    persistNav(nextTabs, activeTabId, closedTabs);
  },

  reopenClosedTab: () => {
    const { tabs, closedTabs } = get();
    if (closedTabs.length === 0) return;
    const [lastRoute, ...rest] = closedTabs;
    const newTab = createTabForRoute(lastRoute, false);
    const nextTabs = sortPinnedFirst([...tabs, newTab]);
    set({
      tabs: nextTabs,
      activeTabId: newTab.id,
      route: newTab.route,
      closedTabs: rest,
    });
    syncWindowHash(newTab.route);
    persistNav(nextTabs, newTab.id, rest);
  },

  pruneInvalidRoutes: (isValid) => {
    const { tabs, activeTabId, closedTabs } = get();
    let changed = false;

    const remaining: NavigationTab[] = [];
    for (const tab of tabs) {
      if (!isValid(tab.route)) {
        changed = true;
        // Close invalid tab automatically
        continue;
      }
      const cleanedHistory = tab.history.filter((r, i) => i === tab.historyIndex || isValid(r));
      if (cleanedHistory.length !== tab.history.length) {
        changed = true;
        const newIdx = Math.max(
          0,
          cleanedHistory.findIndex((r) => isSameRoute(r, tab.route))
        );
        remaining.push({ ...tab, history: cleanedHistory, historyIndex: newIdx });
      } else {
        remaining.push(tab);
      }
    }

    if (!changed) return;

    if (remaining.length === 0) {
      const homeTab = createTabForRoute({ page: 'home' });
      set({ tabs: [homeTab], activeTabId: homeTab.id, route: homeTab.route });
      syncWindowHash(homeTab.route, true);
      persistNav([homeTab], homeTab.id, closedTabs);
      return;
    }

    const active = remaining.find((t) => t.id === activeTabId) ?? remaining[0];
    set({ tabs: remaining, activeTabId: active.id, route: active.route });
    syncWindowHash(active.route, true);
    persistNav(remaining, active.id, closedTabs);
  },

  setSecondaryRoute: (next) => set({ secondaryRoute: next }),

  openInSplit: (target) => set({ secondaryRoute: target }),

  setSearchOpen: (open) => set({ searchOpen: open }),

  toggleSearchOpen: () => set((s) => ({ searchOpen: !s.searchOpen })),

  setQuickCaptureOpen: (open) => set({ quickCaptureOpen: open }),
  setHistoryDrawerOpen: (open) => set({ historyDrawerOpen: open }),

  toggleQuickCapture: () => set((s) => ({ quickCaptureOpen: !s.quickCaptureOpen })),

  setFocusMode: (open) => set({ focusMode: open }),

  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
}));


// Persist exact active route, open tabs, and scrollTop on tab hide / app exit
registerPendingFlush(() => {
  const s = useNavigationStore.getState();
  persistNav(s.tabs, s.activeTabId, s.closedTabs);
});
