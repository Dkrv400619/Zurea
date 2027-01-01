export type LightSurfaceTheme = 'pure' | 'warm-paper' | 'sage-mist' | 'arctic-blue' | 'rose-sand';

export type DarkSurfaceTheme =
  | 'graphite'
  | 'amoled'
  | 'nord-night'
  | 'forest-night'
  | 'midnight-plum'
  | 'espresso';

export type SurfaceTheme = LightSurfaceTheme | DarkSurfaceTheme;

import type { MobileNavConfig } from '../core/navigation/mobileNavConfig';
import type { FlashcardSchedule, FlashcardStudyStats } from '../core/study/flashcardsEngine';

export type { MobileNavActionId, MobileNavConfig } from '../core/navigation/mobileNavConfig';

export type ThemeMode = 'light' | 'dark' | 'dark-deep' | SurfaceTheme;

export type AccentPresetId =
  | 'indigo'
  | 'ocean'
  | 'cyan'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'gold'
  | 'terracotta'
  | 'crimson'
  | 'rose'
  | 'violet'
  | 'slate';

export type AppearanceFontFamily = 'sans' | 'serif' | 'mono';

export type UiFontFamily = 'system' | 'sans';

export type PageWidthMode = 'narrow' | 'standard' | 'wide' | 'full';

export type UiDensityMode = 'compact' | 'default' | 'comfortable';

export type SurfaceStyleMode = 'structured' | 'minimal';

export type EditorLineHeightMode = 'compact' | 'comfortable' | 'wide';

export type EditorParagraphSpacingMode = 'compact' | 'normal' | 'wide';

export type EditorMobileMarginMode = 'compact' | 'standard' | 'comfortable';

export type EditorHeadingScaleMode = 'balanced' | 'editorial';

export type HeadingBorderStyle = 'none' | 'left' | 'bottom' | 'box' | 'top-bottom';

export interface HeadingLevelStyle {
  color?: string;
  bgColor?: string;
  borderStyle?: HeadingBorderStyle;
  borderColor?: string;
}

export interface HeadingLevelStylesMap {
  h1?: HeadingLevelStyle;
  h2?: HeadingLevelStyle;
  h3?: HeadingLevelStyle;
  h4?: HeadingLevelStyle;
}

export interface AppearanceSettings {
  theme: SurfaceTheme;
  followSystemTheme?: boolean;
  preferredLightTheme?: LightSurfaceTheme;
  preferredDarkTheme?: DarkSurfaceTheme;
  accentColor: AccentPresetId | string;
  surfaceStyle?: SurfaceStyleMode;
  uiFontFamily?: UiFontFamily;
  fontFamily: AppearanceFontFamily;
  fontSize: 'sm' | 'md' | 'lg';
  pageWidth: PageWidthMode;
  uiDensity: UiDensityMode;
}

export type MobileToolbarPosition = 'keyboard' | 'top' | 'side-right' | 'side-left';

export type MobileToolbarItemId =
  | 'slash'
  | 'blockActions'
  | 'moveUp'
  | 'moveDown'
  | 'undo'
  | 'redo'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'highlight'
  | 'checklist'
  | 'bulletList'
  | 'orderedList'
  | 'indent'
  | 'outdent'
  | 'callout'
  | 'toggle'
  | 'wikilink'
  | 'image'
  | 'attachment'
  | 'hideKeyboard';

export interface EditorSettings {
  fontSizePx: number; // 14..20
  lineHeight: EditorLineHeightMode; // 1.45 | 1.65 | 1.85
  paragraphSpacing: EditorParagraphSpacingMode; // compact | normal | wide
  desktopWidth: PageWidthMode; // narrow (680px) | standard (780px) | wide (960px) | full (100%)
  mobileMargin: EditorMobileMarginMode; // compact (14px) | standard (20px) | comfortable (26px)
  headingScale: EditorHeadingScaleMode; // balanced | editorial
  autoHideHeaderOnScroll: boolean;
  openMobileInReadMode: boolean;
  showWordCountFooter: boolean;
  focusModeDimParagraphs: boolean;
  headingLevelStyles?: HeadingLevelStylesMap;
  mobileToolbarPosition?: MobileToolbarPosition;
  mobileToolbarItems?: MobileToolbarItemId[];
}

export interface DocumentCover {
  type: 'gradient' | 'solid' | 'image';
  value: string;
  positionY?: number; // 0 to 100
}

export type PageTintId = 'default' | 'warm' | 'ocean' | 'sage' | 'lavender' | 'amber';
export type PageCoverHeight = 'compact' | 'medium' | 'tall';

export interface DocumentDisplayPrefs {
  fontFamily?: AppearanceFontFamily;
  pageWidth?: PageWidthMode;
  fontSize?: 'sm' | 'md' | 'lg';
  coverHeight?: PageCoverHeight;
  pageTint?: PageTintId;
  hideIcon?: boolean;
  hideProperties?: boolean;
  hideComments?: boolean;
  readOnly?: boolean;
}

export type FieldType =
  | 'text'
  | 'number'
  | 'select'
  | 'multi-select'
  | 'date'
  | 'checkbox'
  | 'url'
  | 'relation'
  | 'rollup'
  | 'formula';

export type RollupAggregation =
  | 'count'
  | 'count_values'
  | 'sum'
  | 'avg'
  | 'min'
  | 'max'
  | 'percent_checked'
  | 'percent_unchecked'
  | 'show_original';

export interface RollupConfig {
  relationPropertyId: string;
  targetPropertyId?: string;
  aggregation: RollupAggregation;
}

export interface EntityTemplate {
  id: string;
  name: string;
  icon?: string;
  defaultProperties: Record<string, FieldValue>;
  defaultContent: string;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SelectOption {
  id: string;
  label: string;
  color: string;
}

export interface FieldDefinition {
  id: string;
  name: string;
  type: FieldType;
  options?: SelectOption[];
  targetDatabaseId?: string;
  reverseFieldId?: string;
  rollupConfig?: RollupConfig;
  formulaExpression?: string;
  required?: boolean;
  isSystem?: boolean;
}

export type FieldValue = string | number | boolean | string[] | null | undefined;

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerType: 'entity_created' | 'field_changed';
  triggerFieldId?: string;
  triggerEqualsValue?: string;
  actionType: 'set_field' | 'notify_inbox';
  actionFieldId?: string;
  actionValue?: string;
  actionMessage?: string;
}

export interface ActionButton {
  id: string;
  name: string;
  icon: string;
  color: string;
  actionType: 'set_field' | 'duplicate' | 'notify_inbox';
  targetFieldId?: string;
  targetValue?: string;
  message?: string;
}

export type SpaceViewMode = 'gallery' | 'list' | 'table';

export interface EncryptedVaultPayload {
  iv: string; // base64 12-byte IV
  ciphertext: string; // base64 AES-256-GCM ciphertext
}

export interface VaultConfig {
  enabled: boolean;
  kdfSalt: string; // 16-byte base64
  iterations: number; // 310000
  verifier: EncryptedVaultPayload;
  autoLockMinutes: 0 | 5 | 15 | 30;
  lockOnHidden: boolean;
}

export interface Space {
  id: string;
  parentSpaceId?: string | null;
  name: string;
  icon: string;
  color: string;
  coverUrl?: string;
  defaultProperties?: DocProperty[];
  defaultViewMode?: SpaceViewMode;
  defaultViewId?: string;
  cardPreview?: 'cover' | 'content' | 'none';
  cardSize?: 'small' | 'medium' | 'large';
  showPageIcon?: boolean;
  isHidden?: boolean;
  isLocked?: boolean;
  aiDisabled?: boolean;
  order?: number;
  isFavorite?: boolean;
  isTutorial?: boolean;
  createdAt: string;
}

export interface Database {
  id: string;
  spaceId: string;
  name: string;
  icon: string;
  color: string;
  fields: FieldDefinition[];
  templates?: EntityTemplate[];
  automations?: AutomationRule[];
  buttons?: ActionButton[];
  createdAt: string;
}

export interface Entity {
  id: string;
  databaseId: string;
  name: string;
  icon?: string;
  coverUrl?: string;
  displayPrefs?: DocumentDisplayPrefs;
  aiDisabled?: boolean;
  values: Record<string, FieldValue>;
  content: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type ViewType =
  | 'table'
  | 'board'
  | 'list'
  | 'calendar'
  | 'timeline'
  | 'gallery'
  | 'feed'
  | 'form';

export interface CalendarViewConfig {
  datePropertyId?: string;
  mode?: 'month' | 'week';
  colorByPropertyId?: string;
}

export interface TimelineViewConfig {
  startDatePropertyId?: string;
  endDatePropertyId?: string;
  zoom?: 'day' | 'week' | 'month';
  colorByPropertyId?: string;
}

export type DatabaseChartType = 'bar' | 'line' | 'donut' | 'progress';
export type DatabaseChartMetric = 'count' | 'sum' | 'avg' | 'percent_checked';

export interface DatabaseChartConfig {
  databaseId: string;
  chartType: DatabaseChartType;
  groupByPropertyId: string; // fieldId or 'none'
  metric: DatabaseChartMetric;
  valuePropertyId?: string;
  title?: string;
  targetValue?: number; // optional goal for progress chart
  filterFieldId?: string;
  filterValue?: string;
}

export interface HomeChartWidgetConfig extends DatabaseChartConfig {
  id: string;
}

export interface HomeConfig {
  showChartsWidget?: boolean;
  charts?: HomeChartWidgetConfig[];
}

export interface DatabaseView {
  id: string;
  spaceId: string;
  databaseId: string;
  name: string;
  icon?: string;
  coverUrl?: string;
  type: ViewType;
  groupByFieldId?: string;
  dateFieldId?: string;
  startDateFieldId?: string;
  endDateFieldId?: string;
  calendarConfig?: CalendarViewConfig;
  timelineConfig?: TimelineViewConfig;
  sortFieldId?: string;
  sortDirection?: 'asc' | 'desc';
  filterFieldId?: string;
  filterOperator?: 'equals' | 'not_equals' | 'contains' | 'is_empty' | 'is_not_empty';
  filterValue?: string;
  hiddenFieldIds?: string[];
  cardPreview?: 'cover' | 'content' | 'none';
  cardSize?: 'small' | 'medium' | 'large';
  fitImage?: boolean;
  showPageIcon?: boolean;
  wrapColumns?: boolean;
  openPagesIn?: 'side-peek' | 'full';
  createdAt: string;
  updatedAt?: string;
}

export type DocPropertyType =
  | 'text'
  | 'number'
  | 'select'
  | 'multi-select'
  | 'date'
  | 'checkbox'
  | 'url';

export interface DocProperty {
  id: string;
  name: string;
  type: DocPropertyType;
  value: FieldValue;
  options?: SelectOption[];
  inheritedFrom?: string;
}

export interface DocumentVersion {
  id: string;
  date: string; // YYYY-MM-DD
  savedAt: string; // ISO timestamp
  title: string;
  content: string;
  properties?: DocProperty[];
  manual?: boolean;
  label?: string;
}

export type DocumentEditLogAction =
  | 'created'
  | 'edited'
  | 'renamed'
  | 'properties'
  | 'cover'
  | 'snapshot'
  | 'restored';

export interface DocumentEditLogEntry {
  id: string;
  timestamp: string; // ISO timestamp
  action: DocumentEditLogAction;
  summary: string;
  wordDelta?: number;
}

export interface DocumentItem {
  id: string;
  spaceId: string | null; // null => Personal / Private
  parentId?: string | null; // Nested document support
  title: string;
  icon: string;
  coverUrl?: string;
  cover?: DocumentCover;
  displayPrefs?: DocumentDisplayPrefs;
  properties?: DocProperty[];
  versions?: DocumentVersion[];
  editLog?: DocumentEditLogEntry[];
  childViewMode?: SpaceViewMode;
  cardPreview?: 'cover' | 'content' | 'none';
  cardSize?: 'small' | 'medium' | 'large';
  content: string;
  summary?: string;
  mermaidCode?: string;
  isPrivate: boolean;
  isDailyNote?: boolean;
  dailyDate?: string; // YYYY-MM-DD
  isTutorial?: boolean;
  isLocked?: boolean;
  aiDisabled?: boolean;
  encryptedPayload?: EncryptedVaultPayload;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WhiteboardNode {
  id: string;
  type: 'sticky' | 'card' | 'entity';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: string;
  entityId?: string;
}

export interface WhiteboardEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  label?: string;
}

export interface Whiteboard {
  id: string;
  spaceId: string;
  name: string;
  icon: string;
  nodes: WhiteboardNode[];
  edges: WhiteboardEdge[];
  createdAt: string;
  updatedAt: string;
}

export type SettingsTabId =
  | 'appearance'
  | 'editor'
  | 'preferences'
  | 'notifications'
  | 'storage'
  | 'ai'
  | 'admin'
  | 'lab'
  | 'general'
  | 'users'
  | 'security'
  | 'public-sharing'
  | 'about';

export type AppRoute =
  | { page: 'home' }
  | { page: 'inbox' }
  | { page: 'graph' }
  | { page: 'flashcards' }
  | { page: 'reports' }
  | { page: 'investigation' }
  | { page: 'tutorial' }
  | { page: 'settings'; tab?: SettingsTabId }
  | { page: 'trash' }
  | { page: 'templates' }
  | { page: 'space'; id: string; parentDocId?: string | null }
  | { page: 'document'; id: string }
  | { page: 'database'; id: string; tab: 'fields' | 'relations' | 'automations' | 'buttons' }
  | { page: 'view'; id: string }
  | { page: 'entity'; id: string }
  | { page: 'whiteboard'; id: string };

export interface FavoriteRef {
  kind: 'space' | 'document' | 'view' | 'database' | 'entity' | 'whiteboard';
  id: string;
}

export interface InboxItem {
  id: string;
  title: string;
  description: string;
  targetRoute: AppRoute;
  read: boolean;
  createdAt: string;
}

export interface ColorSwatch {
  id: string;
  name: string;
  color: string;
}

export const DEFAULT_HIGHLIGHT_COLORS: ColorSwatch[] = [
  { id: 'hl-yellow', name: 'Amarelo', color: '#FEF08A' },
  { id: 'hl-green', name: 'Verde', color: '#BBF7D0' },
  { id: 'hl-blue', name: 'Azul', color: '#BFDBFE' },
  { id: 'hl-purple', name: 'Roxo', color: '#E9D5FF' },
  { id: 'hl-pink', name: 'Rosa', color: '#FBCFE8' },
  { id: 'hl-orange', name: 'Laranja', color: '#FED7AA' },
  { id: 'hl-red', name: 'Vermelho', color: '#FECACA' },
  { id: 'hl-grey', name: 'Cinza', color: '#E5E7EB' },
];

export const DEFAULT_TEXT_COLORS: ColorSwatch[] = [
  { id: 'tx-grey', name: 'Cinza', color: '#6B7280' },
  { id: 'tx-yellow', name: 'Amarelo', color: '#CA8A04' },
  { id: 'tx-green', name: 'Verde', color: '#16A34A' },
  { id: 'tx-teal', name: 'Verde-água', color: '#0D9488' },
  { id: 'tx-blue', name: 'Azul', color: '#2563EB' },
  { id: 'tx-purple', name: 'Roxo', color: '#9333EA' },
  { id: 'tx-pink', name: 'Rosa', color: '#DB2777' },
  { id: 'tx-red', name: 'Vermelho', color: '#DC2626' },
];

export const DEFAULT_FONT_SIZES: string[] = ['12px', '14px', '16px', '18px', '22px', '28px'];

export type AppLanguage = 'pt' | 'en';

export interface CustomHeadingStyle {
  id: string;
  name: string;
  level: 1 | 2 | 3 | 4;
  color: string;
  bgColor?: string;
  fontSize?: string;
  bold?: boolean;
}

export const DEFAULT_CUSTOM_HEADINGS: CustomHeadingStyle[] = [
  {
    id: 'ch-destaque',
    name: 'Título Destaque',
    level: 2,
    color: '#2563EB',
    bgColor: '#DBEAFE',
    fontSize: '22px',
    bold: true,
  },
  {
    id: 'ch-alerta',
    name: 'Ponto Quente / Alerta',
    level: 3,
    color: '#DC2626',
    bgColor: '#FEE2E2',
    fontSize: '18px',
    bold: true,
  },
  {
    id: 'ch-conceito',
    name: 'Conceito Chave',
    level: 3,
    color: '#7C3AED',
    bgColor: '#EDE9FE',
    fontSize: '18px',
    bold: true,
  },
];

export interface UserTemplate {
  id: string;
  name: string;
  icon: string;
  description: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface InlineCommentReply {
  id: string;
  author: string;
  initials: string;
  text: string;
  createdAt: string;
}

export interface InlineCommentThread {
  id: string;
  docKey: string;
  quote: string;
  resolved: boolean;
  replies: InlineCommentReply[];
  createdAt: string;
}

export interface NotificationPreferences {
  sources: {
    inbox: boolean;
    slack: boolean;
    email: boolean;
    desktop: boolean;
  };
  events: {
    all: boolean;
    accessGranted: boolean;
    assigned: boolean;
    mentioned: boolean;
    mentionMyself: boolean;
    commentAdded: boolean;
    reactionAdded: boolean;
    threadResolved: boolean;
    aiNotification: boolean;
    automationRule: boolean;
    watchEvents: boolean;
    integrationError: boolean;
    systemError: boolean;
  };
  watchRules: {
    onCreate: boolean;
    onAssign: boolean;
    onComment: boolean;
    onFavorite: boolean;
    unwatchFinalState: boolean;
  };
}

export type SidebarSpaceSort = 'manual' | 'name-asc' | 'name-desc' | 'recent';
export type SidebarItemSort = 'manual' | 'name-asc' | 'name-desc' | 'updated' | 'group-by-type';

export interface SidebarPrefs {
  showTypeBadges?: boolean;
  showItemCounts?: boolean;
  showFavoritesSection?: boolean;
  showHiddenSpaces?: boolean;
  hiddenSpaceIds?: string[];
  spaceSort?: SidebarSpaceSort;
  itemSort?: SidebarItemSort;
}

export interface WorkspaceSettings {
  language?: AppLanguage;
  accentColor: string;
  editorFontSize: 'sm' | 'md' | 'lg';
  defaultWideDocs: boolean;
  highlightColors?: ColorSwatch[];
  textColors?: ColorSwatch[];
  fontSizes?: string[];
  tableFontSize?: string;
  customHeadingStyles?: CustomHeadingStyle[];
  // Regional Format
  firstDayOfWeek?: 'sunday' | 'monday';
  weekendDays?: 'sat_sun' | 'fri_sat' | 'sun_only';
  dateFormat?: 'DD/MM/YYYY' | 'MMM DD, YYYY' | 'YYYY-MM-DD';
  timeFormat?: '24h' | '12h';
  numberFormat?: '1.234.567,89' | '1,234,567.89';
  // Appearance & Navigation
  appearance?: AppearanceSettings;
  editor?: Partial<EditorSettings>;
  showTabBar?: boolean;
  sidebarPrefs?: SidebarPrefs;
  homeConfig?: HomeConfig;
  vaultConfig?: VaultConfig;
  mobileNav?: MobileNavConfig;
  flashcardSchedules?: Record<string, FlashcardSchedule>;
  flashcardStats?: FlashcardStudyStats;
  tutorialsDismissed?: boolean;
  visualTheme?: 'warm' | 'neutral';
  fontFamily?: 'inter' | 'system' | 'serif' | 'mono';
  uiDensity?: 'compact' | 'default' | 'comfortable';
  borderRadius?: 'sharp' | 'soft' | 'round';
  reduceMotion?: boolean;
  animateAvatars?: boolean;
  onePanelNavigation?: boolean;
  // Desktop / App behavior
  onStartup?: 'last_tabs' | 'home' | 'daily_note';
  defaultNewTab?: 'top_sidebar' | 'home' | 'new_doc';
  badgeNotificationIcon?: boolean;
  checkSpelling?: boolean;
  // Workspace General & Sharing
  dailyNotesSpaceId?: string | null;
  workspaceLogoDataUrl?: string;
  disableDocuments?: boolean;
  publicSharingEnabled?: boolean;
  publicSharingAllowIndexing?: boolean;
  // Notifications
  notifications?: NotificationPreferences;
  // Experimental Lab
  experimental?: {
    zenFocusMode?: boolean;
    realtimeSyncPulse?: boolean;
    smartBacklinkPreview?: boolean;
  };
}

export type InvestigationNodeKind =
  | 'occurrence'
  | 'person'
  | 'vehicle'
  | 'location'
  | 'organization'
  | 'phone'
  | 'domain'
  | 'document'
  | 'finance'
  | 'event';

export type ReliabilityRating = 'A1' | 'B2' | 'C3' | 'D4';

export interface InvestigationLinkNode {
  id: string;
  kind: InvestigationNodeKind;
  label: string;
  subtitle?: string;
  roleBadge?: string;
  avatarDataUrl?: string;
  customIcon?: string;
  x: number;
  y: number;
  notes?: string;
}

export interface InvestigationLinkEdge {
  id: string;
  fromId: string;
  toId: string;
  label: string;
  confidence: 'confirmed' | 'probable' | 'alert' | 'hypothesis';
}

export interface InvestigationTimelineItem {
  id: string;
  dateTime: string; // YYYY-MM-DDTHH:mm
  title: string;
  description: string;
  location?: string;
  actors?: string;
  source?: string;
  rating: ReliabilityRating;
  evidenceId?: string;
}

export interface InvestigationEvidence {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  category: 'pdf' | 'image' | 'audio' | 'video' | 'document';
  tags: string[];
  notes: string;
  pageNotes?: string;
  collectedAt: string;
  hasLocalBlob: boolean;
}

export type AchScore = '++' | '+' | '0' | '-' | '--';

export type InvestigationProcedureType = 'IPL' | 'VPI' | 'TCO' | 'PIC' | 'RELINT' | 'Operação';
export type InvestigationClassification = 'Ostensivo' | 'Reservado' | 'Secreto' | 'Sigilo Judicial';

export interface InvestigationPersonRecord {
  id: string;
  fullName: string;
  alias?: string;
  cpf?: string;
  rg?: string;
  birthDate?: string;
  motherName?: string;
  role: 'Alvo Prioritário' | 'Investigado' | 'Comparsa' | 'Vítima' | 'Testemunha' | 'Informante' | 'Advogado';
  riskLevel: 'Baixo' | 'Médio' | 'Alto' | 'Crítico';
  phone?: string;
  address?: string;
  notes?: string;
  createdAt: string;
}

export interface InvestigationVehicleRecord {
  id: string;
  plate: string;
  brandModel: string;
  color?: string;
  year?: string;
  renavamOrChassis?: string;
  status: 'Regular' | 'Monitorado' | 'Roubo/Furto' | 'Adulterado' | 'Apreendido';
  ownerOrDriver?: string;
  notes?: string;
  createdAt: string;
}

export interface InvestigationLocationRecord {
  id: string;
  label: string;
  category: 'Local do Fato' | 'Residência' | 'Empresa/Sede' | 'Ponto de Encontro' | 'Cativeiro/Depósito' | 'Rota';
  address: string;
  cityState?: string;
  coordinates?: string;
  notes?: string;
  createdAt: string;
}

export interface InvestigationCommRecord {
  id: string;
  channel: 'Telefone / IMEI' | 'WhatsApp / Telegram' | 'E-mail' | 'Rede Social' | 'IP / Domínio' | 'Conta / PIX';
  identifier: string;
  holder?: string;
  provider?: string;
  breachStatus: 'Não solicitada' | 'Solicitada' | 'Deferida' | 'Em análise';
  notes?: string;
  createdAt: string;
}

export interface InvestigationDiligence {
  id: string;
  kind:
    | 'Oitiva / Depoimento'
    | 'Mandado de Busca'
    | 'Mandado de Prisão'
    | 'Quebra de Sigilo'
    | 'Perícia / Laudo'
    | 'Vigilância / Campo'
    | 'Ofício / Requisição';
  title: string;
  assignee?: string;
  dueDate?: string;
  priority: 'Normal' | 'Alta' | 'Urgente';
  status: 'Pendente' | 'Em execução' | 'Aguardando Juízo' | 'Cumprida' | 'Frustrada';
  result?: string;
  createdAt: string;
}

export interface InvestigationCase {
  id: string;
  title: string;
  code: string;
  status: 'Em andamento' | 'Em análise' | 'Concluído' | 'Arquivado';
  procedureType?: InvestigationProcedureType;
  classification?: InvestigationClassification;
  crimeType?: string;
  policeUnit?: string;
  leadOfficer?: string;
  courtProcess?: string;
  openedAt?: string;
  deadlineAt?: string;
  modusOperandi?: string;
  summary: string;
  people?: InvestigationPersonRecord[];
  vehicles?: InvestigationVehicleRecord[];
  locations?: InvestigationLocationRecord[];
  comms?: InvestigationCommRecord[];
  diligences?: InvestigationDiligence[];
  nodes: InvestigationLinkNode[];
  edges: InvestigationLinkEdge[];
  timeline: InvestigationTimelineItem[];
  evidences: InvestigationEvidence[];
  hypotheses: { id: string; title: string }[];
  achMatrix: Record<string, Record<string, AchScore>>; // evidenceId -> hypothesisId -> score
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WorkspaceState {
  workspaceName: string;
  theme: ThemeMode;
  settings?: WorkspaceSettings;
  spaces: Space[];
  databases: Database[];
  entities: Entity[];
  views: DatabaseView[];
  documents: DocumentItem[];
  whiteboards: Whiteboard[];
  customTemplates?: UserTemplate[];
  comments?: Record<string, InlineCommentThread[]>;
  investigations?: InvestigationCase[];
  favorites: FavoriteRef[];
  inbox: InboxItem[];
}
