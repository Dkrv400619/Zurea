import type { AppRoute } from '../../types/workspace';

export const LAST_SESSION_STORAGE_KEY = 'zurea_last_session_v1';

export interface SessionTabSnapshot {
  id: string;
  route: AppRoute;
  pinned: boolean;
  history: AppRoute[];
  historyIndex: number;
}

export interface PersistedSessionSnapshot {
  activeRoute: AppRoute;
  activeDocumentId: string | null;
  activeDatabaseId: string | null;
  activeDatabaseViewId: string | null;
  openTabs: SessionTabSnapshot[];
  activeTabId: string;
  layoutMode: '2-col' | '3-col';
  scrollTop: number;
  updatedAt: string;
}

export interface InitialSidebarExpansionState {
  expandedSpaces: Record<string, boolean>;
  expandedDbs: Record<string, boolean>;
  expandedDocs: Record<string, boolean>;
  hiddenDrawerOpen: boolean;
}

/**
 * Always returns a 100% collapsed sidebar tree state on app boot.
 * Spaces, sub-spaces, databases, and subpages start closed even when
 * a document from one of those spaces is restored in the editor.
 */
export function getInitialSidebarExpansionState(): InitialSidebarExpansionState {
  return {
    expandedSpaces: {},
    expandedDbs: {},
    expandedDocs: {},
    hiddenDrawerOpen: false,
  };
}

export function extractRouteIds(route: AppRoute): {
  activeDocumentId: string | null;
  activeDatabaseId: string | null;
  activeDatabaseViewId: string | null;
} {
  return {
    activeDocumentId: route.page === 'document' ? route.id : null,
    activeDatabaseId: route.page === 'database' ? route.id : null,
    activeDatabaseViewId: route.page === 'view' ? route.id : null,
  };
}

export function saveLastSession(snapshot: PersistedSessionSnapshot): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LAST_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLastSession(): PersistedSessionSnapshot | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LAST_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSessionSnapshot>;
    if (!parsed || !parsed.activeRoute || !parsed.activeRoute.page) return null;
    const openTabs = Array.isArray(parsed.openTabs)
      ? parsed.openTabs.filter((t): t is SessionTabSnapshot => Boolean(t && t.id && t.route?.page))
      : [];
    return {
      activeRoute: parsed.activeRoute,
      activeDocumentId: parsed.activeDocumentId ?? null,
      activeDatabaseId: parsed.activeDatabaseId ?? null,
      activeDatabaseViewId: parsed.activeDatabaseViewId ?? null,
      openTabs,
      activeTabId: parsed.activeTabId || openTabs[0]?.id || '',
      layoutMode: parsed.layoutMode === '3-col' ? '3-col' : '2-col',
      scrollTop:
        typeof parsed.scrollTop === 'number' && Number.isFinite(parsed.scrollTop) && parsed.scrollTop >= 0
          ? parsed.scrollTop
          : 0,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function updateSavedScrollTop(scrollTop: number): void {
  const current = loadLastSession();
  if (!current) return;
  const clamped = Math.max(0, Math.round(scrollTop));
  if (Math.abs(current.scrollTop - clamped) < 4) return;
  saveLastSession({
    ...current,
    scrollTop: clamped,
    updatedAt: new Date().toISOString(),
  });
}

export interface ResolvedRestoredTab extends SessionTabSnapshot {
  maskedLabel?: string;
}

export interface ResolveRestoredSessionResult {
  activeRoute: AppRoute;
  openTabs: ResolvedRestoredTab[];
  activeTabId: string;
  layoutMode: '2-col' | '3-col';
  scrollTop: number;
  droppedOrphanCount: number;
  activeRouteIsSealed: boolean;
}

/**
 * Validates a persisted session against live workspace data:
 * - Drops orphan tabs whose document/entity/view was deleted on another device.
 * - Falls back cleanly to a neighbor tab or `{ page: 'home' }`.
 * - Preserves Vault-locked routes in masked form (`Nota bloqueada 🔒`) without leaking titles.
 */
export function resolveRestoredSession(
  session: PersistedSessionSnapshot | null,
  options: {
    isRouteValid: (route: AppRoute) => boolean;
    isRouteSealed?: (route: AppRoute) => boolean;
  }
): ResolveRestoredSessionResult {
  if (!session || session.openTabs.length === 0) {
    const fallbackRoute: AppRoute =
      session?.activeRoute && options.isRouteValid(session.activeRoute)
        ? session.activeRoute
        : { page: 'home' };
    const isSealed = Boolean(options.isRouteSealed?.(fallbackRoute));
    const singleTab: ResolvedRestoredTab = {
      id: session?.activeTabId || 'tab-restored-home',
      route: fallbackRoute,
      pinned: false,
      history: [fallbackRoute],
      historyIndex: 0,
      ...(isSealed ? { maskedLabel: 'Nota bloqueada 🔒' } : {}),
    };
    return {
      activeRoute: fallbackRoute,
      openTabs: [singleTab],
      activeTabId: singleTab.id,
      layoutMode: session?.layoutMode ?? '2-col',
      scrollTop: isSealed ? 0 : (session?.scrollTop ?? 0),
      droppedOrphanCount: 0,
      activeRouteIsSealed: isSealed,
    };
  }

  let droppedOrphanCount = 0;
  const validTabs: ResolvedRestoredTab[] = [];

  for (const tab of session.openTabs) {
    if (!options.isRouteValid(tab.route)) {
      droppedOrphanCount += 1;
      continue;
    }
    const sealed = Boolean(options.isRouteSealed?.(tab.route));
    validTabs.push({
      ...tab,
      ...(sealed ? { maskedLabel: 'Nota bloqueada 🔒' } : {}),
    });
  }

  if (validTabs.length === 0) {
    const homeTab: ResolvedRestoredTab = {
      id: 'tab-restored-home',
      route: { page: 'home' },
      pinned: false,
      history: [{ page: 'home' }],
      historyIndex: 0,
    };
    return {
      activeRoute: { page: 'home' },
      openTabs: [homeTab],
      activeTabId: homeTab.id,
      layoutMode: session.layoutMode,
      scrollTop: 0,
      droppedOrphanCount,
      activeRouteIsSealed: false,
    };
  }

  const activeTab = validTabs.find((t) => t.id === session.activeTabId) ?? validTabs[0];
  const activeRouteIsSealed = Boolean(activeTab.maskedLabel);

  return {
    activeRoute: activeTab.route,
    openTabs: validTabs,
    activeTabId: activeTab.id,
    layoutMode: session.layoutMode,
    scrollTop: activeRouteIsSealed ? 0 : session.scrollTop,
    droppedOrphanCount,
    activeRouteIsSealed,
  };
}
