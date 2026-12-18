import {
  AccentPresetId,
  AppearanceFontFamily,
  AppearanceSettings,
  DocumentCover,
  PageWidthMode,
  SurfaceTheme,
  ThemeMode,
  UiDensityMode,
  WorkspaceSettings,
} from '../types/workspace';

export const APPEARANCE_STORAGE_KEY = 'zurea-appearance-v1';

export interface SurfaceThemeMeta {
  id: SurfaceTheme;
  name: string;
  description: string;
  isDark: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  themeColor: string;
}

export const SURFACE_THEMES: SurfaceThemeMeta[] = [
  {
    id: 'pure',
    name: 'Puro',
    description: 'Claro limpo e nítido',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F8F9FA',
    border: '#E8EAED',
    text: '#1A1C1E',
    themeColor: '#FFFFFF',
  },
  {
    id: 'warm-paper',
    name: 'Papel Quente',
    description: 'Leitura editorial confortável',
    isDark: false,
    bg: '#FAF7F2',
    surface: '#F3EEE5',
    border: '#E6DFD3',
    text: '#2A2520',
    themeColor: '#FAF7F2',
  },
  {
    id: 'graphite',
    name: 'Grafite',
    description: 'Escuro moderno estilo Linear',
    isDark: true,
    bg: '#16171A',
    surface: '#1D1F23',
    border: '#2A2D33',
    text: '#ECEEF2',
    themeColor: '#16171A',
  },
  {
    id: 'amoled',
    name: 'AMOLED',
    description: 'Preto puro para OLED e mobile',
    isDark: true,
    bg: '#000000',
    surface: '#0C0C0E',
    border: '#1E1E22',
    text: '#F2F2F5',
    themeColor: '#000000',
  },
];

export interface AccentPresetMeta {
  id: AccentPresetId;
  name: string;
  lightHex: string;
  darkHex: string;
  foreground: string;
}

export const ACCENT_PRESETS: AccentPresetMeta[] = [
  { id: 'indigo', name: 'Índigo', lightHex: '#4F46E5', darkHex: '#818CF8', foreground: '#FFFFFF' },
  { id: 'emerald', name: 'Esmeralda', lightHex: '#059669', darkHex: '#34D399', foreground: '#FFFFFF' },
  { id: 'amber', name: 'Âmbar', lightHex: '#D97706', darkHex: '#FBBF24', foreground: '#1A1C1E' },
  { id: 'terracotta', name: 'Terracota', lightHex: '#C25934', darkHex: '#EA845E', foreground: '#FFFFFF' },
  { id: 'cyan', name: 'Ciano', lightHex: '#0891B2', darkHex: '#22D3EE', foreground: '#FFFFFF' },
  { id: 'violet', name: 'Violeta', lightHex: '#7C3AED', darkHex: '#A78BFA', foreground: '#FFFFFF' },
  { id: 'slate', name: 'Ardósia', lightHex: '#475569', darkHex: '#94A3B8', foreground: '#FFFFFF' },
];

export interface EditorialCoverPreset {
  id: string;
  name: string;
  cover: DocumentCover;
}

export const EDITORIAL_COVERS: EditorialCoverPreset[] = [
  {
    id: 'cov-dawn',
    name: 'Aurora Suave',
    cover: {
      type: 'gradient',
      value: 'linear-gradient(135deg, #e0e7ff 0%, #fce7f3 50%, #fef3c7 100%)',
      positionY: 50,
    },
  },
  {
    id: 'cov-ocean',
    name: 'Névoa Oceânica',
    cover: {
      type: 'gradient',
      value: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 55%, #0e7490 100%)',
      positionY: 50,
    },
  },
  {
    id: 'cov-sage',
    name: 'Sálvia Editorial',
    cover: {
      type: 'gradient',
      value: 'linear-gradient(135deg, #d1fae5 0%, #ecfdf5 45%, #dbeafe 100%)',
      positionY: 50,
    },
  },
  {
    id: 'cov-terracotta',
    name: 'Areia & Terracota',
    cover: {
      type: 'gradient',
      value: 'linear-gradient(135deg, #f5e6d3 0%, #e7c2a3 50%, #c98365 100%)',
      positionY: 50,
    },
  },
  {
    id: 'cov-midnight',
    name: 'Meia-Noite Índigo',
    cover: {
      type: 'gradient',
      value: 'linear-gradient(135deg, #111827 0%, #312e81 55%, #4c1d95 100%)',
      positionY: 50,
    },
  },
  {
    id: 'cov-ember',
    name: 'Crepúsculo Quente',
    cover: {
      type: 'gradient',
      value: 'linear-gradient(135deg, #27272a 0%, #7c2d12 55%, #d97706 100%)',
      positionY: 50,
    },
  },
  {
    id: 'cov-solid-stone',
    name: 'Pedra Minimalista',
    cover: {
      type: 'solid',
      value: '#e7e5e4',
      positionY: 50,
    },
  },
  {
    id: 'cov-solid-obsidian',
    name: 'Obsidiana',
    cover: {
      type: 'solid',
      value: '#18181b',
      positionY: 50,
    },
  },
];

export const ACCENT_PRESET_IDS = new Set<string>(ACCENT_PRESETS.map((a) => a.id));

export function isAccentPresetId(value: string | undefined | null): value is AccentPresetId {
  return typeof value === 'string' && ACCENT_PRESET_IDS.has(value);
}

export function normalizeSurfaceTheme(theme?: ThemeMode | string | null): SurfaceTheme {
  switch (theme) {
    case 'pure':
    case 'warm-paper':
    case 'graphite':
    case 'amoled':
      return theme;
    case 'dark':
      return 'graphite';
    case 'dark-deep':
      return 'amoled';
    case 'light':
    default:
      return 'pure';
  }
}

export function isDarkSurfaceTheme(theme?: ThemeMode | string | null): boolean {
  const norm = normalizeSurfaceTheme(theme);
  return norm === 'graphite' || norm === 'amoled';
}

export function getSurfaceThemeMeta(theme?: ThemeMode | string | null): SurfaceThemeMeta {
  const norm = normalizeSurfaceTheme(theme);
  return SURFACE_THEMES.find((t) => t.id === norm) ?? SURFACE_THEMES[0];
}

export function normalizeFontFamily(
  font?: AppearanceFontFamily | WorkspaceSettings['fontFamily'] | string
): AppearanceFontFamily {
  if (font === 'serif') return 'serif';
  if (font === 'mono') return 'mono';
  return 'sans';
}

export function normalizeUiDensity(
  density?: UiDensityMode | WorkspaceSettings['uiDensity'] | string
): UiDensityMode {
  return density === 'compact' ? 'compact' : 'comfortable';
}

export function normalizePageWidth(
  width?: PageWidthMode | string,
  defaultWideDocs?: boolean
): PageWidthMode {
  if (width === 'narrow' || width === 'standard' || width === 'full') return width;
  return defaultWideDocs ? 'full' : 'standard';
}

export function resolveAppearance(
  theme?: ThemeMode | null,
  settings?: WorkspaceSettings | null
): AppearanceSettings {
  const ap = settings?.appearance;
  const resolvedTheme = normalizeSurfaceTheme(ap?.theme ?? theme);
  const resolvedAccent = ap?.accentColor || settings?.accentColor || 'indigo';
  const resolvedFont = normalizeFontFamily(ap?.fontFamily ?? settings?.fontFamily);
  const resolvedFontSize = ap?.fontSize ?? settings?.editorFontSize ?? 'md';
  const resolvedWidth = normalizePageWidth(ap?.pageWidth, settings?.defaultWideDocs);
  const resolvedDensity = normalizeUiDensity(ap?.uiDensity ?? settings?.uiDensity);

  return {
    theme: resolvedTheme,
    accentColor: resolvedAccent,
    fontFamily: resolvedFont,
    fontSize: resolvedFontSize,
    pageWidth: resolvedWidth,
    uiDensity: resolvedDensity,
  };
}

export function getFontFamilyStack(font: AppearanceFontFamily): string {
  switch (font) {
    case 'serif':
      return "'Newsreader', 'Lora', Georgia, 'Cambria', 'Times New Roman', serif";
    case 'mono':
      return "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Consolas, monospace";
    case 'sans':
    default:
      return "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  }
}

export function getEditorFontMetrics(size: 'sm' | 'md' | 'lg'): {
  fontSize: string;
  lineHeight: string;
} {
  switch (size) {
    case 'sm':
      return { fontSize: '14px', lineHeight: '1.62' };
    case 'lg':
      return { fontSize: '17.5px', lineHeight: '1.78' };
    case 'md':
    default:
      return { fontSize: '15.5px', lineHeight: '1.7' };
  }
}

export function getPageWidthMax(width: PageWidthMode): string {
  switch (width) {
    case 'narrow':
      return '680px';
    case 'full':
      return '100%';
    case 'standard':
    default:
      return '820px';
  }
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function applyAppearanceToDom(
  appearance: AppearanceSettings,
  extra?: { borderRadius?: string; reduceMotion?: boolean }
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const surface = getSurfaceThemeMeta(appearance.theme);
  const isDark = surface.isDark;

  root.dataset.theme = surface.id;
  root.dataset.density = appearance.uiDensity;

  root.classList.toggle('dark', isDark);
  root.classList.toggle('dark-deep', surface.id === 'amoled');
  root.classList.toggle('density-compact', appearance.uiDensity === 'compact');
  root.classList.toggle('density-comfortable', appearance.uiDensity === 'comfortable');
  root.classList.toggle('radius-sharp', extra?.borderRadius === 'sharp');
  root.classList.toggle('radius-round', extra?.borderRadius === 'round');
  root.classList.toggle('reduce-motion', Boolean(extra?.reduceMotion));

  // Accent handling: calibrated preset via data-accent, or custom hex fallback
  if (isAccentPresetId(appearance.accentColor)) {
    root.dataset.accent = appearance.accentColor;
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-hover');
    root.style.removeProperty('--accent-soft');
    root.style.removeProperty('--accent-foreground');
    root.style.removeProperty('--bg-active');
    root.style.removeProperty('--text-active');
  } else {
    root.dataset.accent = 'custom';
    const rawHex = appearance.accentColor || '#4F46E5';
    const cleanHex = rawHex.replace('#', '');
    const fullHex =
      cleanHex.length === 3
        ? cleanHex
            .split('')
            .map((c) => c + c)
            .join('')
        : cleanHex;
    const num = parseInt(fullHex, 16);
    if (!Number.isNaN(num) && fullHex.length === 6) {
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      const mix = (target: number, ratio: number) => {
        const mr = Math.round(r + (target - r) * ratio);
        const mg = Math.round(g + (target - g) * ratio);
        const mb = Math.round(b + (target - b) * ratio);
        return `rgb(${mr}, ${mg}, ${mb})`;
      };
      const fg = getRelativeLuminance(r, g, b) > 0.45 ? '#1A1C1E' : '#FFFFFF';
      root.style.setProperty('--accent', rawHex);
      root.style.setProperty('--accent-hover', isDark ? mix(255, 0.14) : mix(0, 0.14));
      root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.22 : 0.13})`);
      root.style.setProperty('--accent-foreground', fg);
      root.style.setProperty('--bg-active', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.22 : 0.13})`);
      root.style.setProperty('--text-active', isDark ? mix(255, 0.34) : mix(0, 0.22));
    } else {
      root.dataset.accent = 'indigo';
    }
  }

  // Typography & editor metrics
  const fontStack = getFontFamilyStack(appearance.fontFamily);
  const { fontSize, lineHeight } = getEditorFontMetrics(appearance.fontSize);
  root.style.setProperty('--app-font-family', fontStack);
  root.style.setProperty('--editor-font-family', fontStack);
  root.style.setProperty('--editor-font-size', fontSize);
  root.style.setProperty('--editor-line-height', lineHeight);

  // Dynamic PWA theme-color
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', surface.themeColor);
  }

  // Sync Android StatusBar when running inside Capacitor
  if (typeof window !== 'undefined') {
    const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
    if (
      w.Capacitor?.isNativePlatform?.() ||
      window.location?.protocol === 'capacitor:' ||
      window.location?.protocol === 'ionic:'
    ) {
      void import('../core/platform/capacitorBridge')
        .then((m) => m.syncCapacitorStatusBar(surface.id, surface.themeColor))
        .catch(() => {});
    }
  }

  // Mirror to localStorage for zero-flash (Anti-FOUC) bootstrap
  try {
    localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({
        theme: surface.id,
        accentColor: appearance.accentColor,
        fontFamily: appearance.fontFamily,
        fontSize: appearance.fontSize,
        pageWidth: appearance.pageWidth,
        uiDensity: appearance.uiDensity,
        themeColor: surface.themeColor,
      })
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function getAccentDisplayHex(accentColor: string, isDark: boolean): string {
  const preset = ACCENT_PRESETS.find((p) => p.id === accentColor);
  if (preset) return isDark ? preset.darkHex : preset.lightHex;
  if (accentColor.startsWith('#')) return accentColor;
  return isDark ? '#818CF8' : '#4F46E5';
}
