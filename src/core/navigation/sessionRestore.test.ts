import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getInitialSidebarExpansionState,
  loadLastSession,
  resolveRestoredSession,
  saveLastSession,
  updateSavedScrollTop,
} from './sessionRestore';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
  };
}

describe('sessionRestore', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists and restores open tabs, active document, layout mode, and scrollTop', () => {
    saveLastSession({
      activeRoute: { page: 'document', id: 'doc-42' },
      activeDocumentId: 'doc-42',
      activeDatabaseId: null,
      activeDatabaseViewId: null,
      openTabs: [
        {
          id: 't1',
          route: { page: 'home' },
          pinned: true,
          history: [{ page: 'home' }],
          historyIndex: 0,
        },
        {
          id: 't2',
          route: { page: 'document', id: 'doc-42' },
          pinned: false,
          history: [{ page: 'document', id: 'doc-42' }],
          historyIndex: 0,
        },
      ],
      activeTabId: 't2',
      layoutMode: '3-col',
      scrollTop: 420,
      updatedAt: '2026-12-18T09:00:00.000Z',
    });

    updateSavedScrollTop(615);

    const loaded = loadLastSession();
    expect(loaded).not.toBeNull();
    expect(loaded?.scrollTop).toBe(615);

    const resolved = resolveRestoredSession(loaded, {
      isRouteValid: () => true,
      isRouteSealed: () => false,
    });

    expect(resolved.activeRoute).toEqual({ page: 'document', id: 'doc-42' });
    expect(resolved.activeTabId).toBe('t2');
    expect(resolved.openTabs).toHaveLength(2);
    expect(resolved.layoutMode).toBe('3-col');
    expect(resolved.scrollTop).toBe(615);
    expect(resolved.droppedOrphanCount).toBe(0);
  });

  it('drops orphan tabs for deleted documents and falls back cleanly without crashing', () => {
    saveLastSession({
      activeRoute: { page: 'document', id: 'doc-deleted' },
      activeDocumentId: 'doc-deleted',
      activeDatabaseId: null,
      activeDatabaseViewId: null,
      openTabs: [
        {
          id: 't-keep',
          route: { page: 'document', id: 'doc-alive' },
          pinned: false,
          history: [{ page: 'document', id: 'doc-alive' }],
          historyIndex: 0,
        },
        {
          id: 't-orphan',
          route: { page: 'document', id: 'doc-deleted' },
          pinned: false,
          history: [{ page: 'document', id: 'doc-deleted' }],
          historyIndex: 0,
        },
      ],
      activeTabId: 't-orphan',
      layoutMode: '2-col',
      scrollTop: 150,
      updatedAt: '2026-12-18T09:00:00.000Z',
    });

    const resolved = resolveRestoredSession(loadLastSession(), {
      isRouteValid: (r) => !(r.page === 'document' && r.id === 'doc-deleted'),
    });

    expect(resolved.droppedOrphanCount).toBe(1);
    expect(resolved.openTabs).toHaveLength(1);
    expect(resolved.activeRoute).toEqual({ page: 'document', id: 'doc-alive' });

    // If ALL tabs were deleted, falls back cleanly to Home
    const allOrphan = resolveRestoredSession(loadLastSession(), {
      isRouteValid: () => false,
    });
    expect(allOrphan.activeRoute).toEqual({ page: 'home' });
    expect(allOrphan.openTabs).toHaveLength(1);
  });

  it('masks Vault-locked routes as Nota bloqueada 🔒 and resets scrollTop while locked', () => {
    saveLastSession({
      activeRoute: { page: 'document', id: 'doc-secret' },
      activeDocumentId: 'doc-secret',
      activeDatabaseId: null,
      activeDatabaseViewId: null,
      openTabs: [
        {
          id: 't-secret',
          route: { page: 'document', id: 'doc-secret' },
          pinned: false,
          history: [{ page: 'document', id: 'doc-secret' }],
          historyIndex: 0,
        },
      ],
      activeTabId: 't-secret',
      layoutMode: '2-col',
      scrollTop: 300,
      updatedAt: '2026-12-18T09:00:00.000Z',
    });

    const resolved = resolveRestoredSession(loadLastSession(), {
      isRouteValid: () => true,
      isRouteSealed: (r) => r.page === 'document' && r.id === 'doc-secret',
    });

    expect(resolved.activeRouteIsSealed).toBe(true);
    expect(resolved.openTabs[0].maskedLabel).toBe('Nota bloqueada 🔒');
    expect(resolved.scrollTop).toBe(0);
  });

  it('always starts with the entire Sidebar collapsed on boot even with a document restored', () => {
    const sidebarInit = getInitialSidebarExpansionState();
    expect(sidebarInit.expandedSpaces).toEqual({});
    expect(sidebarInit.expandedDbs).toEqual({});
    expect(sidebarInit.expandedDocs).toEqual({});
    expect(sidebarInit.hiddenDrawerOpen).toBe(false);
  });
});
