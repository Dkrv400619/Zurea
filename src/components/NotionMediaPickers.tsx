import React, { useRef, useState } from 'react';
import {
  AlignLeft,
  Calendar,
  CheckSquare,
  CircleChevronDown,
  GitBranch,
  Hash,
  Image as ImageIcon,
  Layers,
  Link2,
  ListChecks,
  Sigma,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FieldType } from '../types/workspace';
import { SPACE_COVER_PRESETS } from './spaceCovers';
import { ALL_ICONS, ICON_CATEGORIES, pickRandomIcon } from '../utils/iconLibrary';

export interface CoverPreset {
  id: string;
  label: string;
  category: string;
  value: string;
}

function svgCover(svgBody: string): string {
  const full = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 260' preserveAspectRatio='xMidYMid slice'>${svgBody}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(full)}`;
}

export const COVER_PRESETS: CoverPreset[] = [
  // 0. 24 Capas Espaciais (Planetas, Galáxias, Astronautas, Naves, Aliens, Sol, Supernova...)
  ...SPACE_COVER_PRESETS,

  // 1. Estudos & Concurso
  {
    id: 'neon-brick-blue',
    label: 'Tijolos Neon Azul',
    category: 'Estudos & Foco',
    value: svgCover(
      `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#050d24'/><stop offset='50%' stop-color='#0f2b6b'/><stop offset='100%' stop-color='#071638'/></linearGradient><pattern id='b' width='48' height='24' patternUnits='userSpaceOnUse'><rect width='48' height='24' fill='none' stroke='#3b82f6' stroke-opacity='0.22' stroke-width='1'/><line x1='24' y1='12' x2='24' y2='24' stroke='#3b82f6' stroke-opacity='0.22'/><line x1='0' y1='12' x2='48' y2='12' stroke='#3b82f6' stroke-opacity='0.22'/></pattern><radialGradient id='glow' cx='50%' cy='50%' r='50%'><stop offset='0%' stop-color='#facc15' stop-opacity='0.35'/><stop offset='100%' stop-color='#facc15' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='url(#g)'/><rect width='800' height='260' fill='url(#b)'/><ellipse cx='400' cy='130' rx='320' ry='95' fill='url(#glow)'/>`
    ),
  },
  {
    id: 'blueprint-grid',
    label: 'Blueprint Exatas',
    category: 'Estudos & Foco',
    value: svgCover(
      `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#0c1e3e'/><stop offset='100%' stop-color='#1d4ed8'/></linearGradient><pattern id='p' width='32' height='32' patternUnits='userSpaceOnUse'><path d='M 32 0 L 0 0 0 32' fill='none' stroke='#93c5fd' stroke-opacity='0.2' stroke-width='1'/></pattern></defs><rect width='800' height='260' fill='url(#g)'/><rect width='800' height='260' fill='url(#p)'/><circle cx='650' cy='130' r='90' fill='none' stroke='#bfdbfe' stroke-opacity='0.25' stroke-width='1.5' stroke-dasharray='6 4'/>`
    ),
  },
  {
    id: 'prf-tactical',
    label: 'Tático Azul & Ouro',
    category: 'Estudos & Foco',
    value: svgCover(
      `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='0'><stop offset='0%' stop-color='#09142b'/><stop offset='60%' stop-color='#102a5c'/><stop offset='100%' stop-color='#1e3a8a'/></linearGradient></defs><rect width='800' height='260' fill='url(#g)'/><rect x='0' y='212' width='800' height='10' fill='#f59e0b' opacity='0.85'/><rect x='0' y='228' width='800' height='4' fill='#fde047' opacity='0.5'/>`
    ),
  },
  {
    id: 'law-burgundy',
    label: 'Direito & Clássico',
    category: 'Estudos & Foco',
    value: svgCover(
      `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#2b0714'/><stop offset='55%' stop-color='#6b102c'/><stop offset='100%' stop-color='#9f1239'/></linearGradient></defs><rect width='800' height='260' fill='url(#g)'/><path d='M0 200 Q 220 140 420 190 T 800 165 L 800 260 L 0 260 Z' fill='#fbbf24' opacity='0.14'/>`
    ),
  },
  {
    id: 'library-warm',
    label: 'Biblioteca Mogno',
    category: 'Estudos & Foco',
    value: 'linear-gradient(135deg, #27150a 0%, #5c2d12 50%, #9a4d1a 100%)',
  },
  {
    id: 'emerald-focus',
    label: 'Foco Esmeralda',
    category: 'Estudos & Foco',
    value: svgCover(
      `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#022c22'/><stop offset='60%' stop-color='#065f46'/><stop offset='100%' stop-color='#10b981'/></linearGradient></defs><rect width='800' height='260' fill='url(#g)'/><circle cx='140' cy='220' r='140' fill='#34d399' opacity='0.14'/><circle cx='690' cy='40' r='120' fill='#a7f3d0' opacity='0.12'/>`
    ),
  },

  // 2. Gradientes Modernos
  {
    id: 'aurora-boreal',
    label: 'Aurora Boreal',
    category: 'Gradientes Modernos',
    value: 'linear-gradient(125deg, #0f172a 0%, #0d9488 42%, #6366f1 82%, #a855f7 100%)',
  },
  {
    id: 'sunset-amber',
    label: 'Pôr do Sol Âmbar',
    category: 'Gradientes Modernos',
    value: 'linear-gradient(135deg, #7c2d12 0%, #c86d20 50%, #f59e0b 100%)',
  },
  {
    id: 'violet-cosmic',
    label: 'Violeta Cósmico',
    category: 'Gradientes Modernos',
    value: 'linear-gradient(135deg, #1e1b4b 0%, #5b21b6 55%, #c026d3 100%)',
  },
  {
    id: 'ocean-pacific',
    label: 'Oceano Pacífico',
    category: 'Gradientes Modernos',
    value: 'linear-gradient(135deg, #082f49 0%, #0284c7 55%, #38bdf8 100%)',
  },
  {
    id: 'rose-twilight',
    label: 'Rosa Crepúsculo',
    category: 'Gradientes Modernos',
    value: 'linear-gradient(135deg, #4c0519 0%, #be123c 55%, #fb7185 100%)',
  },
  {
    id: 'mango-coral',
    label: 'Coral & Manga',
    category: 'Gradientes Modernos',
    value: 'linear-gradient(135deg, #ea580c 0%, #f43f5e 55%, #ec4899 100%)',
  },

  // 3. Escuros & AMOLED
  {
    id: 'obsidian-pure',
    label: 'Obsidiana Pura',
    category: 'Escuros & AMOLED',
    value: 'linear-gradient(135deg, #000000 0%, #111116 55%, #1e1e26 100%)',
  },
  {
    id: 'starry-night',
    label: 'Noite Estrelada',
    category: 'Escuros & AMOLED',
    value: svgCover(
      `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='100%' stop-color='#0f172a'/></linearGradient></defs><rect width='800' height='260' fill='url(#g)'/><g fill='#ffffff' opacity='0.75'><circle cx='80' cy='45' r='1.5'/><circle cx='160' cy='90' r='1'/><circle cx='240' cy='35' r='2'/><circle cx='330' cy='110' r='1.2'/><circle cx='420' cy='50' r='1.8'/><circle cx='510' cy='85' r='1'/><circle cx='610' cy='40' r='1.6'/><circle cx='710' cy='105' r='1.4'/><circle cx='755' cy='45' r='1'/><circle cx='120' cy='180' r='1.2'/><circle cx='480' cy='190' r='1.5'/><circle cx='660' cy='175' r='1.1'/></g>`
    ),
  },
  {
    id: 'carbon-copper',
    label: 'Carvão & Cobre',
    category: 'Escuros & AMOLED',
    value: 'linear-gradient(135deg, #09090b 0%, #1c1917 55%, #7c2d12 100%)',
  },
  {
    id: 'cyber-matrix',
    label: 'Grade Cyber',
    category: 'Escuros & AMOLED',
    value: svgCover(
      `<defs><pattern id='g' width='28' height='28' patternUnits='userSpaceOnUse'><path d='M 28 0 L 0 0 0 28' fill='none' stroke='#10b981' stroke-opacity='0.22' stroke-width='1'/></pattern></defs><rect width='800' height='260' fill='#030712'/><rect width='800' height='260' fill='url(#g)'/>`
    ),
  },
  {
    id: 'graphite-steel',
    label: 'Grafite Metálico',
    category: 'Escuros & AMOLED',
    value: 'linear-gradient(135deg, #111827 0%, #374151 60%, #4b5563 100%)',
  },
  {
    id: 'indigo-abyss',
    label: 'Abismo Índigo',
    category: 'Escuros & AMOLED',
    value: 'linear-gradient(135deg, #030712 0%, #172554 60%, #312e81 100%)',
  },

  // 4. Minimalistas & Texturas
  {
    id: 'topo-waves',
    label: 'Ondas Topográficas',
    category: 'Minimalistas & Texturas',
    value: svgCover(
      `<rect width='800' height='260' fill='#18181b'/><g fill='none' stroke='#a1a1aa' stroke-opacity='0.22' stroke-width='1.5'><path d='M-20 60 Q 180 10 380 75 T 820 50'/><path d='M-20 110 Q 200 50 400 120 T 820 95'/><path d='M-20 160 Q 220 100 420 165 T 820 145'/><path d='M-20 210 Q 240 155 440 215 T 820 195'/></g>`
    ),
  },
  {
    id: 'dot-paper',
    label: 'Papel Pontilhado',
    category: 'Minimalistas & Texturas',
    value: svgCover(
      `<defs><pattern id='d' width='20' height='20' patternUnits='userSpaceOnUse'><circle cx='4' cy='4' r='1.3' fill='#94a3b8' opacity='0.45'/></pattern></defs><rect width='800' height='260' fill='#f8fafc'/><rect width='800' height='260' fill='url(#d)'/>`
    ),
  },
  {
    id: 'sky-soft',
    label: 'Céu Suave',
    category: 'Minimalistas & Texturas',
    value: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 50%, #c7d2fe 100%)',
  },
  {
    id: 'peach-soft',
    label: 'Pêssego Minimal',
    category: 'Minimalistas & Texturas',
    value: 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 50%, #fecdd3 100%)',
  },
  {
    id: 'mint-zen',
    label: 'Menta Zen',
    category: 'Minimalistas & Texturas',
    value: 'linear-gradient(135deg, #d1fae5 0%, #a7f3d0 50%, #bae6fd 100%)',
  },
  {
    id: 'lavender-pastel',
    label: 'Lavanda Pastel',
    category: 'Minimalistas & Texturas',
    value: 'linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 50%, #fce7f3 100%)',
  },
];

export const EMOJI_PRESETS: string[] = [
  '⏰', '📚', '💼', '💰', '📅', '🎯', '✅', '🔥',
  '⭐', '📌', '📝', '📊', '🗂️', '🧠', '💡', '🚀',
  '⚖️', '🛡️', '🔍', '📈', '🎓', '🏆', '❤️', '🏠',
  '💻', '📱', '🎨', '⚡', '🌿', '🧭', '🔔', '📦',
];

export const NOTION_OPTION_COLORS: string[] = [
  '#8B5CF6', // purple
  '#EF4444', // red
  '#F59E0B', // amber
  '#10B981', // emerald
  '#3B82F6', // blue
  '#EC4899', // pink
  '#6B7280', // gray
  '#0D9488', // teal
];

export function isCoverImageUrl(value?: string): boolean {
  if (!value) return false;
  return (
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('data:image/') ||
    value.startsWith('/')
  );
}

export const PropertyTypeIcon: React.FC<{ type: FieldType; size?: number; className?: string }> = ({
  type,
  size = 14,
  className = '',
}) => {
  switch (type) {
    case 'select':
      return <CircleChevronDown size={size} className={className} />;
    case 'multi-select':
      return <ListChecks size={size} className={className} />;
    case 'date':
      return <Calendar size={size} className={className} />;
    case 'number':
      return <Hash size={size} className={className} />;
    case 'checkbox':
      return <CheckSquare size={size} className={className} />;
    case 'url':
      return <Link2 size={size} className={className} />;
    case 'relation':
      return <GitBranch size={size} className={className} />;
    case 'rollup':
      return <Layers size={size} className={className} />;
    case 'formula':
      return <Sigma size={size} className={className} />;
    case 'text':
    default:
      return <AlignLeft size={size} className={className} />;
  }
};

export const IconPickerPopover: React.FC<{
  currentIcon?: string;
  onSelect: (icon: string | undefined) => void;
  onClose: () => void;
}> = ({ currentIcon, onSelect, onClose }) => {
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState<string>('all');

  const query = search
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  const filteredIcons = query
    ? ALL_ICONS.filter(
        (item) =>
          item.emoji.includes(search.trim()) || item.keywords.includes(query)
      )
    : activeCat === 'all'
      ? ALL_ICONS
      : ICON_CATEGORIES.find((c) => c.id === activeCat)?.icons ?? ALL_ICONS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-3 bg-black/25 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border p-3.5 space-y-2.5 max-h-[80dvh] flex flex-col"
        style={{
          background: 'var(--toolbar-bg)',
          borderColor: 'var(--toolbar-border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex items-center justify-between gap-2 shrink-0">
          <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
            Escolher ícone ({ALL_ICONS.length}+)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onSelect(pickRandomIcon());
                onClose();
              }}
              title="Escolher ícone aleatório"
              className="text-[11px] px-2 py-0.5 rounded-md border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              🎲 Aleatório
            </button>
            {currentIcon && (
              <button
                type="button"
                onClick={() => {
                  onSelect(undefined);
                  onClose();
                }}
                className="text-[11px] px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-red-500 cursor-pointer"
              >
                Remover
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (search.trim()) {
              const firstMatch = filteredIcons[0]?.emoji;
              onSelect(firstMatch && !/\p{Emoji}/u.test(search.trim()) ? firstMatch : search.trim());
              onClose();
            }
          }}
          className="flex items-center gap-1.5 shrink-0"
        >
          <input
            type="text"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar (ex: direito, finanças, treino) ou colar emoji..."
            className="flex-1 min-w-0 px-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <button
            type="submit"
            className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer shrink-0"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-foreground, #ffffff)',
            }}
          >
            Usar
          </button>
        </form>

        {/* Category Pills */}
        {!query && (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveCat('all')}
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                activeCat === 'all'
                  ? 'bg-[var(--accent-soft)] text-[var(--text-active)] font-semibold'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Todos
            </button>
            {ICON_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCat(cat.id)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  activeCat === cat.id
                    ? 'bg-[var(--accent-soft)] text-[var(--text-active)] font-semibold'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        {/* Scrollable Emoji Grid */}
        <div className="flex-1 overflow-y-auto min-h-0 pr-0.5">
          {filteredIcons.length === 0 ? (
            <div className="py-6 text-center text-[12px] text-[var(--text-muted)]">
              Nenhum ícone encontrado. Pressione Enter para usar "{search.trim()}".
            </div>
          ) : (
            <div className="grid grid-cols-8 gap-1">
              {filteredIcons.map((item, idx) => (
                <button
                  key={`${item.emoji}-${idx}`}
                  type="button"
                  title={item.keywords}
                  onClick={() => {
                    onSelect(item.emoji);
                    onClose();
                  }}
                  className={`h-9 rounded-lg text-[19px] flex items-center justify-center hover:bg-[var(--bg-hover)] hover:scale-110 transition-transform cursor-pointer ${
                    currentIcon === item.emoji ? 'bg-[var(--bg-active)] ring-1 ring-[var(--accent)]' : ''
                  }`}
                >
                  {item.emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

type CustomCoverBgStyle = 'bricks' | 'gradient' | 'space' | 'grid' | 'solid';

interface CustomCoverConfig {
  text: string;
  subtitle: string;
  textColor: string;
  bgColor1: string;
  bgColor2: string;
  bgStyle: CustomCoverBgStyle;
  neonGlow: boolean;
  uppercase: boolean;
  fontSize: 'sm' | 'md' | 'lg';
}

const DEFAULT_CUSTOM_COVER: CustomCoverConfig = {
  text: 'DASHBOARD',
  subtitle: '',
  textColor: '#FDE047',
  bgColor1: '#050E26',
  bgColor2: '#1E3A8A',
  bgStyle: 'bricks',
  neonGlow: true,
  uppercase: true,
  fontSize: 'lg',
};

const QUICK_TEXT_COLORS = [
  '#FDE047', // Neon Yellow
  '#FFFFFF', // White
  '#38BDF8', // Cyan
  '#4ADE80', // Green
  '#F472B6', // Pink
  '#FB923C', // Orange
  '#C084FC', // Purple
  '#111827', // Dark
];

const QUICK_BG_PAIRS: { label: string; c1: string; c2: string }[] = [
  { label: 'Azul Noite', c1: '#050E26', c2: '#1E3A8A' },
  { label: 'Preto Puro', c1: '#000000', c2: '#18181B' },
  { label: 'Roxo Neon', c1: '#1E1B4B', c2: '#6B21A8' },
  { label: 'Esmeralda', c1: '#022C22', c2: '#065F46' },
  { label: 'Vinho', c1: '#2B0714', c2: '#881337' },
  { label: 'Âmbar', c1: '#451A03', c2: '#B45309' },
  { label: 'Claro Suave', c1: '#F8FAFC', c2: '#E2E8F0' },
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildCustomTextCoverSvg(cfg: CustomCoverConfig): string {
  const displayTitle = escapeXml((cfg.uppercase ? cfg.text.toUpperCase() : cfg.text).trim() || 'TÍTULO');
  const displaySub = escapeXml(cfg.subtitle.trim());
  const len = displayTitle.length;
  const baseSize = cfg.fontSize === 'sm' ? 54 : cfg.fontSize === 'md' ? 74 : 96;
  const computedSize = len > 18 ? Math.max(36, Math.round(baseSize * (18 / len))) : baseSize;

  const glowFilter = cfg.neonGlow
    ? `<filter id='neon' x='-30%' y='-30%' width='160%' height='160%'><feGaussianBlur stdDeviation='6' result='b1'/><feGaussianBlur stdDeviation='14' result='b2'/><feMerge><feMergeNode in='b2'/><feMergeNode in='b1'/><feMergeNode in='SourceGraphic'/></feMerge></filter>`
    : '';

  let bgLayer = `<rect width='800' height='260' fill='url(#bgGrad)'/>`;
  if (cfg.bgStyle === 'solid') {
    bgLayer = `<rect width='800' height='260' fill='${cfg.bgColor1}'/>`;
  } else if (cfg.bgStyle === 'bricks') {
    bgLayer = `<rect width='800' height='260' fill='url(#bgGrad)'/><rect width='800' height='260' fill='url(#brickPat)'/>`;
  } else if (cfg.bgStyle === 'grid') {
    bgLayer = `<rect width='800' height='260' fill='url(#bgGrad)'/><rect width='800' height='260' fill='url(#gridPat)'/>`;
  } else if (cfg.bgStyle === 'space') {
    bgLayer = `<rect width='800' height='260' fill='url(#bgGrad)'/><g fill='#ffffff' opacity='0.75'><circle cx='65' cy='40' r='1.5'/><circle cx='145' cy='85' r='1.1'/><circle cx='230' cy='35' r='1.8'/><circle cx='340' cy='58' r='1.2'/><circle cx='490' cy='38' r='1.6'/><circle cx='610' cy='72' r='1.2'/><circle cx='725' cy='45' r='1.7'/><circle cx='110' cy='210' r='1.3'/><circle cx='280' cy='225' r='1'/><circle cx='540' cy='218' r='1.5'/><circle cx='695' cy='205' r='1.2'/></g>`;
  }

  const metaJson = JSON.stringify(cfg).replace(/--/g, '');
  const titleY = displaySub ? 124 : 142;

  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 260' preserveAspectRatio='xMidYMid slice'><!--zc:${metaJson}--><defs><linearGradient id='bgGrad' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='${cfg.bgColor1}'/><stop offset='50%' stop-color='${cfg.bgColor2}'/><stop offset='100%' stop-color='${cfg.bgColor1}'/></linearGradient><pattern id='brickPat' width='52' height='26' patternUnits='userSpaceOnUse'><rect width='52' height='26' fill='none' stroke='#ffffff' stroke-opacity='0.14' stroke-width='1.2'/><line x1='26' y1='13' x2='26' y2='26' stroke='#ffffff' stroke-opacity='0.14' stroke-width='1.2'/><line x1='0' y1='13' x2='52' y2='13' stroke='#ffffff' stroke-opacity='0.14' stroke-width='1.2'/></pattern><pattern id='gridPat' width='32' height='32' patternUnits='userSpaceOnUse'><path d='M 32 0 L 0 0 0 32' fill='none' stroke='#ffffff' stroke-opacity='0.16' stroke-width='1'/></pattern>${glowFilter}</defs>${bgLayer}<text x='400' y='${titleY}' text-anchor='middle' dominant-baseline='middle' font-family='Inter, Segoe UI, Arial, sans-serif' font-weight='800' letter-spacing='3' font-size='${computedSize}' fill='${cfg.textColor}' ${cfg.neonGlow ? "filter='url(#neon)'" : ''}>${displayTitle}</text>${
    displaySub
      ? `<text x='400' y='${titleY + computedSize * 0.56 + 14}' text-anchor='middle' dominant-baseline='middle' font-family='Inter, Segoe UI, Arial, sans-serif' font-weight='500' letter-spacing='2' font-size='22' fill='${cfg.textColor}' opacity='0.82'>${displaySub}</text>`
      : ''
  }</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function parseCustomCoverFromUrl(coverUrl?: string): CustomCoverConfig | null {
  if (!coverUrl || !coverUrl.startsWith('data:image/svg+xml;utf8,')) return null;
  try {
    const decoded = decodeURIComponent(coverUrl.slice('data:image/svg+xml;utf8,'.length));
    const match = decoded.match(/<!--zc:(\{.*?\})-->/);
    if (!match) return null;
    return { ...DEFAULT_CUSTOM_COVER, ...JSON.parse(match[1]) };
  } catch {
    return null;
  }
}

export const CoverPickerPopover: React.FC<{
  currentCover?: string;
  onSelect: (coverUrl: string | undefined) => void;
  onClose: () => void;
}> = ({ currentCover, onSelect, onClose }) => {
  const existingCustom = parseCustomCoverFromUrl(currentCover);
  const [tab, setTab] = useState<'gallery' | 'custom' | 'link' | 'upload'>(
    existingCustom ? 'custom' : 'gallery'
  );
  const [customCfg, setCustomCfg] = useState<CustomCoverConfig>(
    existingCustom ?? DEFAULT_CUSTOM_COVER
  );
  const [urlInput, setUrlInput] = useState(
    currentCover && isCoverImageUrl(currentCover) && !currentCover.startsWith('data:')
      ? currentCover
      : ''
  );
  const fileRef = useRef<HTMLInputElement | null>(null);

  const customPreviewUrl = buildCustomTextCoverSvg(customCfg);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSelect(reader.result);
        onClose();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-black/20"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-[460px] max-w-[94vw] rounded-xl border overflow-hidden"
        style={{
          background: 'var(--toolbar-bg)',
          borderColor: 'var(--toolbar-border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {/* Tabs */}
        <div
          className="flex items-center justify-between px-3 py-2 border-b text-[12px]"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                ['gallery', 'Galeria'],
                ['custom', 'Texto & Cores'],
                ['link', 'Link'],
                ['upload', 'Enviar'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-2 py-1 rounded-md cursor-pointer font-medium ${
                  tab === k
                    ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {currentCover && (
              <button
                type="button"
                onClick={() => {
                  onSelect(undefined);
                  onClose();
                }}
                className="text-[11.5px] px-2 py-0.5 rounded text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
              >
                Remover
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        <div className="p-3 max-h-[70vh] overflow-y-auto">
          {tab === 'custom' && (
            <div className="space-y-3 text-[12.5px]">
              {/* Live Preview */}
              <div
                className="w-full h-32 rounded-xl border overflow-hidden"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <img
                  src={customPreviewUrl}
                  alt="Prévia da capa"
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Title & Subtitle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Palavra / Título
                  </label>
                  <input
                    type="text"
                    value={customCfg.text}
                    onChange={(e) => setCustomCfg((c) => ({ ...c, text: e.target.value }))}
                    placeholder="Ex: DASHBOARD, PRF, FINANÇAS..."
                    className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Subtítulo (opcional)
                  </label>
                  <input
                    type="text"
                    value={customCfg.subtitle}
                    onChange={(e) => setCustomCfg((c) => ({ ...c, subtitle: e.target.value }))}
                    placeholder="Ex: Estudos 2026"
                    className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              {/* Background Style */}
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Estilo do fundo
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      ['bricks', 'Tijolos'],
                      ['gradient', 'Gradiente'],
                      ['space', 'Espaço'],
                      ['grid', 'Grade'],
                      ['solid', 'Sólido'],
                    ] as const
                  ).map(([st, lbl]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCustomCfg((c) => ({ ...c, bgStyle: st }))}
                      className={`py-1 rounded-md border text-[11.5px] font-medium cursor-pointer ${
                        customCfg.bgStyle === st
                          ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Text Color */}
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Cor do texto
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_TEXT_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setCustomCfg((c) => ({ ...c, textColor: col }))}
                      className={`w-6 h-6 rounded-full border cursor-pointer hover:scale-110 transition-transform ${
                        customCfg.textColor.toLowerCase() === col.toLowerCase()
                          ? 'ring-2 ring-offset-1 ring-[var(--accent)]'
                          : 'border-black/20'
                      }`}
                      style={{ background: col }}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] text-[var(--text-secondary)] cursor-pointer ml-1" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span>Outra</span>
                    <input
                      type="color"
                      value={customCfg.textColor}
                      onChange={(e) => setCustomCfg((c) => ({ ...c, textColor: e.target.value }))}
                      className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                    />
                  </label>
                </div>
              </div>

              {/* Background Colors */}
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Cores do fundo
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_BG_PAIRS.map((pair) => (
                    <button
                      key={pair.label}
                      type="button"
                      title={pair.label}
                      onClick={() =>
                        setCustomCfg((c) => ({ ...c, bgColor1: pair.c1, bgColor2: pair.c2 }))
                      }
                      className="w-7 h-6 rounded-md border border-black/20 cursor-pointer hover:scale-105 transition-transform"
                      style={{ background: `linear-gradient(135deg, ${pair.c1}, ${pair.c2})` }}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] text-[var(--text-secondary)] cursor-pointer" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span>C1</span>
                    <input
                      type="color"
                      value={customCfg.bgColor1}
                      onChange={(e) => setCustomCfg((c) => ({ ...c, bgColor1: e.target.value }))}
                      className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] text-[var(--text-secondary)] cursor-pointer" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span>C2</span>
                    <input
                      type="color"
                      value={customCfg.bgColor2}
                      onChange={(e) => setCustomCfg((c) => ({ ...c, bgColor2: e.target.value }))}
                      className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                    />
                  </label>
                </div>
              </div>

              {/* Toggles & Font Size */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[12px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={customCfg.neonGlow}
                      onChange={(e) => setCustomCfg((c) => ({ ...c, neonGlow: e.target.checked }))}
                      className="accent-[var(--accent)]"
                    />
                    Brilho Neon
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[12px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={customCfg.uppercase}
                      onChange={(e) => setCustomCfg((c) => ({ ...c, uppercase: e.target.checked }))}
                      className="accent-[var(--accent)]"
                    />
                    MAIÚSCULAS
                  </label>
                </div>

                <div className="inline-flex items-center gap-1">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setCustomCfg((c) => ({ ...c, fontSize: sz }))}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                        customCfg.fontSize === sz
                          ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      {sz === 'sm' ? 'P' : sz === 'md' ? 'M' : 'G'}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelect(customPreviewUrl);
                  onClose();
                }}
                className="w-full py-2 rounded-lg text-[13px] font-semibold text-white cursor-pointer hover:opacity-95"
                style={{ background: 'var(--accent)' }}
              >
                Aplicar capa personalizada
              </button>
            </div>
          )}

          {tab === 'gallery' && (() => {
            const categories = Array.from(new Set(COVER_PRESETS.map((p) => p.category)));
            return (
              <div className="space-y-3.5">
                {categories.map((cat) => (
                  <div key={cat}>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                      {cat}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {COVER_PRESETS.filter((p) => p.category === cat).map((p) => {
                        const isImg = isCoverImageUrl(p.value);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            title={p.label}
                            onClick={() => {
                              onSelect(p.value);
                              onClose();
                            }}
                            className="group relative h-14 rounded-lg border overflow-hidden hover:scale-[1.03] transition-transform cursor-pointer"
                            style={{
                              background: isImg ? undefined : p.value,
                              borderColor:
                                currentCover === p.value ? 'var(--accent)' : 'var(--border-subtle)',
                            }}
                          >
                            {isImg && (
                              <img
                                src={p.value}
                                alt={p.label}
                                className="w-full h-full object-cover"
                              />
                            )}
                            <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 text-[10px] font-medium text-white bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity truncate">
                              {p.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {tab === 'link' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (urlInput.trim()) {
                  onSelect(urlInput.trim());
                  onClose();
                }
              }}
              className="space-y-2.5"
            >
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Cole o link da imagem (https://...)"
                autoFocus
                className="w-full px-3 py-1.5 text-[12.5px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <button
                type="submit"
                className="w-full py-1.5 rounded-md text-[12.5px] font-medium text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                Aplicar imagem
              </button>
            </form>
          )}

          {tab === 'upload' && (
            <div className="space-y-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-6 rounded-lg border border-dashed flex flex-col items-center justify-center gap-1.5 text-[12.5px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Upload size={18} />
                <span>Escolher imagem do computador</span>
                <span className="text-[11px] text-[var(--text-muted)]">PNG, JPG, WEBP</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CoverBanner: React.FC<{
  coverUrl: string;
  heightClass?: string;
  onChangeCover: () => void;
  onRemoveCover: () => void;
}> = ({ coverUrl, heightClass = 'h-40 sm:h-48', onChangeCover, onRemoveCover }) => {
  const isImg = isCoverImageUrl(coverUrl);
  return (
    <div
      className={`relative w-full ${heightClass} shrink-0 group overflow-hidden select-none`}
      style={isImg ? undefined : { background: coverUrl }}
    >
      {isImg && (
        <img
          src={coverUrl}
          alt="Capa"
          className="w-full h-full object-cover"
        />
      )}
      <div className="absolute right-4 bottom-3 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
        <button
          type="button"
          onClick={onChangeCover}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium bg-black/65 text-white hover:bg-black/80 backdrop-blur-xs cursor-pointer"
        >
          <ImageIcon size={12} />
          Alterar capa
        </button>
        <button
          type="button"
          onClick={onRemoveCover}
          title="Remover capa"
          className="p-1.5 rounded-md bg-black/65 text-white hover:bg-red-600/90 backdrop-blur-xs cursor-pointer"
        >
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
};
