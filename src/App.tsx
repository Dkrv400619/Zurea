import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Cloud, CloudOff, Loader2, Menu, Minimize2, RefreshCw, Search, WifiOff, X } from 'lucide-react';
import { AuthProvider, useAuth } from './store/AuthContext';
import { WorkspaceProvider, useWorkspace } from './store/WorkspaceContext';
import { DialogProvider } from './store/DialogContext';
import { usePwa } from './hooks/usePwa';
import { useNavigationStore } from './store/stores/useNavigationStore';
import { useKnowledgeStore } from './store/stores/useKnowledgeStore';
import { useDatabaseStore } from './store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from './store/stores/useWorkspaceSyncStore';
import { useVaultStore } from './store/stores/useVaultStore';
import { isRouteValid, resolveRouteMeta } from './utils/navMeta';
import { useOverlayBackHandler } from './core/navigation/overlayHistory';
import { PageHeader } from './components/ui/PageHeader';
import { NavigationChrome } from './components/NavigationChrome';
import { ServerOfflineBanner } from './components/ServerOfflineBanner';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { parseShareTargetFromSearch } from './core/capture/smartCapture';
import { VaultUnlockModal } from './components/VaultUnlockModal';
import { WorkspaceSyncChoiceModal } from './components/WorkspaceSyncChoiceModal';
import { OnboardingWorkspaceChoiceModal } from './components/OnboardingWorkspaceChoiceModal';
import { AppRoute } from './types/workspace';
import { Sidebar } from './components/Sidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SearchModal } from './components/SearchModal';
import { AuthModal } from './components/auth/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ErrorState, GlobalErrorToast, LoadingState } from './components/StateFeedback';
import { ZureaLogo } from './components/ZureaLogo';

// Route-level code splitting for faster mobile & desktop startup
const HomePage = lazy(() => import('./components/HomePage').then((m) => ({ default: m.HomePage })));
const InboxPage = lazy(() => import('./components/InboxPage').then((m) => ({ default: m.InboxPage })));
const DocumentPage = lazy(() => import('./components/DocumentPage').then((m) => ({ default: m.DocumentPage })));
const DatabaseSchemaPage = lazy(() =>
  import('./components/DatabaseSchemaPage').then((m) => ({ default: m.DatabaseSchemaPage }))
);
const DatabaseViewPage = lazy(() =>
  import('./components/DatabaseViewPage').then((m) => ({ default: m.DatabaseViewPage }))
);
const EntityDetailPage = lazy(() =>
  import('./components/EntityDetailPage').then((m) => ({ default: m.EntityDetailPage }))
);
const WhiteboardPage = lazy(() =>
  import('./components/WhiteboardPage').then((m) => ({ default: m.WhiteboardPage }))
);
const GraphViewPage = lazy(() =>
  import('./components/GraphViewPage').then((m) => ({ default: m.GraphViewPage }))
);
const FlashcardsPage = lazy(() =>
  import('./components/FlashcardsPage').then((m) => ({ default: m.FlashcardsPage }))
);
const ReportsPage = lazy(() =>
  import('./components/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const InvestigationPage = lazy(() =>
  import('./components/InvestigationPage').then((m) => ({ default: m.InvestigationPage }))
);
const TutorialPage = lazy(() =>
  import('./components/TutorialPage').then((m) => ({ default: m.TutorialPage }))
);
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const TrashPage = lazy(() => import('./components/TrashPage').then((m) => ({ default: m.TrashPage })));
const TemplatesPage = lazy(() =>
  import('./components/TemplatesPage').then((m) => ({ default: m.TemplatesPage }))
);
const SpaceViewPage = lazy(() =>
  import('./components/SpaceViewPage').then((m) => ({ default: m.SpaceViewPage }))
);

function renderRoute(r: AppRoute, isSecondary = false) {
  switch (r.page) {
    case 'home':
      return <HomePage />;
    case 'inbox':
      return <InboxPage />;
    case 'graph':
      return <GraphViewPage isSecondary={isSecondary} />;
    case 'flashcards':
      return <FlashcardsPage />;
    case 'reports':
      return <ReportsPage isSecondary={isSecondary} />;
    case 'investigation':
      return <InvestigationPage />;
    case 'tutorial':
      return <TutorialPage />;
    case 'settings':
      return <SettingsPage />;
    case 'trash':
      return <TrashPage />;
    case 'templates':
      return <TemplatesPage />;
    case 'space':
      return <SpaceViewPage spaceId={r.id} parentDocId={r.parentDocId} isSecondary={isSecondary} />;
    case 'document':
      return <DocumentPage documentId={r.id} isSecondary={isSecondary} />;
    case 'database':
      return <DatabaseSchemaPage databaseId={r.id} tab={r.tab} />;
    case 'view':
      return <DatabaseViewPage viewId={r.id} isSecondary={isSecondary} />;
    case 'entity':
      return <EntityDetailPage entityId={r.id} isSecondary={isSecondary} />;
    case 'whiteboard':
      return <WhiteboardPage whiteboardId={r.id} isSecondary={isSecondary} />;
  }
}

const WorkspaceShell: React.FC = () => {
  const {
    loading,
    loadError,
    retryLoad,
    route,
    secondaryRoute,
    setSecondaryRoute,
    setSearchOpen,
    syncStatus,
    syncNow,
  } = useWorkspace();
  const focusMode = useNavigationStore((s) => s.focusMode);
  const setFocusMode = useNavigationStore((s) => s.setFocusMode);
  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const vaultConfig = useWorkspaceSyncStore((s) => s.settings?.vaultConfig);
  const pendingHandshake = useWorkspaceSyncStore((s) => s.pendingHandshake);
  const resolveSyncHandshake = useWorkspaceSyncStore((s) => s.resolveSyncHandshake);
  const cancelSyncHandshake = useWorkspaceSyncStore((s) => s.cancelSyncHandshake);
  const applyOnboardingChoice = useWorkspaceSyncStore((s) => s.applyOnboardingChoice);
  const syncToast = useWorkspaceSyncStore((s) => s.syncToast);
  const clearSyncToast = useWorkspaceSyncStore((s) => s.clearSyncToast);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const documents = useKnowledgeStore((s) => s.documents);
  const spaces = useKnowledgeStore((s) => s.spaces);
  const whiteboards = useKnowledgeStore((s) => s.whiteboards);
  const databases = useDatabaseStore((s) => s.databases);
  const entities = useDatabaseStore((s) => s.entities);
  const views = useDatabaseStore((s) => s.views);
  const {
    user,
    isLocalMode,
    authLoading,
    openAuthModal,
    startLocalMode,
    needsOnboardingChoice,
    completeOnboardingChoice,
  } = useAuth();
  const { isOffline, needRefresh, updateServiceWorker, dismissRefresh } = usePwa();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDrawerTab, setAiDrawerTab] = useState<'chat' | 'note' | 'organize' | 'study'>('chat');
  const [aiTargetEntityId, setAiTargetEntityId] = useState<string | null>(null);

  // Back button closes mobile drawer or AI drawer cleanly instead of navigating back
  useOverlayBackHandler(mobileMenuOpen, () => setMobileMenuOpen(false));
  useOverlayBackHandler(aiDrawerOpen, () => {
    setAiDrawerOpen(false);
    setAiTargetEntityId(null);
  });

  const navDataSnapshot = useMemo(
    () => ({ spaces, documents, databases, entities, views, whiteboards, isVaultUnlocked }),
    [spaces, documents, databases, entities, views, whiteboards, isVaultUnlocked]
  );
  const currentRouteMeta = useMemo(
    () => resolveRouteMeta(route, navDataSnapshot),
    [route, navDataSnapshot]
  );
  const edgeSwipeRef = useRef<{
    startX: number;
    startY: number;
    mode: 'left-edge' | 'right-edge' | 'top-pull' | 'top-horiz' | null;
  }>({
    startX: 0,
    startY: 0,
    mode: null,
  });
  const [gestureHint, setGestureHint] = useState<string | null>(null);
  const drawerSwipeRef = useRef<{ startX: number; startY: number; dx: number }>({
    startX: 0,
    startY: 0,
    dx: 0,
  });
  const [drawerDragX, setDrawerDragX] = useState(0);

  // Consume PWA Share Target query params (?share_title=&share_text=&share_url=) once workspace is ready
  useEffect(() => {
    if (!initialized || typeof window === 'undefined') return;
    const sharedText = parseShareTargetFromSearch(window.location.search);
    if (!sharedText) return;
    window.dispatchEvent(
      new CustomEvent('zurea:open-quick-capture', { detail: { text: sharedText, dest: 'inbox' } })
    );
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState(null, '', cleanUrl);
  }, [initialized]);

  // Allow DocumentPage (or any mobile screen) to open the sidebar drawer cleanly
  useEffect(() => {
    const onOpenDrawer = () => setMobileMenuOpen(true);
    const onOpenAi = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ tab?: 'chat' | 'note' | 'organize' | 'study'; entityId?: string }>
      ).detail;
      setAiDrawerTab(detail?.tab ?? 'chat');
      setAiTargetEntityId(detail?.entityId ?? null);
      setAiDrawerOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setAiDrawerOpen((v) => !v);
      }
    };
    window.addEventListener('zurea:open-mobile-drawer', onOpenDrawer);
    window.addEventListener('zurea:open-ai-assistant', onOpenAi);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('zurea:open-mobile-drawer', onOpenDrawer);
      window.removeEventListener('zurea:open-ai-assistant', onOpenAi);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Native-feeling mobile gestures:
  // 1. Swipe right anywhere (outside horizontal scrollers) or from left edge -> open Sidebar Drawer
  // 2. Right-edge swipe left -> open AI Assistant Drawer
  // 3. Top pull-down -> Quick Search (58px+) or Quick Capture (115px+)
  // 4. Top-zone swipe right/left -> Go Back / Go Forward (or Sidebar / Quick Capture)
  useEffect(() => {
    if (focusMode || mobileMenuOpen || aiDrawerOpen) return;

    const isInsideHorizontalScroller = (el: HTMLElement | null): boolean => {
      let node: HTMLElement | null = el;
      while (node && node !== document.body) {
        if (node.scrollWidth > node.clientWidth + 8) {
          const overflowX = window.getComputedStyle(node).overflowX;
          if (overflowX === 'auto' || overflowX === 'scroll') {
            return true;
          }
        }
        node = node.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 768 || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea, select, [role="dialog"], [aria-modal="true"]')) {
        edgeSwipeRef.current.mode = null;
        return;
      }
      const t = e.touches[0];
      const w = window.innerWidth;
      let mode: 'left-edge' | 'right-edge' | 'top-pull' | 'top-horiz' | null = null;
      if (t.clientX <= 42) {
        mode = 'left-edge';
      } else if (t.clientX >= w - 36) {
        mode = 'right-edge';
      } else if (t.clientY <= 115) {
        mode = 'top-pull';
      } else if (!isInsideHorizontalScroller(target)) {
        // Allow swiping right from anywhere in the body (avoids fighting Android's edge Back gesture)
        mode = 'left-edge';
      }
      edgeSwipeRef.current = { startX: t.clientX, startY: t.clientY, mode };
    };
    const onTouchMove = (e: TouchEvent) => {
      const cur = edgeSwipeRef.current;
      if (!cur.mode || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - cur.startX;
      const dy = t.clientY - cur.startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (cur.mode === 'left-edge') {
        if (absY > 34 && absY > dx) {
          cur.mode = null;
          setGestureHint(null);
          return;
        }
        // Require a clear intentional rightward swipe (68px when starting mid-screen, 52px near edge)
        const threshold = cur.startX <= 48 ? 52 : 72;
        const ratio = cur.startX <= 48 ? 1.3 : 1.65;
        if (dx > 34 && dx > absY * 1.4) setGestureHint('☰ Abrir Espaços');
        if (dx > threshold && dx > absY * ratio) {
          cur.mode = null;
          setGestureHint(null);
          setMobileMenuOpen(true);
        }
        return;
      }

      if (cur.mode === 'right-edge') {
        if (absY > 36 && absY > absX) {
          cur.mode = null;
          setGestureHint(null);
          return;
        }
        if (dx < -28) setGestureHint('✨ Abrir Assistente IA');
        if (dx < -56 && absX > absY * 1.3) {
          cur.mode = null;
          setGestureHint(null);
          setAiDrawerTab('chat');
          setAiDrawerOpen(true);
        }
        return;
      }

      if (cur.mode === 'top-pull') {
        // Switch to horizontal shortcut if swiping sideways in top header zone
        if (absX > 30 && absX > absY * 1.4) {
          cur.mode = 'top-horiz';
        } else if (dy > 115 && dy > absX * 1.3) {
          setGestureHint('⚡ Solte para Captura Rápida');
        } else if (dy > 58 && dy > absX * 1.3) {
          setGestureHint('🔍 Solte para Busca Rápida');
        } else {
          setGestureHint(null);
        }
        return;
      }

      if (cur.mode === 'top-horiz') {
        if (dx > 45) setGestureHint('← Voltar / Espaços');
        else if (dx < -45) setGestureHint('→ Avançar / Captura');
        else setGestureHint(null);
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      const cur = edgeSwipeRef.current;
      edgeSwipeRef.current.mode = null;
      setGestureHint(null);
      if (!cur.mode) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - cur.startX;
      const dy = t.clientY - cur.startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (cur.mode === 'top-pull' && dy > 58 && dy > absX * 1.3) {
        if (dy > 115) {
          useNavigationStore.getState().setQuickCaptureOpen(true);
        } else {
          setSearchOpen(true);
        }
        return;
      }

      if (cur.mode === 'top-horiz' && absX > 64 && absX > absY * 1.3) {
        const nav = useNavigationStore.getState();
        const activeTab = nav.tabs.find((tb) => tb.id === nav.activeTabId);
        if (dx > 0) {
          if (activeTab && activeTab.historyIndex > 0) {
            nav.goBack();
          } else {
            setMobileMenuOpen(true);
          }
        } else {
          if (activeTab && activeTab.historyIndex < activeTab.history.length - 1) {
            nav.goForward();
          } else {
            nav.setQuickCaptureOpen(true);
          }
        }
      }
    };
    const onTouchCancel = () => {
      edgeSwipeRef.current.mode = null;
      setGestureHint(null);
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [focusMode, mobileMenuOpen, aiDrawerOpen, setSearchOpen]);

  // Vault Auto-Lock: inactivity timeout & visibilitychange (lockOnHidden)
  useEffect(() => {
    if (!vaultConfig?.enabled || !isVaultUnlocked) return;

    const touch = () => useVaultStore.getState().touchActivity();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && vaultConfig.lockOnHidden) {
        void useVaultStore.getState().lockVault();
      }
    };

    window.addEventListener('pointerdown', touch, { passive: true });
    window.addEventListener('keydown', touch, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    const timer = window.setInterval(() => {
      const mins = vaultConfig.autoLockMinutes;
      if (!mins || mins <= 0) return;
      const idleMs = Date.now() - useVaultStore.getState().lastActivityAt;
      if (idleMs >= mins * 60 * 1000) {
        void useVaultStore.getState().lockVault();
      }
    }, 15_000);

    return () => {
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [vaultConfig?.enabled, vaultConfig?.autoLockMinutes, vaultConfig?.lockOnHidden, isVaultUnlocked]);

  useEffect(() => {
    const onOpenDrawer = () => setMobileMenuOpen(true);
    window.addEventListener('zurea:open-mobile-drawer', onOpenDrawer);
    return () => window.removeEventListener('zurea:open-mobile-drawer', onOpenDrawer);
  }, []);

  useEffect(() => {
    if (!syncToast) return;
    const t = window.setTimeout(() => clearSyncToast(), 4500);
    return () => window.clearTimeout(t);
  }, [syncToast, clearSyncToast]);

  // Automatically close tabs or skip history entries referencing deleted documents/entities
  useEffect(() => {
    if (!initialized) return;
    const snap = { spaces, documents, databases, entities, views, whiteboards };
    useNavigationStore.getState().pruneInvalidRoutes((r) => isRouteValid(r, snap));
  }, [initialized, spaces, documents, databases, entities, views, whiteboards]);

  if (authLoading) {
    return <LoadingState fullScreen message="Verificando sessão..." />;
  }

  if (!user) {
    return (
      <>
        <AuthModal required />
        <GlobalErrorToast />
      </>
    );
  }

  if (loading) {
    return <LoadingState fullScreen message="Carregando workspace Zurea..." />;
  }

  if (loadError) {
    return (
      <div className="min-h-[100dvh] h-[100dvh] w-full bg-[var(--bg-canvas)]">
        <ErrorState
          title="Erro ao abrir o Zurea"
          message={loadError}
          onRetry={retryLoad}
        />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col md:flex-row overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Unified Single Mobile Top Bar:
          - On Home: Menu + Zurea brand + discreet offline/sync status + Search (all >= 48x48)
          - On DocumentPage: DocumentPage renders its own single minimalist auto-hide header
          - On all other internal screens: PageHeader with visible 48x48 Back button (with direct-link parent fallback) */}
      {!focusMode && route.page === 'home' && (
        <header
          className="md:hidden min-h-[56px] border-b flex items-center justify-between gap-2 shrink-0 px-2"
          style={{
            paddingTop: 'var(--safe-top, env(safe-area-inset-top, 0px))',
            paddingLeft: 'max(0.5rem, var(--safe-left, env(safe-area-inset-left, 0px)))',
            paddingRight: 'max(0.5rem, var(--safe-right, env(safe-area-inset-right, 0px)))',
            background: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de espaços"
              className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <Menu size={20} />
            </button>
            <ZureaLogo size={24} showWordmark />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOffline ? (
              <span
                role="status"
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-[var(--ds-radius-control)] text-[0.75rem] font-medium"
                style={{
                  background: 'var(--callout-warning-bg)',
                  color: 'var(--callout-warning-border)',
                }}
              >
                <WifiOff size={14} />
                <span>Offline</span>
              </span>
            ) : !isLocalMode ? (
              <button
                type="button"
                onClick={() => (user ? syncNow() : openAuthModal('login'))}
                aria-label={
                  syncStatus === 'synced'
                    ? 'Sincronizado com o servidor'
                    : syncStatus === 'syncing'
                      ? 'Sincronizando'
                      : 'Sincronizar agora'
                }
                className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center gap-1.5 px-3 rounded-[var(--ds-radius-control)] text-[0.75rem] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              >
                {syncStatus === 'syncing' ? (
                  <Loader2 size={16} className="animate-spin" style={{ color: 'var(--accent)' }} />
                ) : syncStatus === 'synced' ? (
                  <Cloud size={16} className="text-emerald-500" />
                ) : (
                  <CloudOff size={16} className="text-[var(--text-muted)]" />
                )}
                <span>{syncStatus === 'synced' ? 'Salvo' : 'Sincronizar'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buscar no workspace"
              className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
            >
              <Search size={20} />
            </button>
          </div>
        </header>
      )}

      {!focusMode && route.page !== 'home' && route.page !== 'document' && (
        <PageHeader
          title={currentRouteMeta.title}
          subtitle={isOffline ? 'Sem internet · salvo localmente' : undefined}
          rightAction={
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buscar no workspace"
              className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <Search size={20} />
            </button>
          }
        />
      )}

      {/* Desktop Sidebar */}
      {!focusMode && (
        <div className="hidden md:flex h-full shrink-0 transition-all duration-200">
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          />
        </div>
      )}

      {/* Mobile Slide-Over Drawer Sidebar with Swipe-Left to Close */}
      {!focusMode && mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu de espaços"
          className="md:hidden fixed inset-0 z-50 flex"
          onMouseDown={() => setMobileMenuOpen(false)}
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            drawerSwipeRef.current = {
              startX: e.touches[0].clientX,
              startY: e.touches[0].clientY,
              dx: 0,
            };
          }}
          onTouchMove={(e) => {
            if (e.touches.length !== 1) return;
            const dx = e.touches[0].clientX - drawerSwipeRef.current.startX;
            const dy = Math.abs(e.touches[0].clientY - drawerSwipeRef.current.startY);
            if (dx < 0 && Math.abs(dx) > dy) {
              drawerSwipeRef.current.dx = dx;
              setDrawerDragX(Math.max(-280, dx));
            }
          }}
          onTouchEnd={() => {
            if (drawerSwipeRef.current.dx < -64) {
              setMobileMenuOpen(false);
            }
            drawerSwipeRef.current.dx = 0;
            setDrawerDragX(0);
          }}
          onTouchCancel={() => {
            drawerSwipeRef.current.dx = 0;
            setDrawerDragX(0);
          }}
        >
          <div className="zurea-backdrop-enter fixed inset-0 bg-black/50 backdrop-blur-[2px]" />
          <div
            className="zurea-drawer-enter zurea-mobile-drawer relative z-10 h-full w-[292px] max-w-[86vw] shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            style={{
              background: 'var(--bg-sidebar)',
              transform: drawerDragX < 0 ? `translateX(${drawerDragX}px)` : undefined,
              transition: drawerDragX === 0 ? 'transform 160ms ease-out' : 'none',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Sidebar
              collapsed={false}
              onToggleCollapse={() => setMobileMenuOpen(false)}
              onNavigateMobile={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Right Workspace Area: Offline Banner + Optional TabBar + Back/Forward/Breadcrumbs + Main Content */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <ServerOfflineBanner />
        <NavigationChrome />

        {/* Main Content + Split Panel */}
        <main className="flex-1 min-w-0 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 h-full overflow-hidden">
          <ErrorBoundary
            fallbackTitle="Erro ao exibir esta página"
            resetKey={JSON.stringify(route)}
          >
            <Suspense fallback={<LoadingState message="Carregando módulo..." />}>
              <div key={JSON.stringify(route)} className="h-full w-full zurea-page-enter">
                {renderRoute(route, false)}
              </div>
            </Suspense>
          </ErrorBoundary>
        </div>

        {/* Fibery Multi-Panel Split View (Desktop / Tablet) */}
        {!focusMode && secondaryRoute && (
          <div
            className="zurea-page-enter hidden lg:flex w-1/2 min-w-[340px] max-w-[55%] h-full border-l relative flex-col overflow-hidden"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <button
              onClick={() => setSecondaryRoute(null)}
              title="Fechar painel lateral"
              className="absolute top-2 right-2 z-30 p-1 rounded-md bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer shadow-xs transition-colors"
            >
              <X size={14} />
            </button>
            <div className="flex-1 min-h-0 overflow-hidden">
              <ErrorBoundary
                fallbackTitle="Erro no painel lateral"
                resetKey={JSON.stringify(secondaryRoute)}
              >
                <Suspense fallback={<LoadingState message="Carregando painel..." />}>
                  <div key={JSON.stringify(secondaryRoute)} className="h-full w-full zurea-page-enter">
                    {renderRoute(secondaryRoute, true)}
                  </div>
                </Suspense>
              </ErrorBoundary>
            </div>
          </div>
        )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (auto-hidden when virtual keyboard is open or in Focus Mode) */}
      <MobileBottomNav
        mobileMenuOpen={mobileMenuOpen}
        onOpenSpacesDrawer={() => setMobileMenuOpen(true)}
      />

      {/* Mobile Gesture Feedback Pill */}
      {gestureHint && (
        <div
          className="zurea-no-print md:hidden fixed left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full border text-[12px] font-semibold shadow-lg backdrop-blur-md pointer-events-none"
          style={{
            top: 'calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 54px)',
            background: 'color-mix(in srgb, var(--bg-elevated) 94%, transparent)',
            borderColor: 'var(--accent)',
            color: 'var(--text-primary)',
          }}
        >
          {gestureHint}
        </div>
      )}

      {/* Floating Exit Focus Mode Button (Zen Mode) */}
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          title="Sair do Modo Foco (Esc ou Ctrl+\\)"
          className="zurea-no-print fixed right-4 z-40 inline-flex items-center gap-1.5 px-3.5 py-2 md:px-3 md:py-1.5 rounded-full border text-[12.5px] md:text-[12px] font-medium backdrop-blur-md opacity-85 md:opacity-45 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-sm"
          style={{
            top: 'calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 14px)',
            background: 'color-mix(in srgb, var(--bg-elevated) 88%, transparent)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Minimize2 size={14} />
          <span>Sair do Foco</span>
        </button>
      )}

      <SearchModal />
      <QuickCaptureModal />
      <AiAssistantDrawer
        open={aiDrawerOpen}
        initialTab={aiDrawerTab}
        overrideEntityId={aiTargetEntityId}
        onClose={() => {
          setAiDrawerOpen(false);
          setAiTargetEntityId(null);
        }}
      />
      <VaultUnlockModal />
      <AuthModal />
      <GlobalErrorToast />

      {needRefresh && (
        <div
          role="status"
          aria-live="polite"
          className="zurea-toast-enter fixed bottom-[5.25rem] md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 sm:max-w-sm rounded-[var(--ds-radius-card)] border px-4 py-3 flex items-center gap-3"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <RefreshCw size={18} className="shrink-0" style={{ color: 'var(--accent)' }} />
          <div className="min-w-0 flex-1">
            <div className="text-[0.875rem] font-semibold text-[var(--text-primary)]">
              Nova versão disponível
            </div>
            <div className="text-[0.75rem] text-[var(--text-muted)]">
              Atualize quando terminar sua edição.
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="min-h-[48px] px-3.5 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold shrink-0 cursor-pointer"
            style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
          >
            Atualizar
          </button>
          <button
            type="button"
            onClick={dismissRefresh}
            aria-label="Dispensar aviso de atualização"
            className="min-w-[48px] min-h-[48px] -mr-2 rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      )}
      {needsOnboardingChoice && initialized && !pendingHandshake && (
        <OnboardingWorkspaceChoiceModal
          userName={user?.name}
          onSelect={async (mode, includeTutorials) => {
            await applyOnboardingChoice(mode, includeTutorials);
            completeOnboardingChoice();
          }}
        />
      )}

      {pendingHandshake && (
        <WorkspaceSyncChoiceModal
          decision={pendingHandshake.decision}
          onResolve={resolveSyncHandshake}
          onCancelLocal={() => {
            cancelSyncHandshake();
            startLocalMode();
          }}
        />
      )}

      {syncToast && (
        <div
          role="status"
          aria-live="polite"
          className="zurea-no-print fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full border shadow-lg inline-flex items-center gap-2 text-[12.5px] font-medium"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <Cloud size={14} style={{ color: 'var(--accent)' }} />
          <span>{syncToast}</span>
          <button
            type="button"
            onClick={clearSyncToast}
            className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary fallbackTitle="Erro crítico no aplicativo">
      <DialogProvider>
        <AuthProvider>
          <WorkspaceProvider>
            <WorkspaceShell />
          </WorkspaceProvider>
        </AuthProvider>
      </DialogProvider>
    </ErrorBoundary>
  );
}

export default App;
