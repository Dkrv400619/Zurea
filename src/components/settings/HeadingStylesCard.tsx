import React from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  HeadingBorderStyle,
  HeadingLevelStyle,
  HeadingLevelStylesMap,
} from '../../types/workspace';

export interface HeadingStylesCardProps {
  headingLevelStyles?: HeadingLevelStylesMap;
  onChange: (next: HeadingLevelStylesMap) => void;
}

const LEVELS: Array<{
  key: 'h1' | 'h2' | 'h3' | 'h4';
  label: string;
  sample: string;
  sampleSize: string;
}> = [
  { key: 'h1', label: 'H1', sample: 'Título Principal (H1)', sampleSize: '18px' },
  { key: 'h2', label: 'H2', sample: 'Seção Secundária (H2)', sampleSize: '15.5px' },
  { key: 'h3', label: 'H3', sample: 'Subtítulo de Tópico (H3)', sampleSize: '14px' },
  { key: 'h4', label: 'H4', sample: 'SUBCATEGORIA (H4)', sampleSize: '12px' },
];

export const HeadingStylesCard: React.FC<HeadingStylesCardProps> = React.memo(
  ({ headingLevelStyles, onChange }) => {
    const currentStyles = headingLevelStyles ?? {};

    const setLevelStyle = (
      lvl: 'h1' | 'h2' | 'h3' | 'h4',
      patch: Partial<HeadingLevelStyle> | null
    ) => {
      const next: HeadingLevelStylesMap = { ...currentStyles };
      if (patch === null) {
        delete next[lvl];
      } else {
        next[lvl] = { ...(next[lvl] ?? {}), ...patch };
      }
      onChange(next);
    };

    const applyPreset = (
      preset: 'default' | 'blocks' | 'boxes' | 'editorial' | 'minimal'
    ) => {
      if (preset === 'default') {
        onChange({});
      } else if (preset === 'blocks') {
        onChange({
          h1: {
            color: '#4f46e5',
            bgColor: 'rgba(79,70,229,0.10)',
            borderStyle: 'left',
            borderColor: '#4f46e5',
          },
          h2: {
            color: '#0891b2',
            bgColor: 'rgba(8,145,178,0.09)',
            borderStyle: 'left',
            borderColor: '#0891b2',
          },
          h3: {
            color: '#059669',
            bgColor: 'rgba(5,150,105,0.08)',
            borderStyle: 'left',
            borderColor: '#059669',
          },
          h4: {
            color: '#d97706',
            bgColor: 'rgba(217,119,6,0.08)',
            borderStyle: 'bottom',
            borderColor: '#d97706',
          },
        });
      } else if (preset === 'boxes') {
        onChange({
          h1: { borderStyle: 'box', borderColor: '#6366f1', bgColor: 'rgba(99,102,241,0.08)' },
          h2: { borderStyle: 'box', borderColor: '#0ea5e9', bgColor: 'rgba(14,165,233,0.07)' },
          h3: { borderStyle: 'left', borderColor: '#10b981' },
          h4: { borderStyle: 'bottom', borderColor: '#94a3b8' },
        });
      } else if (preset === 'editorial') {
        onChange({
          h1: { borderStyle: 'top-bottom', borderColor: '#64748b' },
          h2: { borderStyle: 'bottom', borderColor: '#4f46e5' },
          h3: { borderStyle: 'left', borderColor: '#4f46e5' },
          h4: { borderStyle: 'none' },
        });
      } else if (preset === 'minimal') {
        onChange({
          h1: { borderStyle: 'none' },
          h2: { borderStyle: 'none' },
          h3: { borderStyle: 'none' },
          h4: { borderStyle: 'none' },
        });
      }
    };

    return (
      <div className="space-y-3">
        {/* Quick Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] font-medium text-[var(--text-muted)] mr-1">
            Modelos rápidos:
          </span>
          {(
            [
              { id: 'default', label: 'Padrão' },
              { id: 'blocks', label: 'Blocos Coloridos' },
              { id: 'boxes', label: 'Caixas Separadas' },
              { id: 'editorial', label: 'Editorial' },
              { id: 'minimal', label: 'Minimalista' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="px-2.5 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Per-level cards */}
        <div className="space-y-2.5">
          {LEVELS.map(({ key, label, sample, sampleSize }) => {
            const cfg = currentStyles[key] ?? {};
            const bStyle = cfg.borderStyle ?? '';
            const previewBorderColor = cfg.borderColor || 'var(--accent)';
            const borderExtra: React.CSSProperties =
              bStyle === 'left'
                ? {
                    borderLeft: `3.5px solid ${previewBorderColor}`,
                    padding: '4px 10px',
                    borderRadius: '0 8px 8px 0',
                  }
                : bStyle === 'bottom'
                  ? { borderBottom: `2px solid ${previewBorderColor}`, paddingBottom: '4px' }
                  : bStyle === 'box'
                    ? {
                        border: `1.5px solid ${previewBorderColor}`,
                        padding: '5px 10px',
                        borderRadius: '10px',
                      }
                    : bStyle === 'top-bottom'
                      ? {
                          borderTop: `1.5px solid ${previewBorderColor}`,
                          borderBottom: `1.5px solid ${previewBorderColor}`,
                          padding: '4px 8px',
                        }
                      : {};
            const previewStyle: React.CSSProperties = {
              fontSize: sampleSize,
              fontWeight: key === 'h1' ? 800 : key === 'h2' ? 700 : 650,
              color: cfg.color || 'var(--text-primary)',
              background: cfg.bgColor || 'transparent',
              ...borderExtra,
              ...(cfg.bgColor ? { padding: '5px 10px', borderRadius: '8px' } : {}),
            };

            return (
              <div
                key={key}
                className="p-3 rounded-xl border space-y-2.5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className="px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {label}
                    </span>
                    <div className="truncate flex-1" style={previewStyle}>
                      {sample}
                    </div>
                  </div>
                  {(cfg.color || cfg.bgColor || cfg.borderStyle || cfg.borderColor) && (
                    <button
                      type="button"
                      onClick={() => setLevelStyle(key, null)}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer shrink-0"
                      title={`Restaurar ${label} padrão`}
                    >
                      <RotateCcw size={11} /> Reset
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
                  {/* Cor do texto */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[var(--text-muted)]">
                      <span>Cor texto</span>
                      {cfg.color && (
                        <button
                          type="button"
                          onClick={() => setLevelStyle(key, { color: undefined })}
                          className="text-[10px] hover:underline cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                    <label
                      className="flex items-center gap-1.5 px-2 py-1 rounded-lg border cursor-pointer"
                      style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                    >
                      <input
                        type="color"
                        value={cfg.color?.startsWith('#') ? cfg.color : '#4f46e5'}
                        onChange={(e) => setLevelStyle(key, { color: e.target.value })}
                        className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <span className="truncate text-[var(--text-secondary)]">
                        {cfg.color || 'Tema'}
                      </span>
                    </label>
                  </div>

                  {/* Cor de fundo */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[var(--text-muted)]">
                      <span>Fundo bloco</span>
                      {cfg.bgColor && (
                        <button
                          type="button"
                          onClick={() => setLevelStyle(key, { bgColor: undefined })}
                          className="text-[10px] hover:underline cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                    <label
                      className="flex items-center gap-1.5 px-2 py-1 rounded-lg border cursor-pointer"
                      style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                    >
                      <input
                        type="color"
                        value={cfg.bgColor?.startsWith('#') ? cfg.bgColor : '#e0e7ff'}
                        onChange={(e) => setLevelStyle(key, { bgColor: e.target.value })}
                        className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <span className="truncate text-[var(--text-secondary)]">
                        {cfg.bgColor ? 'Ativo' : 'Nenhum'}
                      </span>
                    </label>
                  </div>

                  {/* Estilo da borda */}
                  <div className="space-y-1">
                    <div className="text-[var(--text-muted)]">Borda do bloco</div>
                    <select
                      value={cfg.borderStyle ?? ''}
                      onChange={(e) =>
                        setLevelStyle(key, {
                          borderStyle: (e.target.value || undefined) as HeadingBorderStyle | undefined,
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg border text-[11.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <option value="">Padrão</option>
                      <option value="none">Sem borda</option>
                      <option value="left">Borda esquerda</option>
                      <option value="bottom">Linha inferior</option>
                      <option value="box">Caixa completa</option>
                      <option value="top-bottom">Topo e base</option>
                    </select>
                  </div>

                  {/* Cor da borda */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[var(--text-muted)]">
                      <span>Cor borda</span>
                      {cfg.borderColor && (
                        <button
                          type="button"
                          onClick={() => setLevelStyle(key, { borderColor: undefined })}
                          className="text-[10px] hover:underline cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                    <label
                      className="flex items-center gap-1.5 px-2 py-1 rounded-lg border cursor-pointer"
                      style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                    >
                      <input
                        type="color"
                        value={cfg.borderColor?.startsWith('#') ? cfg.borderColor : '#4f46e5'}
                        onChange={(e) => setLevelStyle(key, { borderColor: e.target.value })}
                        className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <span className="truncate text-[var(--text-secondary)]">
                        {cfg.borderColor || 'Acento'}
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
);

HeadingStylesCard.displayName = 'HeadingStylesCard';
