import React, { Suspense, lazy, useEffect, useState } from 'react';
import { CalendarCheck, Cloud, CloudOff, FolderTree, Home, Loader2, Menu, Minimize2, Plus, RefreshCw, Search, Settings, X } from 'lucide-react';
import { AuthProvider, useAuth } from './store/AuthContext';
import { WorkspaceProvider, useWorkspace } from './store/WorkspaceContext';
import { DialogProvider } from './store/DialogContext';
import { usePwa } from './hooks/usePwa';
import { useNavigationStore } from './store/stores/useNavigationStore';
import { useKnowledgeStore } from './store/stores/useKnowledgeStore';
import { useDatabaseStore } from './store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from './store/stores/useWorkspaceSyncStore';
import { useVaultStore } from './store/stores/useVaultStore';
import { isRouteValid } from './utils/navMeta';
import { NavigationChrome } from './components/NavigationChrome';
import { ServerOfflineBanner } from './components/ServerOfflineBanner';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { VaultUnlockModal } from './components/VaultUnlockModal';
import { WorkspaceSyncChoiceModal } from './components/WorkspaceSyncChoiceModal';
import { OnboardingWorkspaceChoiceModal } from './components/OnboardingWorkspaceChoiceModal';
import { AppRoute } from './types/workspace';
import { Sidebar } from './components/Sidebar';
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
    setRoute,
    secondaryRoute,
    setSecondaryRoute,
    setSearchOpen,
    openOrCreateDailyNote,
    syncStatus,
    syncNow,
  } = useWorkspace();
  const setQuickCaptureOpen = useNavigationStore((s) => s.setQuickCaptureOpen);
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
    authLoading,
    openAuthModal,
    startLocalMode,
    needsOnboardingChoice,
    completeOnboardingChoice,
  } = useAuth();
  const { needRefresh, updateServiceWorker, dismissRefresh } = usePwa();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
      <div className="h-screen w-screen bg-[var(--bg-canvas)]">
        <ErrorState
          title="Erro ao abrir o Zurea"
          message={loadError}
          onRetry={retryLoad}
        />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-screen flex flex-col md:flex-row overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile Top Header Bar */}
      {!focusMode && (
      <header
        className="md:hidden min-h-12 pt-[env(safe-area-inset-top)] px-3 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menu"
            className="p-2 -ml-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
          >
            <Menu size={19} />
          </button>
          <ZureaLogo size={24} showWordmark />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => (user ? syncNow() : openAuthModal('login'))}
            title={
              user
                ? syncStatus === 'synced'
                  ? 'Sincronizado com o servidor'
                  : syncStatus === 'syncing'
                    ? 'Sincronizando...'
                    : 'Clique para sincronizar'
                : 'Entrar para sincronizar PC e Celular'
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            {syncStatus === 'syncing' ? (
              <Loader2 size={14} className="animate-spin" style={{ color: 'var(--accent)' }} />
            ) : user && syncStatus === 'synced' ? (
              <Cloud size={14} className="text-emerald-500" />
            ) : (
              <CloudOff size={14} className="text-[var(--text-muted)]" />
            )}
            <span>{user ? (syncStatus === 'synced' ? 'Sync' : 'Sync...') : 'Entrar'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Buscar"
            className="p-2 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Search size={17} />
          </button>
        </div>
      </header>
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

      {/* Mobile Slide-Over Drawer Sidebar */}
      {!focusMode && mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex"
          onMouseDown={() => setMobileMenuOpen(false)}
        >
          <div className="zurea-backdrop-enter fixed inset-0 bg-black/50 backdrop-blur-[2px]" />
          <div
            className="zurea-drawer-enter relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            style={{ background: 'var(--bg-sidebar)' }}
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

      {/* Mobile Bottom Navigation Bar */}
      {!focusMode && (
      <nav
        className="md:hidden shrink-0 border-t grid grid-cols-5 px-1 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        aria-label="Navegação mobile"
      >
        {(
          [
            {
              id: 'home',
              label: 'Início',
              icon: <Home size={19} />,
              active: route.page === 'home',
              onClick: () => setRoute({ page: 'home' }),
            },
            {
              id: 'spaces',
              label: 'Espaços',
              icon: <FolderTree size={19} />,
              active:
                mobileMenuOpen ||
                route.page === 'space' ||
                route.page === 'document' ||
                route.page === 'view' ||
                route.page === 'entity',
              onClick: () => setMobileMenuOpen(true),
            },
            {
              id: 'today',
              label: 'Hoje',
              icon: <CalendarCheck size={19} />,
              active: false,
              onClick: () => openOrCreateDailyNote(),
            },
            {
              id: 'search',
              label: 'Buscar',
              icon: <Search size={19} />,
              active: false,
              onClick: () => setSearchOpen(true),
            },
            {
              id: 'settings',
              label: 'Ajustes',
              icon: <Settings size={19} />,
              active: route.page === 'settings',
              onClick: () => setRoute({ page: 'settings' }),
            },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg transition-colors cursor-pointer ${
              item.active ? 'font-semibold' : 'text-[var(--text-muted)]'
            }`}
            style={item.active ? { color: 'var(--accent)' } : undefined}
          >
            {item.icon}
            <span className="text-[10.5px] leading-none">{item.label}</span>
          </button>
        ))}
      </nav>
      )}

      {/* Mobile Quick Capture FAB (positioned above bottom navigation bar) */}
      {!focusMode && (
        <button
          type="button"
          onClick={() => setQuickCaptureOpen(true)}
          aria-label="Captura rápida"
          title="Captura rápida (Alt+Shift+N)"
          className="zurea-no-print md:hidden fixed right-4 bottom-[calc(4.35rem+env(safe-area-inset-bottom))] z-30 w-12 h-12 rounded-full text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
        >
          <Plus size={22} />
        </button>
      )}

      {/* Floating Exit Focus Mode Button (Zen Mode) */}
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          title="Sair do Modo Foco (Esc ou Ctrl+\\)"
          className="zurea-no-print fixed top-3.5 right-4 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12px] font-medium backdrop-blur-md opacity-45 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-sm"
          style={{
            background: 'color-mix(in srgb, var(--bg-elevated) 80%, transparent)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Minimize2 size={13} />
          <span>Sair do Foco</span>
        </button>
      )}

      <SearchModal />
      <QuickCaptureModal />
      <VaultUnlockModal />
      <AuthModal />
      <GlobalErrorToast />

      {needRefresh && (
        <div
          role="status"
          aria-live="polite"
          className="zurea-toast-enter fixed bottom-[4.75rem] md:bottom-5 right-4 z-50 max-w-sm rounded-2xl border px-4 py-3 shadow-xl flex items-center gap-3 backdrop-blur-md"
          style={{
            background: 'color-mix(in srgb, var(--bg-elevated) 95%, transparent)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <RefreshCw size={16} className="shrink-0" style={{ color: 'var(--accent)' }} />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Nova versão disponível
            </div>
            <div className="text-[11.5px] text-[var(--text-muted)]">
              Atualize quando terminar sua edição.
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white shrink-0 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            Atualizar agora
          </button>
          <button
            type="button"
            onClick={dismissRefresh}
            aria-label="Dispensar aviso de atualização"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={14} />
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
