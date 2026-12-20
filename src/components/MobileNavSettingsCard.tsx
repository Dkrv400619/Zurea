import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Database,
  FolderTree,
  Home,
  Lock,
  Maximize2,
  Network,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Smartphone,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_MOBILE_NAV_ITEMS,
  getMobileNavActionMeta,
  MOBILE_NAV_CATALOG,
  MOBILE_NAV_MAX_ITEMS,
  MOBILE_NAV_MIN_ITEMS,
  MobileNavActionId,
  MobileNavConfig,
  sanitizeMobileNavConfig,
} from '../core/navigation/mobileNavConfig';
import { CardHelpTip } from './CardHelpTip';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';

export function renderMobileNavIcon(
  id: MobileNavActionId,
  opts?: { size?: number; strokeWidth?: number; vaultUnlocked?: boolean }
): React.ReactNode {
  const size = opts?.size ?? 18;
  const strokeWidth = opts?.strokeWidth ?? 1.95;

  switch (id) {
    case 'home':
      return <Home size={size} strokeWidth={strokeWidth} />;
    case 'spaces':
      return <FolderTree size={size} strokeWidth={strokeWidth} />;
    case 'new-note':
      return <Plus size={size + 2} strokeWidth={2.35} />;
    case 'quick-capture':
      return <Zap size={size} strokeWidth={strokeWidth} />;
    case 'search':
      return <Search size={size} strokeWidth={strokeWidth} />;
    case 'recent':
      return <Clock size={size} strokeWidth={strokeWidth} />;
    case 'databases':
      return <Database size={size} strokeWidth={strokeWidth} />;
    case 'graph':
      return <Network size={size} strokeWidth={strokeWidth} />;
    case 'vault':
      return opts?.vaultUnlocked ? (
        <Unlock size={size} strokeWidth={strokeWidth} />
      ) : (
        <Lock size={size} strokeWidth={strokeWidth} />
      );
    case 'focus':
      return <Maximize2 size={size} strokeWidth={strokeWidth} />;
    case 'settings':
      return <Settings size={size} strokeWidth={strokeWidth} />;
  }
}

export const MobileNavSettingsCard: React.FC = () => {
  const rawMobileNav = useWorkspaceSyncStore((s) => s.settings?.mobileNav);
  const updateSettings = useWorkspaceSyncStore((s) => s.updateSettings);

  const config = sanitizeMobileNavConfig(rawMobileNav);
  const activeSet = new Set(config.items);
  const availableItems = MOBILE_NAV_CATALOG.filter((item) => !activeSet.has(item.id));
  const atMin = config.items.length <= MOBILE_NAV_MIN_ITEMS;
  const atMax = config.items.length >= MOBILE_NAV_MAX_ITEMS;

  const commit = (next: Omit<MobileNavConfig, 'updatedAt'>) => {
    const sanitized = sanitizeMobileNavConfig({
      ...next,
      updatedAt: Date.now(),
    });
    updateSettings({
      mobileNav: {
        ...sanitized,
        updatedAt: Date.now(),
      },
    });
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= config.items.length) return;
    const next = [...config.items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    commit({ items: next, showLabels: config.showLabels });
  };

  const handleRemove = (id: MobileNavActionId) => {
    if (atMin) return;
    commit({
      items: config.items.filter((item) => item !== id),
      showLabels: config.showLabels,
    });
  };

  const handleAdd = (id: MobileNavActionId) => {
    if (atMax || activeSet.has(id)) return;
    commit({
      items: [...config.items, id],
      showLabels: config.showLabels,
    });
  };

  const handleToggleLabels = () => {
    commit({
      items: config.items,
      showLabels: !config.showLabels,
    });
  };

  const handleResetDefault = () => {
    commit({
      items: [...DEFAULT_MOBILE_NAV_ITEMS],
      showLabels: true,
    });
  };

  const missingSpaces = !activeSet.has('spaces');

  return (
    <section
      className="p-4 sm:p-5 rounded-2xl border space-y-4 overflow-hidden"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Smartphone size={16} />
          </div>
          <h2 className="text-[14px] font-bold text-[var(--text-primary)] truncate">
            Barra Inferior (Celular)
          </h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleResetDefault}
            title="Restaurar padrão"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <RotateCcw size={12} />
            <span className="hidden sm:inline">Restaurar</span>
          </button>
          <CardHelpTip text={`Escolha entre ${MOBILE_NAV_MIN_ITEMS} e ${MOBILE_NAV_MAX_ITEMS} atalhos e organize a ordem da barra inferior em telas mobile.`} />
        </div>
      </div>

      {/* Live Preview */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Prévia ao vivo
        </div>
        <div
          className="rounded-2xl border p-3 flex flex-col items-center"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="w-full max-w-[360px] rounded-2xl border shadow-xs overflow-hidden"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="grid items-center px-1.5 py-1.5"
              style={{ gridTemplateColumns: `repeat(${config.items.length}, minmax(0, 1fr))` }}
            >
              {config.items.map((id, idx) => {
                const meta = getMobileNavActionMeta(id);
                const isNewNote = id === 'new-note';
                const isFirstActive = idx === 0 && !isNewNote;

                if (isNewNote) {
                  return (
                    <div key={id} className="flex flex-col items-center justify-center gap-0.5 py-0.5">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shadow-xs"
                        style={{
                          background: 'var(--accent)',
                          color: 'var(--accent-foreground, #ffffff)',
                        }}
                      >
                        {renderMobileNavIcon(id, { size: 17 })}
                      </span>
                      {config.showLabels && (
                        <span className="text-[9.5px] font-medium text-[var(--text-secondary)] leading-none truncate max-w-full">
                          {meta.label}
                        </span>
                      )}
                    </div>
                  );
                }

                return (
                  <div
                    key={id}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl ${
                      isFirstActive ? 'font-semibold' : 'text-[var(--text-muted)]'
                    }`}
                    style={isFirstActive ? { color: 'var(--accent)' } : undefined}
                  >
                    {renderMobileNavIcon(id, { size: 18 })}
                    {config.showLabels && (
                      <span className="text-[10px] leading-none truncate max-w-full px-0.5">
                        {meta.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {missingSpaces && (
            <p className="text-[11px] text-[var(--text-muted)] mt-2 text-center">
              Como <strong>Espaços</strong> não está na barra inferior, o botão de menu (☰) aparecerá automaticamente no topo das telas mobile.
            </p>
          )}
        </div>
      </div>

      {/* Show Labels Toggle */}
      <div
        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <div className="text-[13px] font-semibold text-[var(--text-primary)]">
            Exibir rótulos abaixo dos ícones
          </div>
          <div className="text-[11.5px] text-[var(--text-secondary)]">
            Desative para uma barra inferior ainda mais compacta com apenas ícones.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.showLabels}
          aria-label="Exibir rótulos abaixo dos ícones"
          onClick={handleToggleLabels}
          className="w-10 h-5.5 rounded-full transition-colors relative shrink-0 cursor-pointer"
          style={{ background: config.showLabels ? 'var(--accent)' : 'var(--border-strong)' }}
        >
          <span
            className="block w-4 h-4 rounded-full bg-white shadow-xs transition-transform"
            style={{ transform: config.showLabels ? 'translateX(20px)' : 'translateX(3px)' }}
          />
        </button>
      </div>

      {/* Active Buttons List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-[12px] font-semibold text-[var(--text-primary)]">
            Botões Ativos ({config.items.length}/{MOBILE_NAV_MAX_ITEMS})
          </div>
          {atMin && (
            <span className="text-[11px] text-[var(--text-muted)]">
              Mínimo de {MOBILE_NAV_MIN_ITEMS} botões atingido
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          {config.items.map((id, idx) => {
            const meta = getMobileNavActionMeta(id);
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={
                      meta.accentHighlight
                        ? {
                            background: 'var(--accent)',
                            color: 'var(--accent-foreground, #ffffff)',
                          }
                        : {
                            background: 'var(--bg-subtle)',
                            color: 'var(--text-primary)',
                          }
                    }
                  >
                    {renderMobileNavIcon(id, { size: 16 })}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                      {meta.label}
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                      {meta.description}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    aria-label={`Mover ${meta.label} para cima`}
                    title="Mover para cima"
                    className="w-8 h-8 rounded-lg border flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === config.items.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    aria-label={`Mover ${meta.label} para baixo`}
                    title="Mover para baixo"
                    className="w-8 h-8 rounded-lg border flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={atMin}
                    onClick={() => handleRemove(id)}
                    aria-label={`Remover ${meta.label}`}
                    title={atMin ? `Mínimo de ${MOBILE_NAV_MIN_ITEMS} itens obrigatório` : 'Remover'}
                    className="w-8 h-8 rounded-lg border flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Available Buttons Catalog */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[12px] font-semibold text-[var(--text-primary)]">
            Botões Disponíveis ({availableItems.length})
          </div>
          {atMax && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
              Limite de {MOBILE_NAV_MAX_ITEMS}/{MOBILE_NAV_MAX_ITEMS} atingido — remova um item para adicionar outro.
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {availableItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border min-w-0 overflow-hidden"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  {renderMobileNavIcon(item.id, { size: 15 })}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {item.description}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={atMax}
                onClick={() => handleAdd(item.id)}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Plus size={12} /> Add
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
