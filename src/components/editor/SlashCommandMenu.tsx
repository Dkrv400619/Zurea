import React from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { MobileBottomSheet } from '../MobileBottomSheet';

export interface SlashMenuItem {
  id: string;
  group: string;
  label: string;
  keywords?: string;
  icon: React.ReactNode;
  command: () => void;
}

export interface SlashMenuCategory {
  id: string;
  label: string;
  icon: React.ReactNode;
  items: SlashMenuItem[];
}

export interface SlashCommandMenuProps {
  open: boolean;
  isMobile: boolean;
  top: number;
  left: number;
  containerWidth: number;
  query: string;
  isSearchMode: boolean;
  allItems: SlashMenuItem[];
  filteredItems: SlashMenuItem[];
  categories: SlashMenuCategory[];
  activeIndex: number;
  activeCatId: string | null;
  activeCategoryObj: SlashMenuCategory | null;
  subFocused: boolean;
  subIndex: number;
  mobileQuery: string;
  mobileExpandedCatId: string | null;
  slashListRef: React.RefObject<HTMLDivElement | null>;
  onHoverCategory: (idx: number, catId: string) => void;
  onClickCategory: (idx: number, catId: string) => void;
  onHoverSubItem: (subIdx: number) => void;
  onHoverFilteredItem: (idx: number) => void;
  onRunCommand: (cmd: () => void) => void;
  onCloseMobile: () => void;
  onChangeMobileQuery: (q: string) => void;
  onToggleMobileCat: (catId: string) => void;
}

export const SlashCommandMenu: React.FC<SlashCommandMenuProps> = React.memo(
  ({
    open,
    isMobile,
    top,
    left,
    containerWidth,
    query,
    isSearchMode,
    allItems,
    filteredItems,
    categories,
    activeIndex,
    activeCatId,
    activeCategoryObj,
    subFocused,
    subIndex,
    mobileQuery,
    mobileExpandedCatId,
    slashListRef,
    onHoverCategory,
    onClickCategory,
    onHoverSubItem,
    onHoverFilteredItem,
    onRunCommand,
    onCloseMobile,
    onChangeMobileQuery,
    onToggleMobileCat,
  }) => {
    const flipSubmenuLeft = left + 256 + 272 > containerWidth;
    let lastGroup = '';

    return (
      <>
        {/* Desktop Floating Hover-Submenu / Filtered List */}
        {open && !isMobile && filteredItems.length > 0 && (
          <div
            data-slash-menu="true"
            className="absolute z-30"
            style={{ top, left }}
          >
            {!isSearchMode ? (
              <div className="relative flex items-start">
                {/* Root Category List */}
                <div
                  className="w-60 py-1.5 rounded-xl border"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center justify-between">
                    <span>Inserir bloco</span>
                    <span className="font-normal normal-case opacity-75">Passe o mouse</span>
                  </div>
                  <div ref={slashListRef} className="max-h-80 overflow-y-auto px-1.5 space-y-0.5">
                    {categories.map((cat, idx) => {
                      const isActive = activeCatId === cat.id || (!activeCatId && idx === activeIndex);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          data-slash-idx={idx}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => onHoverCategory(idx, cat.id)}
                          onClick={() => onClickCategory(idx, cat.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-secondary)] shrink-0">
                              {cat.icon}
                            </span>
                            <span className="text-[13px] truncate">{cat.label}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0 text-[var(--text-muted)]">
                            <span className="text-[10.5px] tabular-nums opacity-70">
                              {cat.items.length}
                            </span>
                            <ChevronRight size={14} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hover Flyout Submenu */}
                {activeCategoryObj && (
                  <div
                    className={`absolute top-0 w-64 py-1.5 rounded-xl border ${
                      flipSubmenuLeft ? 'right-full mr-1.5' : 'left-full ml-1.5'
                    }`}
                    style={{
                      background: 'var(--toolbar-bg)',
                      borderColor: 'var(--toolbar-border)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    <div className="px-2.5 pt-1 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {activeCategoryObj.label}
                    </div>
                    <div className="max-h-80 overflow-y-auto px-1.5 space-y-0.5">
                      {(() => {
                        let lastSubGroup = '';
                        const showSubGroupHeaders = activeCategoryObj.id === 'colors';
                        return activeCategoryObj.items.map((item, subIdx) => {
                          const showHeader = showSubGroupHeaders && item.group !== lastSubGroup;
                          lastSubGroup = item.group;
                          const highlighted = subFocused && subIdx === subIndex;
                          return (
                            <React.Fragment key={item.id}>
                              {showHeader && (
                                <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                  {item.group}
                                </div>
                              )}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() => onHoverSubItem(subIdx)}
                                onClick={() => onRunCommand(item.command)}
                                className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                                  highlighted
                                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <span className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-secondary)] shrink-0">
                                  {item.icon}
                                </span>
                                <span className="text-[13px] truncate">{item.label}</span>
                              </button>
                            </React.Fragment>
                          );
                        });
                      })()}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Filtered Search Results */
              <div
                className="w-72 py-1.5 rounded-xl border overflow-hidden"
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div ref={slashListRef} className="max-h-80 overflow-y-auto px-1.5">
                  {filteredItems.map((item, idx) => {
                    const showGroupHeader = item.group !== lastGroup;
                    lastGroup = item.group;
                    return (
                      <React.Fragment key={item.id}>
                        {showGroupHeader && (
                          <div className="px-2 pt-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            {item.group}
                          </div>
                        )}
                        <button
                          type="button"
                          data-slash-idx={idx}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => onRunCommand(item.command)}
                          onMouseEnter={() => onHoverFilteredItem(idx)}
                          className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                            idx === activeIndex
                              ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <span className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-secondary)] shrink-0">
                            {item.icon}
                          </span>
                          <span className="text-[13px] truncate">{item.label}</span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mobile Slash Menu Bottom Sheet */}
        <MobileBottomSheet
          open={open && isMobile}
          onClose={onCloseMobile}
          title="Inserir bloco"
          maxHeight="76dvh"
        >
          {(() => {
            const q = (mobileQuery || query).trim().toLowerCase();
            const items = allItems.filter(
              (it) =>
                !q ||
                it.label.toLowerCase().includes(q) ||
                (it.keywords ?? '').toLowerCase().includes(q) ||
                it.group.toLowerCase().includes(q)
            );
            const mobileGroups = Array.from(new Set(items.map((it) => it.group)));
            return (
              <div className="space-y-3">
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                >
                  <Search size={15} className="text-[var(--text-muted)] shrink-0" />
                  <input
                    type="search"
                    value={mobileQuery}
                    onChange={(e) => onChangeMobileQuery(e.target.value)}
                    placeholder="Filtrar blocos (IA, H1, lista, callout, cor...)"
                    className="flex-1 bg-transparent outline-none text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                {!q ? (
                  <div className="space-y-1.5">
                    {categories.map((cat) => {
                      const expanded = mobileExpandedCatId === cat.id;
                      return (
                        <div
                          key={cat.id}
                          className="rounded-2xl border overflow-hidden"
                          style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                        >
                          <button
                            type="button"
                            onClick={() => onToggleMobileCat(cat.id)}
                            className="w-full min-h-[46px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left active:bg-[var(--bg-hover)] cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-canvas)] text-[var(--accent)] shrink-0">
                                {cat.icon}
                              </span>
                              <span className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                                {cat.label}
                              </span>
                            </span>
                            <span className="flex items-center gap-1.5 text-[var(--text-muted)] shrink-0">
                              <span className="text-[11.5px] tabular-nums">{cat.items.length}</span>
                              {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </span>
                          </button>

                          {expanded && (
                            <div
                              className="p-2 pt-1.5 grid grid-cols-2 gap-1.5 border-t"
                              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                            >
                              {cat.items.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => onRunCommand(item.command)}
                                  className="min-h-[44px] flex items-center gap-2 px-2.5 py-2 rounded-xl text-left active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                                  style={{ background: 'var(--surface-1)' }}
                                >
                                  <span className="w-6 h-6 flex items-center justify-center rounded-lg text-[var(--accent)] shrink-0">
                                    {item.icon}
                                  </span>
                                  <span className="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
                                    {item.label}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : items.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
                    Nenhum bloco encontrado para &ldquo;{q}&rdquo;.
                  </p>
                ) : (
                  mobileGroups.map((grp) => {
                    const catItems = items.filter((it) => it.group === grp);
                    if (catItems.length === 0) return null;
                    return (
                      <div key={grp} className="space-y-1.5">
                        <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          {grp}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {catItems.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onRunCommand(item.command)}
                              className="min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-left active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                              style={{ background: 'var(--surface-1)' }}
                            >
                              <span className="w-6 h-6 flex items-center justify-center rounded-lg text-[var(--accent)] shrink-0">
                                {item.icon}
                              </span>
                              <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                                {item.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })()}
        </MobileBottomSheet>
      </>
    );
  }
);

SlashCommandMenu.displayName = 'SlashCommandMenu';
