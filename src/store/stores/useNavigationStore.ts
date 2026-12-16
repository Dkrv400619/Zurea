import { create } from 'zustand';
import { AppRoute } from '../../types/workspace';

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

function getInitialRoute(): AppRoute {
  if (typeof window !== 'undefined') {
    const fromHash = hashToRoute(window.location.hash);
    if (fromHash) return fromHash;
  }
  return { page: 'document', id: 'doc-getting-started' };
}

export interface NavigationStoreState {
  route: AppRoute;
  secondaryRoute: AppRoute | null;
  searchOpen: boolean;
  quickCaptureOpen: boolean;
  focusMode: boolean;
  setRoute: (next: AppRoute) => void;
  syncRouteFromHash: () => void;
  setSecondaryRoute: (next: AppRoute | null) => void;
  openInSplit: (target: AppRoute) => void;
  setSearchOpen: (open: boolean) => void;
  toggleSearchOpen: () => void;
  setQuickCaptureOpen: (open: boolean) => void;
  toggleQuickCapture: () => void;
  setFocusMode: (open: boolean) => void;
  toggleFocusMode: () => void;
}

export const useNavigationStore = create<NavigationStoreState>((set) => ({
  route: getInitialRoute(),
  secondaryRoute: null,
  searchOpen: false,
  quickCaptureOpen: false,
  focusMode: false,

  setRoute: (next) => {
    set({ route: next });
    if (typeof window !== 'undefined') {
      const targetHash = routeToHash(next);
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }
  },

  syncRouteFromHash: () => {
    if (typeof window === 'undefined') return;
    const parsed = hashToRoute(window.location.hash);
    if (parsed) set({ route: parsed });
  },

  setSecondaryRoute: (next) => set({ secondaryRoute: next }),

  openInSplit: (target) => set({ secondaryRoute: target }),

  setSearchOpen: (open) => set({ searchOpen: open }),

  toggleSearchOpen: () => set((s) => ({ searchOpen: !s.searchOpen })),

  setQuickCaptureOpen: (open) => set({ quickCaptureOpen: open }),

  toggleQuickCapture: () => set((s) => ({ quickCaptureOpen: !s.quickCaptureOpen })),

  setFocusMode: (open) => set({ focusMode: open }),

  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
}));
