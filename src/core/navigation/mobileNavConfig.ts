export type MobileNavActionId =
  | 'home'
  | 'spaces'
  | 'new-note'
  | 'quick-capture'
  | 'search'
  | 'recent'
  | 'databases'
  | 'graph'
  | 'vault'
  | 'focus'
  | 'settings';

export interface MobileNavConfig {
  items: MobileNavActionId[];
  showLabels: boolean;
  updatedAt?: number;
}

export interface MobileNavActionMeta {
  id: MobileNavActionId;
  label: string;
  description: string;
  accentHighlight?: boolean;
}

export const MOBILE_NAV_MIN_ITEMS = 3;
export const MOBILE_NAV_MAX_ITEMS = 5;

export const DEFAULT_MOBILE_NAV_ITEMS: MobileNavActionId[] = [
  'home',
  'spaces',
  'new-note',
  'search',
  'settings',
];

export const DEFAULT_MOBILE_NAV_CONFIG: MobileNavConfig = {
  items: [...DEFAULT_MOBILE_NAV_ITEMS],
  showLabels: true,
};

export const MOBILE_NAV_CATALOG: MobileNavActionMeta[] = [
  {
    id: 'home',
    label: 'Início',
    description: 'Abre a tela inicial com fixadas, recentes e widgets',
  },
  {
    id: 'spaces',
    label: 'Espaços',
    description: 'Abre o menu lateral com todos os espaços e pastas',
  },
  {
    id: 'new-note',
    label: 'Nova Nota',
    description: 'Cria uma nota no espaço ativo (toque longo abre opções)',
    accentHighlight: true,
  },
  {
    id: 'quick-capture',
    label: 'Captura',
    description: 'Abre o Scratchpad / Captura Rápida de ideias',
  },
  {
    id: 'search',
    label: 'Buscar',
    description: 'Busca instantânea em títulos, conteúdo e comandos',
  },
  {
    id: 'recent',
    label: 'Recentes',
    description: 'Lista rápida das últimas notas editadas ou acessadas',
  },
  {
    id: 'databases',
    label: 'Bases',
    description: 'Acessa suas bases de dados (Tabela, Kanban, Calendário)',
  },
  {
    id: 'graph',
    label: 'Grafo',
    description: 'Abre o Grafo de Conhecimento interativo',
  },
  {
    id: 'vault',
    label: 'Cofre',
    description: 'Tranca ou desbloqueia o Cofre privado em 1 toque',
  },
  {
    id: 'focus',
    label: 'Foco',
    description: 'Alterna o Modo Foco (Zen) sem distrações',
  },
  {
    id: 'settings',
    label: 'Ajustes',
    description: 'Abre as configurações do aplicativo e aparência',
  },
];

const VALID_ACTION_IDS = new Set<string>(MOBILE_NAV_CATALOG.map((item) => item.id));

export function isValidMobileNavActionId(value: unknown): value is MobileNavActionId {
  return typeof value === 'string' && VALID_ACTION_IDS.has(value);
}

export function getMobileNavActionMeta(id: MobileNavActionId): MobileNavActionMeta {
  return (
    MOBILE_NAV_CATALOG.find((item) => item.id === id) ?? {
      id,
      label: id,
      description: '',
    }
  );
}

/**
 * Pure sanitizer for MobileNavConfig:
 * - Drops invalid/unknown IDs and duplicates while preserving chosen order.
 * - Guarantees between 3 (min) and 5 (max) items, padding with defaults if needed.
 * - Provides a clean fallback when `input` is undefined/null (legacy workspaces).
 */
export function sanitizeMobileNavConfig(
  input?: Partial<MobileNavConfig> | null
): MobileNavConfig {
  const showLabels =
    input && typeof input.showLabels === 'boolean'
      ? input.showLabels
      : DEFAULT_MOBILE_NAV_CONFIG.showLabels;

  const updatedAt =
    input && typeof input.updatedAt === 'number' && Number.isFinite(input.updatedAt)
      ? input.updatedAt
      : undefined;

  const rawItems = Array.isArray(input?.items) ? input.items : [];
  const seen = new Set<MobileNavActionId>();
  const cleaned: MobileNavActionId[] = [];

  for (const candidate of rawItems) {
    if (!isValidMobileNavActionId(candidate)) continue;
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    cleaned.push(candidate);
    if (cleaned.length >= MOBILE_NAV_MAX_ITEMS) break;
  }

  // If completely empty (e.g. legacy/undefined), restore full 5-item default
  if (cleaned.length === 0) {
    return {
      items: [...DEFAULT_MOBILE_NAV_ITEMS],
      showLabels,
      ...(updatedAt !== undefined ? { updatedAt } : {}),
    };
  }

  // Enforce minimum of 3 items by completing from default order without duplicates
  if (cleaned.length < MOBILE_NAV_MIN_ITEMS) {
    for (const defItem of DEFAULT_MOBILE_NAV_ITEMS) {
      if (cleaned.length >= MOBILE_NAV_MIN_ITEMS) break;
      if (!seen.has(defItem)) {
        seen.add(defItem);
        cleaned.push(defItem);
      }
    }
  }

  return {
    items: cleaned,
    showLabels,
    ...(updatedAt !== undefined ? { updatedAt } : {}),
  };
}
