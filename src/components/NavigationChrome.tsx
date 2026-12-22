import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Copy,
  PanelLeft,
  PanelTop,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useVaultStore } from '../store/stores/useVaultStore';
import {
  isRouteValid,
  NavDataSnapshot,
  resolveBreadcrumbs,
  resolveRouteMeta,
} from '../utils/navMeta';

interface TabContextMenuState {
  tabId: string;
  x: number;
  y: number;
}

interface HistoryMenuState {
  direction: 'back' | 'forward';
  x: number;
  y: number;
}

export const NavigationChrome: React.FC = () => {
  const route = useNavigationStore((s) => s.route);
  const tabs = useNavigationStore((s) => s.tabs);
  const activeTabId = useNavigationStore((s) => s.activeTabId);
  const closedTabs = useNavigationStore((s) => s.closedTabs);
  const focusMode = useNavigationStore((s) => s.focusMode);
  const navigateTo = useNavigationStore((s) => s.navigateTo);
  const goBack = useNavigationStore((s) => s.goBack);
  const goForward = useNavigationStore((s) => s.goForward);
  const jumpToHistoryIndex = useNavigationStore((s) => s.jumpToHistoryIndex);
  const activateTab = useNavigationStore((s) => s.activateTab);
  const openNewTab = useNavigationStore((s) => s.openNewTab);
  const closeTab = useNavigationStore((s) => s.closeTab);
  const closeOtherTabs = useNavigationStore((s) => s.closeOtherTabs);
  const closeTabsToRight = useNavigationStore((s) => s.closeTabsToRight);
  const duplicateTab = useNavigationStore((s) => s.duplicateTab);
  const togglePinTab = useNavigationStore((s) => s.togglePinTab);
  const reopenClosedTab = useNavigationStore((s) => s.reopenClosedTab);
  const setSearchOpen = useNavigationStore((s) => s.setSearchOpen);

  const spaces = useKnowledgeStore((s) => s.spaces);
  const documents = useKnowledgeStore((s) => s.documents);
  const whiteboards = useKnowledgeStore((s) => s.whiteboards);
  const databases = useDatabaseStore((s) => s.databases);
  const entities = useDatabaseStore((s) => s.entities);
  const views = useDatabaseStore((s) => s.views);

  const showTabBar = useWorkspaceSyncStore((s) => Boolean(s.settings?.showTabBar));
  const updateSettings = useWorkspaceSyncStore((s) => s.updateSettings);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);

  const [tabMenu, setTabMenu] = useState<TabContextMenuState | null>(null);
  const [historyMenu, setHistoryMenu] = useState<HistoryMenuState | null>(null);
  const tabScrollRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const navSwipeRef = useRef<{ x: number; y: number } | null>(null);

  const data: NavDataSnapshot = useMemo(
    () => ({ spaces, documents, databases, entities, views, whiteboards, isVaultUnlocked }),
    [spaces, documents, databases, entities, views, whiteboards, isVaultUnlocked]
  );

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!tabMenu && !historyMenu) return;
    const onDown = () => {
      setTabMenu(null);
      setHistoryMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTabMenu(null);
        setHistoryMenu(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [tabMenu, historyMenu]);

  if (focusMode) return null;

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const history = activeTab?.history ?? [route];
  const historyIndex = activeTab?.historyIndex ?? 0;

  // Find nearest valid back & forward entries
  let prevValidIndex = -1;
  for (let i = historyIndex - 1; i >= 0; i--) {
    if (isRouteValid(history[i], data)) {
      prevValidIndex = i;
      break;
    }
  }
  let nextValidIndex = -1;
  for (let i = historyIndex + 1; i < history.length; i++) {
    if (isRouteValid(history[i], data)) {
      nextValidIndex = i;
      break;
    }
  }

  const prevMeta = prevValidIndex >= 0 ? resolveRouteMeta(history[prevValidIndex], data) : null;
  const nextMeta = nextValidIndex >= 0 ? resolveRouteMeta(history[nextValidIndex], data) : null;

  const backHistoryItems: Array<{ index: number; title: string; icon: string }> = [];
  for (let i = historyIndex - 1; i >= 0 && backHistoryItems.length < 8; i--) {
    if (isRouteValid(history[i], data)) {
      const m = resolveRouteMeta(history[i], data);
      backHistoryItems.push({ index: i, title: m.title, icon: m.icon });
    }
  }

  const forwardHistoryItems: Array<{ index: number; title: string; icon: string }> = [];
  for (let i = historyIndex + 1; i < history.length && forwardHistoryItems.length < 8; i++) {
    if (isRouteValid(history[i], data)) {
      const m = resolveRouteMeta(history[i], data);
      forwardHistoryItems.push({ index: i, title: m.title, icon: m.icon });
    }
  }

  const breadcrumbs = resolveBreadcrumbs(route, data);
  const mobileParent = breadcrumbs.length >= 2 ? breadcrumbs[breadcrumbs.length - 2] : null;
  const mobileCurrent = breadcrumbs[breadcrumbs.length - 1];

  const openHistoryMenu = (
    direction: 'back' | 'forward',
    rect: DOMRect
  ) => {
    const list = direction === 'back' ? backHistoryItems : forwardHistoryItems;
    if (list.length === 0) return;
    setTabMenu(null);
    setHistoryMenu({
      direction,
      x: Math.max(8, Math.min(rect.left, window.innerWidth - 260)),
      y: rect.bottom + 4,
    });
  };

  const startLongPress = (
    direction: 'back' | 'forward',
    el: HTMLElement
  ) => {
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      openHistoryMenu(direction, el.getBoundingClientRect());
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const contextTab = tabMenu ? tabs.find((t) => t.id === tabMenu.tabId) ?? null : null;

  return (
    <div className="zurea-no-print shrink-0 flex flex-col select-none max-w-full overflow-x-hidden">
      {/* 1. Optional Obsidian/VS Code-style Tab Bar (Desktop only, auto-hidden in Focus Mode & Mobile) */}
      {showTabBar && (
        <div
          className="hidden md:flex items-stretch h-9 border-b min-w-0"
          style={{
            background: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            ref={tabScrollRef}
            onWheel={(e) => {
              const el = tabScrollRef.current;
              if (!el || Math.abs(e.deltaY) === 0) return;
              el.scrollLeft += e.deltaY;
            }}
            className="flex-1 min-w-0 flex items-stretch overflow-x-auto no-scrollbar"
          >
            {tabs.map((tab) => {
              const active = tab.id === activeTabId;
              const meta = resolveRouteMeta(tab.route, data);
              return (
                <div
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => activateTab(tab.id)}
                  onAuxClick={(e) => {
                    if (e.button === 1 && !tab.pinned) {
                      e.preventDefault();
                      closeTab(tab.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setHistoryMenu(null);
                    setTabMenu({
                      tabId: tab.id,
                      x: Math.min(e.clientX, window.innerWidth - 220),
                      y: Math.min(e.clientY, window.innerHeight - 240),
                    });
                  }}
                  title={tab.pinned ? `${meta.title} (Fixada)` : meta.title}
                  className={`group relative flex items-center gap-1.5 border-r text-[12px] transition-colors cursor-pointer shrink-0 ${
                    tab.pinned ? 'px-2.5 max-w-[110px]' : 'px-3 min-w-[118px] max-w-[196px]'
                  } ${
                    active
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: active ? 'var(--bg-canvas)' : 'transparent',
                  }}
                >
                  {/* Active Accent Top Bar */}
                  {active && (
                    <span
                      className="absolute top-0 left-0 right-0 h-[2px]"
                      style={{ background: 'var(--accent)' }}
                    />
                  )}

                  <span className="text-[13px] leading-none shrink-0">{meta.icon}</span>

                  {tab.pinned ? (
                    <Pin
                      size={11}
                      className="shrink-0 opacity-65"
                      style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                    />
                  ) : (
                    <>
                      <span className="truncate flex-1 min-w-0">{meta.title}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          closeTab(tab.id);
                        }}
                        title="Fechar aba (Alt+W)"
                        aria-label={`Fechar aba ${meta.title}`}
                        className={`p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-opacity cursor-pointer shrink-0 ${
                          active ? 'opacity-70 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <X size={12} />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* New Tab (+) button */}
          <button
            type="button"
            onClick={(e) => {
              if (e.shiftKey) {
                setSearchOpen(true);
              } else {
                openNewTab({ page: 'home' });
              }
            }}
            title="Nova aba (Clique: Início · Shift+Clique: Busca rápida)"
            aria-label="Abrir nova aba"
            className="w-9 shrink-0 flex items-center justify-center border-l text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Plus size={14} />
          </button>
        </div>
      )}

      {/* 2. Browser Navigation Bar: Sidebar trigger + Back / Forward + Clickable Breadcrumbs + Swipe shortcuts on mobile */}
      <div
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          navSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!navSwipeRef.current) return;
          const start = navSwipeRef.current;
          navSwipeRef.current = null;
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (dy > 48 && dy > Math.abs(dx) * 1.2) {
            setSearchOpen(true);
            return;
          }
          if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            if (dx > 0) {
              window.dispatchEvent(new CustomEvent('zurea:open-mobile-drawer'));
            } else {
              window.dispatchEvent(new CustomEvent('zurea:open-ai-assistant', { detail: { tab: 'chat' } }));
            }
          }
        }}
        className={`${
          route.page === 'document' ? 'hidden md:flex' : 'flex'
        } h-10 md:h-9 px-2 sm:px-3.5 border-b items-center justify-between gap-2 min-w-0 select-none`}
        style={{
          background: 'var(--bg-canvas)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Sidebar Button (Mobile) + Back / Forward Buttons */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('zurea:open-mobile-drawer'))}
            title="Abrir barra lateral (Espaços)"
            aria-label="Abrir barra lateral"
            className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] cursor-pointer transition-colors"
          >
            <PanelLeft size={18} />
          </button>
          <button
            type="button"
            disabled={prevValidIndex < 0}
            onClick={() => goBack((r) => isRouteValid(r, data))}
            onContextMenu={(e) => {
              e.preventDefault();
              openHistoryMenu('back', e.currentTarget.getBoundingClientRect());
            }}
            onTouchStart={(e) => startLongPress('back', e.currentTarget)}
            onTouchEnd={cancelLongPress}
            onTouchCancel={cancelLongPress}
            title={
              prevMeta
                ? `Voltar para "${prevMeta.title}" (Alt+← · Clique direito para histórico)`
                : 'Voltar (Alt+←)'
            }
            aria-label="Voltar"
            className={`p-1.5 rounded-md transition-colors ${
              prevValidIndex >= 0
                ? 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                : 'text-[var(--text-muted)] opacity-35 cursor-not-allowed'
            }`}
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            disabled={nextValidIndex < 0}
            onClick={() => goForward((r) => isRouteValid(r, data))}
            onContextMenu={(e) => {
              e.preventDefault();
              openHistoryMenu('forward', e.currentTarget.getBoundingClientRect());
            }}
            onTouchStart={(e) => startLongPress('forward', e.currentTarget)}
            onTouchEnd={cancelLongPress}
            onTouchCancel={cancelLongPress}
            title={
              nextMeta
                ? `Avançar para "${nextMeta.title}" (Alt+→ · Clique direito para histórico)`
                : 'Avançar (Alt+→)'
            }
            aria-label="Avançar"
            className={`p-1.5 rounded-md transition-colors ${
              nextValidIndex >= 0
                ? 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                : 'text-[var(--text-muted)] opacity-35 cursor-not-allowed'
            }`}
          >
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="w-px h-4 shrink-0" style={{ background: 'var(--border-subtle)' }} />

        {/* Desktop Full Clickable Breadcrumbs */}
        <nav
          aria-label="Breadcrumb"
          className="hidden md:flex items-center gap-1 min-w-0 flex-1 overflow-hidden text-[12.5px]"
        >
          {breadcrumbs.map((seg, idx) => (
            <React.Fragment key={seg.id}>
              {idx > 0 && (
                <ChevronRight size={12} className="text-[var(--text-muted)] shrink-0 opacity-70" />
              )}
              {seg.route && !seg.isCurrent ? (
                <button
                  type="button"
                  onClick={(e) =>
                    navigateTo(seg.route!, { openInNewTab: e.ctrlKey || e.metaKey })
                  }
                  onAuxClick={(e) => {
                    if (e.button === 1 && seg.route) {
                      e.preventDefault();
                      navigateTo(seg.route, { openInNewTab: true });
                    }
                  }}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors min-w-0 max-w-[180px] cursor-pointer"
                  title={`${seg.label} (Ctrl+Clique para abrir em nova aba)`}
                >
                  {seg.icon && <span className="text-[12px] shrink-0">{seg.icon}</span>}
                  <span className="truncate">{seg.label}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 font-medium text-[var(--text-primary)] min-w-0 truncate">
                  {seg.icon && <span className="text-[12px] shrink-0">{seg.icon}</span>}
                  <span className="truncate">{seg.label}</span>
                </span>
              )}
            </React.Fragment>
          ))}
        </nav>

        {/* Mobile Condensed Breadcrumbs (... / Parent / Current) */}
        <nav
          aria-label="Breadcrumb mobile"
          className="flex md:hidden items-center gap-1 min-w-0 flex-1 overflow-hidden text-[12px]"
        >
          {breadcrumbs.length > 2 && (
            <>
              <span className="text-[var(--text-muted)] shrink-0">…</span>
              <ChevronRight size={11} className="text-[var(--text-muted)] shrink-0 opacity-70" />
            </>
          )}
          {mobileParent && (
            <>
              {mobileParent.route ? (
                <button
                  type="button"
                  onClick={() => navigateTo(mobileParent.route!)}
                  className="truncate max-w-[110px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  {mobileParent.label}
                </button>
              ) : (
                <span className="truncate max-w-[110px] text-[var(--text-secondary)] shrink-0">
                  {mobileParent.label}
                </span>
              )}
              <ChevronRight size={11} className="text-[var(--text-muted)] shrink-0 opacity-70" />
            </>
          )}
          {mobileCurrent && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] min-w-0 truncate">
              {mobileCurrent.icon && <span className="text-[12px] shrink-0">{mobileCurrent.icon}</span>}
              <span className="truncate">{mobileCurrent.label}</span>
            </span>
          )}
        </nav>

        {/* Right: Discreet Desktop Toggle for Tab Bar */}
        <button
          type="button"
          onClick={() => updateSettings({ showTabBar: !showTabBar })}
          title={showTabBar ? 'Ocultar barra de abas' : 'Exibir barra de abas'}
          aria-label={showTabBar ? 'Ocultar barra de abas' : 'Exibir barra de abas'}
          className={`hidden md:inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[11.5px] transition-colors cursor-pointer shrink-0 ${
            showTabBar
              ? 'bg-[var(--accent-soft)] text-[var(--text-active)] font-medium'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <PanelTop size={14} />
          <span className="hidden lg:inline">Abas</span>
        </button>
      </div>

      {/* History Right-Click / Long-Press Dropdown */}
      {historyMenu && (
        <div
          data-zurea-popover="open"
          onMouseDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-64 max-w-[calc(100vw-16px)] p-1.5 rounded-xl border space-y-0.5 backdrop-blur-md"
          style={{
            top: historyMenu.y,
            left: historyMenu.x,
            background: 'color-mix(in srgb, var(--toolbar-bg) 94%, transparent)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {historyMenu.direction === 'back' ? 'Histórico anterior' : 'Histórico posterior'}
          </div>
          {(historyMenu.direction === 'back' ? backHistoryItems : forwardHistoryItems).map(
            (item) => (
              <button
                key={`${historyMenu.direction}-${item.index}`}
                type="button"
                onClick={() => {
                  jumpToHistoryIndex(item.index);
                  setHistoryMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12.5px] text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <span className="text-[13px] shrink-0">{item.icon}</span>
                <span className="truncate">{item.title}</span>
              </button>
            )
          )}
        </div>
      )}

      {/* Tab Right-Click Context Menu */}
      {tabMenu && contextTab && (
        <div
          data-zurea-popover="open"
          onMouseDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 p-1.5 rounded-xl border space-y-0.5 backdrop-blur-md text-[12.5px]"
          style={{
            top: tabMenu.y,
            left: tabMenu.x,
            background: 'color-mix(in srgb, var(--toolbar-bg) 95%, transparent)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              togglePinTab(contextTab.id);
              setTabMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {contextTab.pinned ? <PinOff size={13} /> : <Pin size={13} />}
            <span>{contextTab.pinned ? 'Desafixar aba' : 'Fixar aba'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              duplicateTab(contextTab.id);
              setTabMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy size={13} />
            <span>Duplicar aba</span>
          </button>
          <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
          {!contextTab.pinned && (
            <button
              type="button"
              onClick={() => {
                closeTab(contextTab.id);
                setTabMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X size={13} />
              <span>Fechar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              closeOtherTabs(contextTab.id);
              setTabMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={13} className="opacity-60" />
            <span>Fechar outras abas</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeTabsToRight(contextTab.id);
              setTabMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ArrowRight size={13} className="opacity-60" />
            <span>Fechar abas à direita</span>
          </button>
          {closedTabs.length > 0 && (
            <>
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                type="button"
                onClick={() => {
                  reopenClosedTab();
                  setTabMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reabrir aba fechada</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
