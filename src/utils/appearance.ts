import {
  AccentPresetId,
  AppearanceFontFamily,
  AppearanceSettings,
  DarkSurfaceTheme,
  DocumentCover,
  EditorHeadingScaleMode,
  EditorLineHeightMode,
  EditorMobileMarginMode,
  EditorParagraphSpacingMode,
  EditorSettings,
  LightSurfaceTheme,
  MobileToolbarItemId,
  MobileToolbarPosition,
  PageWidthMode,
  SurfaceStyleMode,
  SurfaceTheme,
  ThemeMode,
  UiDensityMode,
  UiFontFamily,
  WorkspaceSettings,
} from '../types/workspace';

export const APPEARANCE_STORAGE_KEY = 'zurea-appearance-v1';
export const EDITOR_FONT_SIZE_MIN = 14;
export const EDITOR_FONT_SIZE_MAX = 20;

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  theme: 'pure',
  followSystemTheme: false,
  preferredLightTheme: 'pure',
  preferredDarkTheme: 'graphite',
  accentColor: 'indigo',
  surfaceStyle: 'structured',
  uiFontFamily: 'sans',
  fontFamily: 'sans',
  fontSize: 'md',
  pageWidth: 'standard',
  uiDensity: 'default',
};

export const DEFAULT_MOBILE_TOOLBAR_ITEMS: MobileToolbarItemId[] = [
  'slash',
  'blockActions',
  'moveUp',
  'moveDown',
  'undo',
  'redo',
  'h1',
  'h2',
  'h3',
  'bold',
  'italic',
  'underline',
  'strike',
  'highlight',
  'checklist',
  'bulletList',
  'orderedList',
  'indent',
  'outdent',
  'callout',
  'toggle',
  'wikilink',
  'image',
  'attachment',
  'hideKeyboard',
];

export const MOBILE_TOOLBAR_ITEM_CATALOG: { id: MobileToolbarItemId; label: string }[] = [
  { id: 'slash', label: 'Inserir bloco (+)' },
  { id: 'blockActions', label: 'Ações do bloco (⋮⋮)' },
  { id: 'moveUp', label: 'Mover bloco para cima' },
  { id: 'moveDown', label: 'Mover bloco para baixo' },
  { id: 'undo', label: 'Desfazer' },
  { id: 'redo', label: 'Refazer' },
  { id: 'h1', label: 'Título 1 (H1)' },
  { id: 'h2', label: 'Título 2 (H2)' },
  { id: 'h3', label: 'Título 3 (H3)' },
  { id: 'bold', label: 'Negrito' },
  { id: 'italic', label: 'Itálico' },
  { id: 'underline', label: 'Sublinhado' },
  { id: 'strike', label: 'Riscado' },
  { id: 'highlight', label: 'Marca-texto' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'bulletList', label: 'Lista com marcadores' },
  { id: 'orderedList', label: 'Lista numerada' },
  { id: 'indent', label: 'Aumentar recuo' },
  { id: 'outdent', label: 'Diminuir recuo' },
  { id: 'callout', label: 'Callout' },
  { id: 'toggle', label: 'Bloco expansível (Toggle)' },
  { id: 'wikilink', label: 'Link interno ([[' },
  { id: 'image', label: 'Inserir foto' },
  { id: 'attachment', label: 'Inserir anexo' },
  { id: 'hideKeyboard', label: 'Esconder teclado' },
];

const VALID_MOBILE_TOOLBAR_ITEM_SET = new Set<string>(
  MOBILE_TOOLBAR_ITEM_CATALOG.map((item) => item.id)
);

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  fontSizePx: 16,
  lineHeight: 'comfortable',
  paragraphSpacing: 'normal',
  desktopWidth: 'standard',
  mobileMargin: 'standard',
  headingScale: 'balanced',
  autoHideHeaderOnScroll: true,
  openMobileInReadMode: true,
  showWordCountFooter: false,
  focusModeDimParagraphs: true,
  mobileToolbarPosition: 'keyboard',
  mobileToolbarItems: DEFAULT_MOBILE_TOOLBAR_ITEMS,
};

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
    id: 'sage-mist',
    name: 'Névoa Sálvia',
    description: 'Verde botânico suave para foco',
    isDark: false,
    bg: '#F3F7F4',
    surface: '#E9F1EC',
    border: '#D7E4DC',
    text: '#1D2A23',
    themeColor: '#F3F7F4',
  },
  {
    id: 'arctic-blue',
    name: 'Ártico',
    description: 'Claro frio com toque azulado',
    isDark: false,
    bg: '#F4F7FB',
    surface: '#EAF0F7',
    border: '#D9E2EE',
    text: '#1A2332',
    themeColor: '#F4F7FB',
  },
  {
    id: 'rose-sand',
    name: 'Areia Rosé',
    description: 'Claro acolhedor com matiz rosé',
    isDark: false,
    bg: '#FBF6F5',
    surface: '#F4EAE8',
    border: '#E8D8D5',
    text: '#2B1F22',
    themeColor: '#FBF6F5',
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
  {
    id: 'nord-night',
    name: 'Noite Nórdica',
    description: 'Azul-ardósia nórdico suave',
    isDark: true,
    bg: '#1C222D',
    surface: '#232B38',
    border: '#303B4D',
    text: '#E8EEF7',
    themeColor: '#1C222D',
  },
  {
    id: 'forest-night',
    name: 'Floresta Noturna',
    description: 'Verde profundo relaxante',
    isDark: true,
    bg: '#111A16',
    surface: '#17231E',
    border: '#24352E',
    text: '#E5F0EA',
    themeColor: '#111A16',
  },
  {
    id: 'midnight-plum',
    name: 'Ameixa Noturna',
    description: 'Roxo-noite elegante e suave',
    isDark: true,
    bg: '#171421',
    surface: '#1F1B2C',
    border: '#302A42',
    text: '#EFEBF8',
    themeColor: '#171421',
  },
  {
    id: 'espresso',
    name: 'Café Espresso',
    description: 'Marrom escuro quente',
    isDark: true,
    bg: '#191512',
    surface: '#221D18',
    border: '#342C25',
    text: '#F1EAE2',
    themeColor: '#191512',
  },
];

export const LIGHT_SURFACE_THEMES: LightSurfaceTheme[] = [
  'pure',
  'warm-paper',
  'sage-mist',
  'arctic-blue',
  'rose-sand',
];

export const DARK_SURFACE_THEMES: DarkSurfaceTheme[] = [
  'graphite',
  'amoled',
  'nord-night',
  'forest-night',
  'midnight-plum',
  'espresso',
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
  { id: 'ocean', name: 'Oceano', lightHex: '#2563EB', darkHex: '#60A5FA', foreground: '#FFFFFF' },
  { id: 'cyan', name: 'Ciano', lightHex: '#0891B2', darkHex: '#22D3EE', foreground: '#FFFFFF' },
  { id: 'teal', name: 'Turquesa', lightHex: '#0D9488', darkHex: '#2DD4BF', foreground: '#FFFFFF' },
  { id: 'emerald', name: 'Esmeralda', lightHex: '#059669', darkHex: '#34D399', foreground: '#FFFFFF' },
  { id: 'amber', name: 'Âmbar', lightHex: '#D97706', darkHex: '#FBBF24', foreground: '#1A1C1E' },
  { id: 'gold', name: 'Ouro', lightHex: '#CA8A04', darkHex: '#FACC15', foreground: '#1A1C1E' },
  { id: 'terracotta', name: 'Terracota', lightHex: '#C25934', darkHex: '#EA845E', foreground: '#FFFFFF' },
  { id: 'crimson', name: 'Carmim', lightHex: '#DC2626', darkHex: '#F87171', foreground: '#FFFFFF' },
  { id: 'rose', name: 'Rosa', lightHex: '#E11D48', darkHex: '#FB7185', foreground: '#FFFFFF' },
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
    case 'sage-mist':
    case 'arctic-blue':
    case 'rose-sand':
    case 'graphite':
    case 'amoled':
    case 'nord-night':
    case 'forest-night':
    case 'midnight-plum':
    case 'espresso':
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
  return (DARK_SURFACE_THEMES as string[]).includes(norm);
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
  if (density === 'compact') return 'compact';
  if (density === 'comfortable') return 'comfortable';
  return 'default';
}

export function normalizeSurfaceStyle(style?: SurfaceStyleMode | string): SurfaceStyleMode {
  return style === 'minimal' ? 'minimal' : 'structured';
}

export function normalizeUiFontFamily(font?: UiFontFamily | string): UiFontFamily {
  return font === 'system' ? 'system' : 'sans';
}

export function normalizePageWidth(
  width?: PageWidthMode | string,
  defaultWideDocs?: boolean
): PageWidthMode {
  if (width === 'narrow' || width === 'standard' || width === 'wide' || width === 'full') {
    return width;
  }
  return defaultWideDocs ? 'full' : 'standard';
}

export function clampEditorFontSizePx(value: unknown, fallback = DEFAULT_EDITOR_SETTINGS.fontSizePx): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(EDITOR_FONT_SIZE_MIN, Math.min(EDITOR_FONT_SIZE_MAX, num)));
}

export function legacyFontSizeToPx(size?: 'sm' | 'md' | 'lg'): number {
  if (size === 'sm') return 14;
  if (size === 'lg') return 18;
  return 16;
}

export function fontSizePxToLegacy(px: number): 'sm' | 'md' | 'lg' {
  if (px <= 14) return 'sm';
  if (px >= 18) return 'lg';
  return 'md';
}

export function resolveEditorSettings(settings?: WorkspaceSettings | null): EditorSettings {
  const ed = settings?.editor;
  const legacyPx = legacyFontSizeToPx(settings?.appearance?.fontSize ?? settings?.editorFontSize);
  const fontSizePx =
    ed?.fontSizePx !== undefined
      ? clampEditorFontSizePx(ed.fontSizePx, legacyPx)
      : legacyPx;

  const lineHeight: EditorLineHeightMode =
    ed?.lineHeight === 'compact' || ed?.lineHeight === 'comfortable' || ed?.lineHeight === 'wide'
      ? ed.lineHeight
      : DEFAULT_EDITOR_SETTINGS.lineHeight;

  const paragraphSpacing: EditorParagraphSpacingMode =
    ed?.paragraphSpacing === 'compact' ||
    ed?.paragraphSpacing === 'normal' ||
    ed?.paragraphSpacing === 'wide'
      ? ed.paragraphSpacing
      : DEFAULT_EDITOR_SETTINGS.paragraphSpacing;

  const desktopWidth = normalizePageWidth(
    ed?.desktopWidth ?? settings?.appearance?.pageWidth,
    settings?.defaultWideDocs
  );

  const mobileMargin: EditorMobileMarginMode =
    ed?.mobileMargin === 'compact' ||
    ed?.mobileMargin === 'standard' ||
    ed?.mobileMargin === 'comfortable'
      ? ed.mobileMargin
      : DEFAULT_EDITOR_SETTINGS.mobileMargin;

  const headingScale: EditorHeadingScaleMode =
    ed?.headingScale === 'editorial' ? 'editorial' : 'balanced';

  return {
    fontSizePx,
    lineHeight,
    paragraphSpacing,
    desktopWidth,
    mobileMargin,
    headingScale,
    autoHideHeaderOnScroll:
      typeof ed?.autoHideHeaderOnScroll === 'boolean'
        ? ed.autoHideHeaderOnScroll
        : DEFAULT_EDITOR_SETTINGS.autoHideHeaderOnScroll,
    openMobileInReadMode:
      typeof ed?.openMobileInReadMode === 'boolean'
        ? ed.openMobileInReadMode
        : DEFAULT_EDITOR_SETTINGS.openMobileInReadMode,
    showWordCountFooter:
      typeof ed?.showWordCountFooter === 'boolean'
        ? ed.showWordCountFooter
        : DEFAULT_EDITOR_SETTINGS.showWordCountFooter,
    focusModeDimParagraphs:
      typeof ed?.focusModeDimParagraphs === 'boolean'
        ? ed.focusModeDimParagraphs
        : DEFAULT_EDITOR_SETTINGS.focusModeDimParagraphs,
    headingLevelStyles: ed?.headingLevelStyles,
    mobileToolbarPosition: ((): MobileToolbarPosition => {
      const p = ed?.mobileToolbarPosition;
      return p === 'top' || p === 'side-right' || p === 'side-left' || p === 'keyboard'
        ? p
        : 'keyboard';
    })(),
    mobileToolbarItems: ((): MobileToolbarItemId[] => {
      if (!Array.isArray(ed?.mobileToolbarItems) || ed.mobileToolbarItems.length === 0) {
        return [...DEFAULT_MOBILE_TOOLBAR_ITEMS];
      }
      const seen = new Set<MobileToolbarItemId>();
      const cleaned: MobileToolbarItemId[] = [];
      for (const id of ed.mobileToolbarItems) {
        if (typeof id === 'string' && VALID_MOBILE_TOOLBAR_ITEM_SET.has(id) && !seen.has(id as MobileToolbarItemId)) {
          seen.add(id as MobileToolbarItemId);
          cleaned.push(id as MobileToolbarItemId);
        }
      }
      return cleaned.length > 0 ? cleaned : [...DEFAULT_MOBILE_TOOLBAR_ITEMS];
    })(),
  };
}

export function resolveEffectiveSurfaceTheme(
  appearance: Pick<AppearanceSettings, 'theme' | 'followSystemTheme' | 'preferredLightTheme' | 'preferredDarkTheme'>,
  prefersDarkOverride?: boolean
): SurfaceTheme {
  if (!appearance.followSystemTheme) {
    return normalizeSurfaceTheme(appearance.theme);
  }
  const prefersDark =
    typeof prefersDarkOverride === 'boolean'
      ? prefersDarkOverride
      : typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : false;
  if (prefersDark) {
    return appearance.preferredDarkTheme &&
      (DARK_SURFACE_THEMES as string[]).includes(appearance.preferredDarkTheme)
      ? appearance.preferredDarkTheme
      : 'graphite';
  }
  return appearance.preferredLightTheme &&
    (LIGHT_SURFACE_THEMES as string[]).includes(appearance.preferredLightTheme)
    ? appearance.preferredLightTheme
    : 'pure';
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
  const resolvedWidth = normalizePageWidth(
    settings?.editor?.desktopWidth ?? ap?.pageWidth,
    settings?.defaultWideDocs
  );
  const resolvedDensity = normalizeUiDensity(ap?.uiDensity ?? settings?.uiDensity);
  const resolvedSurfaceStyle = normalizeSurfaceStyle(ap?.surfaceStyle);
  const resolvedUiFont = normalizeUiFontFamily(ap?.uiFontFamily);
  const preferredLightTheme: LightSurfaceTheme =
    ap?.preferredLightTheme && (LIGHT_SURFACE_THEMES as string[]).includes(ap.preferredLightTheme)
      ? ap.preferredLightTheme
      : 'pure';
  const preferredDarkTheme: DarkSurfaceTheme =
    ap?.preferredDarkTheme && (DARK_SURFACE_THEMES as string[]).includes(ap.preferredDarkTheme)
      ? ap.preferredDarkTheme
      : 'graphite';

  return {
    theme: resolvedTheme,
    followSystemTheme: Boolean(ap?.followSystemTheme),
    preferredLightTheme,
    preferredDarkTheme,
    accentColor: resolvedAccent,
    surfaceStyle: resolvedSurfaceStyle,
    uiFontFamily: resolvedUiFont,
    fontFamily: resolvedFont,
    fontSize: resolvedFontSize,
    pageWidth: resolvedWidth,
    uiDensity: resolvedDensity,
  };
}

export function getUiFontFamilyStack(font: UiFontFamily): string {
  if (font === 'system') {
    return "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif";
  }
  return "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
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

export function getEditorLineHeightValue(mode: EditorLineHeightMode): string {
  switch (mode) {
    case 'compact':
      return '1.45';
    case 'wide':
      return '1.85';
    case 'comfortable':
    default:
      return '1.65';
  }
}

export function getEditorParagraphSpacingValue(mode: EditorParagraphSpacingMode): string {
  switch (mode) {
    case 'compact':
      return '0.4em';
    case 'wide':
      return '0.95em';
    case 'normal':
    default:
      return '0.65em';
  }
}

export function getEditorMobileMarginValue(mode: EditorMobileMarginMode): string {
  switch (mode) {
    case 'compact':
      return '14px';
    case 'comfortable':
      return '26px';
    case 'standard':
    default:
      return '20px';
  }
}

export function getEditorFontMetrics(size: 'sm' | 'md' | 'lg'): {
  fontSize: string;
  lineHeight: string;
} {
  switch (size) {
    case 'sm':
      return { fontSize: '14px', lineHeight: '1.6' };
    case 'lg':
      return { fontSize: '18px', lineHeight: '1.78' };
    case 'md':
    default:
      return { fontSize: '16px', lineHeight: '1.65' };
  }
}

export function getPageWidthMax(width: PageWidthMode): string {
  switch (width) {
    case 'narrow':
      return '680px';
    case 'wide':
      return '960px';
    case 'full':
      return '100%';
    case 'standard':
    default:
      return '780px';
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
  extra?: { borderRadius?: string; reduceMotion?: boolean; editor?: EditorSettings }
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const effectiveTheme = resolveEffectiveSurfaceTheme(appearance);
  const surface = getSurfaceThemeMeta(effectiveTheme);
  const isDark = surface.isDark;
  const surfaceStyle = normalizeSurfaceStyle(appearance.surfaceStyle);
  const editorCfg = extra?.editor ?? DEFAULT_EDITOR_SETTINGS;

  root.dataset.theme = surface.id;
  root.dataset.density = appearance.uiDensity;
  root.dataset.surfaceStyle = surfaceStyle;
  root.dataset.headingScale = editorCfg.headingScale;
  root.dataset.focusDim = editorCfg.focusModeDimParagraphs ? 'true' : 'false';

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

  // Separate UI typography and Editor typography + fine editor CSS custom properties
  const uiFontStack = getUiFontFamilyStack(normalizeUiFontFamily(appearance.uiFontFamily));
  const editorFontStack = getFontFamilyStack(appearance.fontFamily);
  const clampedFontSizePx = clampEditorFontSizePx(editorCfg.fontSizePx);
  const lineHeight = getEditorLineHeightValue(editorCfg.lineHeight);
  const paragraphSpacing = getEditorParagraphSpacingValue(editorCfg.paragraphSpacing);
  const mobileMargin = getEditorMobileMarginValue(editorCfg.mobileMargin);
  const desktopWidth = getPageWidthMax(editorCfg.desktopWidth);

  root.style.setProperty('--app-font-family', uiFontStack);
  root.style.setProperty('--editor-font-family', editorFontStack);
  root.style.setProperty('--editor-font-size', `${clampedFontSizePx}px`);
  root.style.setProperty('--editor-line-height', lineHeight);
  root.style.setProperty('--editor-paragraph-spacing', paragraphSpacing);
  root.style.setProperty('--editor-mobile-margin', mobileMargin);
  root.style.setProperty('--editor-max-width', desktopWidth);

  // Per-level Heading customization (H1 - H4): text color, block background, block border
  const hStyles = editorCfg.headingLevelStyles;
  (['h1', 'h2', 'h3', 'h4'] as const).forEach((lvl) => {
    const cfg = hStyles?.[lvl];
    const borderKey = `${lvl}Border` as 'h1Border' | 'h2Border' | 'h3Border' | 'h4Border';
    const hasBgKey = `${lvl}HasBg` as 'h1HasBg' | 'h2HasBg' | 'h3HasBg' | 'h4HasBg';

    if (cfg?.color) {
      root.style.setProperty(`--${lvl}-color`, cfg.color);
    } else {
      root.style.removeProperty(`--${lvl}-color`);
    }

    if (cfg?.bgColor) {
      root.style.setProperty(`--${lvl}-bg`, cfg.bgColor);
      root.dataset[hasBgKey] = 'true';
    } else {
      root.style.removeProperty(`--${lvl}-bg`);
      delete root.dataset[hasBgKey];
    }

    if (cfg?.borderColor) {
      root.style.setProperty(`--${lvl}-border-color`, cfg.borderColor);
    } else {
      root.style.removeProperty(`--${lvl}-border-color`);
    }

    if (cfg?.borderStyle) {
      root.dataset[borderKey] = cfg.borderStyle;
    } else {
      delete root.dataset[borderKey];
    }
  });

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
        surfaceStyle,
        uiFontFamily: appearance.uiFontFamily ?? 'sans',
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
