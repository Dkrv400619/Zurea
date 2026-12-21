import React from 'react';
import { Lock, RotateCcw, ShieldOff } from 'lucide-react';
import {
  AppearanceFontFamily,
  DocumentDisplayPrefs,
  PageCoverHeight,
  PageTintId,
  PageWidthMode,
} from '../types/workspace';
import { getFontFamilyStack } from '../utils/appearance';

export const PAGE_TINT_OPTIONS: Array<{
  id: PageTintId;
  label: string;
  swatch: string;
  tintColor: string | null;
}> = [
  { id: 'default', label: 'Padrão', swatch: 'var(--bg-canvas)', tintColor: null },
  { id: 'warm', label: 'Papel', swatch: '#f59e0b', tintColor: '#f59e0b' },
  { id: 'ocean', label: 'Azul', swatch: '#3b82f6', tintColor: '#3b82f6' },
  { id: 'sage', label: 'Menta', swatch: '#10b981', tintColor: '#10b981' },
  { id: 'lavender', label: 'Lavanda', swatch: '#8b5cf6', tintColor: '#8b5cf6' },
  { id: 'amber', label: 'Terracota', swatch: '#ea580c', tintColor: '#ea580c' },
];

export function getPageTintStyle(tint?: PageTintId): string | undefined {
  if (!tint || tint === 'default') return undefined;
  const opt = PAGE_TINT_OPTIONS.find((o) => o.id === tint);
  if (!opt?.tintColor) return undefined;
  return `color-mix(in srgb, ${opt.tintColor} 5%, var(--bg-canvas))`;
}

export function getCoverHeightClass(height?: PageCoverHeight): string {
  switch (height) {
    case 'compact':
      return 'h-24 sm:h-28';
    case 'tall':
      return 'h-48 sm:h-60';
    case 'medium':
    default:
      return 'h-36 sm:h-44';
  }
}

export function getPageWidthClass(width?: PageWidthMode, isPeek?: boolean): string {
  if (isPeek && (!width || width === 'standard')) return 'max-w-2xl';
  switch (width) {
    case 'narrow':
      return 'max-w-[680px]';
    case 'wide':
      return 'max-w-[980px]';
    case 'full':
      return 'max-w-none';
    case 'standard':
    default:
      return 'max-w-[780px]';
  }
}

interface PagePersonalizationPopoverProps {
  prefs: DocumentDisplayPrefs | undefined;
  effectiveFontFamily: AppearanceFontFamily;
  effectiveFontSize: 'sm' | 'md' | 'lg';
  effectivePageWidth: PageWidthMode;
  showPropertiesToggle?: boolean;
  showCommentsToggle?: boolean;
  aiDisabled?: boolean;
  aiLockedByVault?: boolean;
  onToggleAiDisabled?: (disabled: boolean) => void;
  onUpdate: (next: DocumentDisplayPrefs | undefined) => void;
}

export const PagePersonalizationPopover: React.FC<PagePersonalizationPopoverProps> = ({
  prefs,
  effectiveFontFamily,
  effectiveFontSize,
  effectivePageWidth,
  showPropertiesToggle = true,
  showCommentsToggle = false,
  aiDisabled = false,
  aiLockedByVault = false,
  onToggleAiDisabled,
  onUpdate,
}) => {
  const hasOverride = Boolean(
    prefs &&
      (prefs.fontFamily ||
        prefs.fontSize ||
        prefs.pageWidth ||
        prefs.coverHeight ||
        (prefs.pageTint && prefs.pageTint !== 'default') ||
        prefs.hideIcon ||
        prefs.hideProperties ||
        prefs.hideComments ||
        prefs.readOnly)
  );

  const patch = (partial: Partial<DocumentDisplayPrefs>) => {
    onUpdate({ ...(prefs ?? {}), ...partial });
  };

  return (
    <div
      data-zurea-popover="open"
      className="zurea-popover-enter fixed sm:absolute right-3 sm:right-0 top-12 sm:top-9 z-40 w-[290px] max-w-[calc(100vw-24px)] max-h-[82vh] overflow-y-auto p-3.5 rounded-2xl border space-y-3.5"
      style={{
        background: 'var(--toolbar-bg)',
        borderColor: 'var(--toolbar-border)',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
          Personalizar página
        </span>
        {hasOverride && (
          <button
            type="button"
            onClick={() => onUpdate(undefined)}
            className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            <RotateCcw size={11} /> Padrão global
          </button>
        )}
      </div>

      {/* Tipografia */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[var(--text-muted)]">Tipografia</div>
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl"
          style={{ background: 'var(--bg-subtle)' }}
        >
          {(
            [
              { id: 'sans', label: 'Sans', sample: 'Ag' },
              { id: 'serif', label: 'Serif', sample: 'Ag' },
              { id: 'mono', label: 'Mono', sample: 'Ag' },
            ] as const
          ).map((opt) => {
            const active = effectiveFontFamily === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ fontFamily: opt.id })}
                className={`py-1.5 px-2 rounded-lg text-center transition-all cursor-pointer ${
                  active
                    ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={active ? { background: 'var(--bg-elevated)' } : undefined}
              >
                <div
                  className="text-[14px] leading-tight"
                  style={{ fontFamily: getFontFamilyStack(opt.id) }}
                >
                  {opt.sample}
                </div>
                <div className="text-[10.5px] mt-0.5">{opt.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tamanho da fonte */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[var(--text-muted)]">Tamanho da fonte</div>
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl"
          style={{ background: 'var(--bg-subtle)' }}
        >
          {(
            [
              { id: 'sm', label: 'Pequeno' },
              { id: 'md', label: 'Padrão' },
              { id: 'lg', label: 'Grande' },
            ] as const
          ).map((opt) => {
            const active = effectiveFontSize === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ fontSize: opt.id })}
                className={`py-1.5 rounded-lg text-[11.5px] transition-all cursor-pointer ${
                  active
                    ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={active ? { background: 'var(--bg-elevated)' } : undefined}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Largura da página */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[var(--text-muted)]">Largura da página</div>
        <div
          className="grid grid-cols-4 gap-1 p-1 rounded-xl"
          style={{ background: 'var(--bg-subtle)' }}
        >
          {(
            [
              { id: 'narrow', label: 'Estreita' },
              { id: 'standard', label: 'Padrão' },
              { id: 'wide', label: 'Larga' },
              { id: 'full', label: 'Total' },
            ] as const
          ).map((opt) => {
            const active = effectivePageWidth === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ pageWidth: opt.id })}
                className={`py-1.5 rounded-lg text-[11px] transition-all cursor-pointer ${
                  active
                    ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={active ? { background: 'var(--bg-elevated)' } : undefined}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Altura da capa */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[var(--text-muted)]">Altura da capa</div>
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl"
          style={{ background: 'var(--bg-subtle)' }}
        >
          {(
            [
              { id: 'compact', label: 'Compacta' },
              { id: 'medium', label: 'Média' },
              { id: 'tall', label: 'Alta' },
            ] as const
          ).map((opt) => {
            const active = (prefs?.coverHeight ?? 'medium') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ coverHeight: opt.id })}
                className={`py-1.5 rounded-lg text-[11px] transition-all cursor-pointer ${
                  active
                    ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={active ? { background: 'var(--bg-elevated)' } : undefined}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tom de papel / fundo sutil da página */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[var(--text-muted)]">Tom da página</div>
        <div className="grid grid-cols-6 gap-1.5">
          {PAGE_TINT_OPTIONS.map((opt) => {
            const active = (prefs?.pageTint ?? 'default') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.label}
                onClick={() => patch({ pageTint: opt.id })}
                className={`h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-transform ${
                  active ? 'scale-105 ring-2 ring-[var(--accent)]' : 'hover:scale-105'
                }`}
                style={{
                  background:
                    opt.tintColor
                      ? `color-mix(in srgb, ${opt.tintColor} 22%, var(--bg-canvas))`
                      : 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <span
                  className="w-3 h-3 rounded-full border"
                  style={{
                    background: opt.swatch,
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggles de elementos e modo leitura */}
      <div
        className="pt-2.5 border-t space-y-2 text-[12px]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <label className="flex items-center justify-between text-[var(--text-secondary)] cursor-pointer">
          <span>Exibir ícone da página</span>
          <input
            type="checkbox"
            checked={!prefs?.hideIcon}
            onChange={(e) => patch({ hideIcon: !e.target.checked })}
          />
        </label>
        {showPropertiesToggle && (
          <label className="flex items-center justify-between text-[var(--text-secondary)] cursor-pointer">
            <span>Exibir propriedades</span>
            <input
              type="checkbox"
              checked={!prefs?.hideProperties}
              onChange={(e) => patch({ hideProperties: !e.target.checked })}
            />
          </label>
        )}
        {showCommentsToggle && (
          <label className="flex items-center justify-between text-[var(--text-secondary)] cursor-pointer">
            <span>Exibir discussões</span>
            <input
              type="checkbox"
              checked={!prefs?.hideComments}
              onChange={(e) => patch({ hideComments: !e.target.checked })}
            />
          </label>
        )}
        <label className="flex items-center justify-between text-[var(--text-primary)] font-medium cursor-pointer pt-1">
          <span className="inline-flex items-center gap-1.5">
            <Lock size={12} style={{ color: prefs?.readOnly ? 'var(--accent)' : undefined }} />
            Travar página (Leitura)
          </span>
          <input
            type="checkbox"
            checked={Boolean(prefs?.readOnly)}
            onChange={(e) => patch({ readOnly: e.target.checked })}
          />
        </label>
        {onToggleAiDisabled && (
          <label
            className="flex items-center justify-between text-[var(--text-primary)] font-medium cursor-pointer pt-1"
            title={
              aiLockedByVault
                ? 'Notas protegidas no Cofre têm IA bloqueada automaticamente.'
                : 'Impede envio desta nota para APIs de IA e indexação de embeddings.'
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <ShieldOff
                size={12}
                style={{ color: aiDisabled || aiLockedByVault ? '#ef4444' : undefined }}
              />
              {aiLockedByVault ? 'IA bloqueada (Cofre)' : 'Desativar IA nesta nota'}
            </span>
            <input
              type="checkbox"
              disabled={aiLockedByVault}
              checked={Boolean(aiDisabled || aiLockedByVault)}
              onChange={(e) => onToggleAiDisabled(e.target.checked)}
            />
          </label>
        )}
      </div>
    </div>
  );
};
