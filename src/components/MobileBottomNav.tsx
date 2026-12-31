import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  Database as DbIcon,
  FilePlus2,
  FileText,
  Lock,
  Unlock,
  Zap,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import {
  getMobileNavActionMeta,
  MobileNavActionId,
  sanitizeMobileNavConfig,
} from '../core/navigation/mobileNavConfig';
import { renderMobileNavIcon } from './MobileNavSettingsCard';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';
import { MobileBottomSheet } from './MobileBottomSheet';

export interface MobileBottomNavProps {
  mobileMenuOpen: boolean;
  onOpenSpacesDrawer: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  mobileMenuOpen,
  onOpenSpacesDrawer,
}) => {
  const route = useNavigationStore((s) => s.route);
  const setRoute = useNavigationStore((s) => s.setRoute);
  const setSearchOpen = useNavigationStore((s) => s.setSearchOpen);
  const setQuickCaptureOpen = useNavigationStore((s) => s.setQuickCaptureOpen);
  const focusMode = useNavigationStore((s) => s.focusMode);
  const setFocusMode = useNavigationStore((s) => s.setFocusMode);

  const spaces = useKnowledgeStore((s) => s.spaces);
  const documents = useKnowledgeStore((s) => s.documents);
  const createDocument = useKnowledgeStore((s) => s.createDocument);
  const openOrCreateDailyNote = useKnowledgeStore((s) => s.openOrCreateDailyNote);
  const databases = useDatabaseStore((s) => s.databases);
  const views = useDatabaseStore((s) => s.views);

  const rawMobileNav = useWorkspaceSyncStore((s) => s.settings?.mobileNav);
  const dailyNotesSpaceId = useWorkspaceSyncStore((s) => s.settings?.dailyNotesSpaceId);
  const vaultEnabled = useWorkspaceSyncStore((s) => Boolean(s.settings?.vaultConfig?.enabled));
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const lockVault = useVaultStore((s) => s.lockVault);
  const openUnlockModal = useVaultStore((s) => s.openUnlockModal);

  const { isKeyboardOpen } = useVirtualKeyboard();
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [recentSheetOpen, setRecentSheetOpen] = useState(false);
  const [databasesSheetOpen, setDatabasesSheetOpen] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  const navConfig = useMemo(() => sanitizeMobileNavConfig(rawMobileNav), [rawMobileNav]);

  // Recent non-deleted, non-sealed documents (Vault zero-leak)
  const recentDocs = useMemo(() => {
    return documents
      .filter(
        (d) =>
          !d.deletedAt &&
          !d.isTutorial &&
          !isItemLockedAndSealed(d, spaces, isVaultUnlocked)
      )
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 12);
  }, [documents, spaces, isVaultUnlocked]);

  // Available databases whose parent space is not sealed (Vault zero-leak)
  const visibleDatabases = useMemo(() => {
    return databases.filter((db) => {
      const sp = spaces.find((s) => s.id === db.spaceId);
      if (sp && isItemLockedAndSealed(sp, spaces, isVaultUnlocked)) return false;
      return true;
    });
  }, [databases, spaces, isVaultUnlocked]);

  if (focusMode || isKeyboardOpen) return null;

  // Determine a safe (non-sealed) target space for quick note creation
  const resolveTargetSpaceId = (): string | null => {
    if (route.page === 'space') {
      const sp = spaces.find((s) => s.id === route.id);
      if (sp && !isItemLockedAndSealed(sp, spaces, isVaultUnlocked)) return sp.id;
    }
    const unlockedSpace = spaces.find(
      (s) => !s.isTutorial && !isItemLockedAndSealed(s, spaces, isVaultUnlocked)
    );
    return unlockedSpace?.id ?? null;
  };

  const handleQuickNewNote = () => {
    const doc = createDocument(resolveTargetSpaceId(), 'Sem título');
    setRoute({ page: 'document', id: doc.id });
  };

  const handleCreateTouchStart = () => {
    longPressFiredRef.current = false;
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      setCreateSheetOpen(true);
    }, 420);
  };

  const handleCreateTouchEnd = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCreateClick = () => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    handleQuickNewNote();
  };

  const handleVaultAction = () => {
    if (!vaultEnabled) {
      setRoute({ page: 'settings', tab: 'security' });
      return;
    }
    if (isVaultUnlocked) {
      void lockVault();
    } else {
      openUnlockModal('Desbloqueie o Cofre privado.');
    }
  };

  const handleActionClick = (id: MobileNavActionId) => {
    switch (id) {
      case 'home':
        setRoute({ page: 'home' });
        break;
      case 'spaces':
        onOpenSpacesDrawer();
        break;
      case 'new-note':
        handleCreateClick();
        break;
      case 'quick-capture':
        setQuickCaptureOpen(true);
        break;
      case 'search':
        setSearchOpen(true);
        break;
      case 'recent':
        setRecentSheetOpen(true);
        break;
      case 'databases':
        setDatabasesSheetOpen(true);
        break;
      case 'graph':
        setRoute({ page: 'graph' });
        break;
      case 'vault':
        handleVaultAction();
        break;
      case 'focus':
        setFocusMode(!focusMode);
        break;
      case 'settings':
        setRoute({ page: 'settings' });
        break;
    }
  };

  const isSpacesActive =
    mobileMenuOpen ||
    route.page === 'space' ||
    route.page === 'document' ||
    route.page === 'whiteboard';

  const isDatabasesActive =
    databasesSheetOpen ||
    route.page === 'view' ||
    route.page === 'database' ||
    route.page === 'entity';

  const isActionActive = (id: MobileNavActionId): boolean => {
    switch (id) {
      case 'home':
        return route.page === 'home';
      case 'spaces':
        return isSpacesActive;
      case 'recent':
        return recentSheetOpen;
      case 'databases':
        return isDatabasesActive;
      case 'graph':
        return route.page === 'graph';
      case 'vault':
        return vaultEnabled && isVaultUnlocked;
      case 'focus':
        return focusMode;
      case 'settings':
        return route.page === 'settings';
      default:
        return false;
    }
  };

  return (
    <>
      <nav
        className="zurea-no-print md:hidden shrink-0 border-t grid items-center gap-2 px-2 pt-1.5"
        style={{
          gridTemplateColumns: `repeat(${navConfig.items.length}, minmax(0, 1fr))`,
          paddingBottom: 'max(0.5rem, var(--safe-bottom, env(safe-area-inset-bottom, 0px)))',
          paddingLeft: 'max(0.5rem, var(--safe-left, env(safe-area-inset-left, 0px)))',
          paddingRight: 'max(0.5rem, var(--safe-right, env(safe-area-inset-right, 0px)))',
          background: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
        aria-label="Navegação principal"
      >
        {navConfig.items.map((id) => {
          const meta = getMobileNavActionMeta(id);
          const active = isActionActive(id);

          if (id === 'new-note') {
            return (
              <div key={id} className="flex flex-col items-center justify-center">
                <button
                  type="button"
                  onClick={handleCreateClick}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCreateSheetOpen(true);
                  }}
                  onTouchStart={handleCreateTouchStart}
                  onTouchEnd={handleCreateTouchEnd}
                  onTouchCancel={handleCreateTouchEnd}
                  aria-label="Criar nova nota (toque longo para mais opções)"
                  title="Nova nota · Toque longo para Captura Rápida"
                  className="min-w-[48px] min-h-[48px] w-12 h-12 rounded-[var(--ds-radius-control)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                  style={{
                    background: 'var(--accent)',
                    color: 'var(--accent-foreground, #ffffff)',
                  }}
                >
                  {renderMobileNavIcon('new-note', { size: 22 })}
                </button>
              </div>
            );
          }

          const showVaultDotOnSettings =
            id === 'settings' && vaultEnabled && !navConfig.items.includes('vault');

          return (
            <button
              key={id}
              type="button"
              onClick={() => handleActionClick(id)}
              onContextMenu={
                id === 'settings' && vaultEnabled
                  ? (e) => {
                      e.preventDefault();
                      handleVaultAction();
                    }
                  : undefined
              }
              aria-label={meta.label}
              aria-current={active ? 'page' : undefined}
              title={meta.label}
              className={`relative min-h-[48px] min-w-[48px] flex flex-col items-center justify-center gap-1 rounded-[var(--ds-radius-control)] transition-colors cursor-pointer ${
                active ? 'font-semibold' : 'text-[var(--text-secondary)] active:bg-[var(--bg-hover)]'
              }`}
              style={
                active
                  ? {
                      color:
                        id === 'vault' && isVaultUnlocked ? '#10b981' : 'var(--accent)',
                    }
                  : undefined
              }
            >
              <div className="relative flex items-center justify-center">
                {renderMobileNavIcon(id, {
                  size: 20,
                  strokeWidth: active ? 2.2 : 1.85,
                  vaultUnlocked: isVaultUnlocked,
                })}
                {showVaultDotOnSettings && (
                  <span
                    className="absolute -top-1 -right-1.5 w-3.5 h-3.5 rounded-full flex items-center justify-center border"
                    style={{
                      background: 'var(--bg-sidebar)',
                      borderColor: 'var(--border-subtle)',
                      color: isVaultUnlocked ? '#10b981' : 'var(--text-muted)',
                    }}
                  >
                    {isVaultUnlocked ? <Unlock size={8} /> : <Lock size={8} />}
                  </span>
                )}
                {id === 'vault' && vaultEnabled && isVaultUnlocked && (
                  <span
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500"
                    aria-hidden="true"
                  />
                )}
              </div>
              {navConfig.showLabels && (
                <span className="text-[0.75rem] leading-none truncate max-w-full px-0.5">
                  {meta.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Long-press Quick Create Bottom Sheet */}
      <MobileBottomSheet
        open={createSheetOpen}
        onClose={() => setCreateSheetOpen(false)}
        title="Criar ou Capturar"
        subtitle="Escolha uma ação rápida"
      >
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setCreateSheetOpen(false);
              handleQuickNewNote();
            }}
            className="w-full min-h-[48px] flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-left hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <FilePlus2 size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">Nova Nota</div>
              <div className="text-[12px] text-[var(--text-muted)]">
                Abre uma página em branco no espaço atual
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateSheetOpen(false);
              setQuickCaptureOpen(true);
            }}
            className="w-full min-h-[48px] flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-left hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--surface-2)', color: 'var(--text-primary)' }}
            >
              <Zap size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Captura Rápida (Scratchpad)
              </div>
              <div className="text-[12px] text-[var(--text-muted)]">
                Anote ideias sem sair de onde está
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateSheetOpen(false);
              openOrCreateDailyNote(undefined, { preferredSpaceId: dailyNotesSpaceId });
            }}
            className="w-full min-h-[48px] flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-left hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--surface-2)', color: 'var(--text-primary)' }}
            >
              <CalendarCheck size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Nota de Hoje
              </div>
              <div className="text-[12px] text-[var(--text-muted)]">
                Abre ou cria a nota diária de hoje
              </div>
            </div>
          </button>
        </div>
      </MobileBottomSheet>

      {/* Recent Notes Bottom Sheet (strictly filtered for Vault zero-leak) */}
      <MobileBottomSheet
        open={recentSheetOpen}
        onClose={() => setRecentSheetOpen(false)}
        title="Notas Recentes"
        subtitle="Últimas páginas editadas"
      >
        {recentDocs.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-[var(--text-muted)] space-y-2">
            <Clock size={22} className="mx-auto opacity-50" />
            <p>Nenhuma nota recente disponível.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {recentDocs.map((doc) => {
              const sp = spaces.find((s) => s.id === doc.spaceId);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setRecentSheetOpen(false);
                    setRoute({ page: 'document', id: doc.id });
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[15px]"
                    style={{ background: 'var(--bg-subtle)' }}
                  >
                    {doc.icon || <FileText size={15} className="text-[var(--text-muted)]" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {doc.title || 'Sem título'}
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                      {sp ? sp.name : 'Privado'} ·{' '}
                      {doc.updatedAt
                        ? new Date(doc.updatedAt).toLocaleDateString('pt-BR')
                        : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </MobileBottomSheet>

      {/* Databases Bottom Sheet (strictly filtered for Vault zero-leak) */}
      <MobileBottomSheet
        open={databasesSheetOpen}
        onClose={() => setDatabasesSheetOpen(false)}
        title="Bases de Dados"
        subtitle={`${visibleDatabases.length} base(s) disponível(is)`}
      >
        {visibleDatabases.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-[var(--text-muted)] space-y-2">
            <DbIcon size={22} className="mx-auto opacity-50" />
            <p>Nenhuma base de dados disponível.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {visibleDatabases.map((db) => {
              const sp = spaces.find((s) => s.id === db.spaceId);
              const firstView = views.find((v) => v.databaseId === db.id);
              return (
                <button
                  key={db.id}
                  type="button"
                  onClick={() => {
                    setDatabasesSheetOpen(false);
                    if (firstView) {
                      setRoute({ page: 'view', id: firstView.id });
                    } else {
                      setRoute({ page: 'database', id: db.id, tab: 'fields' });
                    }
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[15px]"
                    style={{
                      background: db.color ? `${db.color}20` : 'var(--bg-subtle)',
                      color: db.color || 'var(--text-primary)',
                    }}
                  >
                    {db.icon || <DbIcon size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {db.name}
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                      {sp ? sp.name : 'Workspace'}
                      {firstView ? ` · ${firstView.name}` : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </MobileBottomSheet>
    </>
  );
};
