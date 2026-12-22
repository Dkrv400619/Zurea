import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Cloud,
  Copy,
  DatabaseBackup,
  Download,
  FlaskConical,
  FolderInput,
  Globe,
  HardDrive,
  Highlighter,
  Inbox,
  KeyRound,
  Keyboard,
  Languages,
  LogIn,
  LogOut,
  ArrowLeftRight,
  Mail,
  MessageSquare,
  Monitor,
  Moon,
  Package,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  ServerCog,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
  Search,
  Sparkles,
  Type,
  Check,
  ChevronDown,
  Info,
  ExternalLink,
  GitBranch,
} from 'lucide-react';
import { ServerBackupItem, useWorkspace } from '../store/WorkspaceContext';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { TUTORIAL_SPACE_ID } from '../core/tutorials/tutorialSeed';
import { useAuth } from '../store/AuthContext';
import { useDialog } from '../store/DialogContext';
import { usePwa } from '../hooks/usePwa';
import {
  ensurePersistentStorage,
  getPersistentStorageStatus,
  PersistentStorageStatus,
} from '../store/db';
import { INSECURE_CONTEXT_CRYPTO_MESSAGE, isWebCryptoAvailable } from '../core/security/crypto';
import { ZureaLogo } from './ZureaLogo';
import { MarkdownPortabilityCard } from './MarkdownPortabilityCard';
import { VaultSettingsCard } from './VaultSettingsCard';
import { StorageSettingsPanel } from './StorageSettingsPanel';
import { AiSettingsCard } from './AiSettingsCard';
import { TelegramIntegrationCard } from './TelegramIntegrationCard';
import { CardHelpTip } from './CardHelpTip';
import { MobileNavSettingsCard } from './MobileNavSettingsCard';
import { AdminPanelPage } from './admin/AdminPanelPage';
import { toAppFailure } from '../core/errors/AppFailure';
import {
  DEFAULT_CUSTOM_HEADINGS,
  DEFAULT_FONT_SIZES,
  DEFAULT_HIGHLIGHT_COLORS,
  DEFAULT_TEXT_COLORS,
  NotificationPreferences,
  SettingsTabId,
} from '../types/workspace';
import { uid } from '../utils/id';
import {
  ACCENT_PRESETS as APPEARANCE_ACCENT_PRESETS,
  DEFAULT_APPEARANCE_SETTINGS,
  DEFAULT_EDITOR_SETTINGS,
  EDITOR_FONT_SIZE_MAX,
  EDITOR_FONT_SIZE_MIN,
  getAccentDisplayHex,
  getEditorLineHeightValue,
  getEditorParagraphSpacingValue,
  getFontFamilyStack,
  isDarkSurfaceTheme,
  resolveAppearance,
  resolveEditorSettings,
  resolveEffectiveSurfaceTheme,
  SURFACE_THEMES,
} from '../utils/appearance';

type SettingsTab = SettingsTabId;

const ACCENT_PRESETS = [
  { label: 'Laranja', hex: '#c86d20' },
  { label: 'Azul', hex: '#2563eb' },
  { label: 'Roxo', hex: '#7c3aed' },
  { label: 'Índigo', hex: '#4f46e5' },
  { label: 'Esmeralda', hex: '#059669' },
  { label: 'Teal', hex: '#0d9488' },
  { label: 'Rosa', hex: '#db2777' },
  { label: 'Carmim', hex: '#dc2626' },
  { label: 'Ouro', hex: '#d97706' },
  { label: 'Ciano', hex: '#0284c7' },
];

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'Abrir busca global e paleta de comandos' },
  { keys: 'Alt + D', desc: 'Abrir ou criar Nota de Hoje (Daily Note)' },
  { keys: 'Alt + Shift + N', desc: 'Abrir Captura Rápida (Nota de Hoje ou Inbox)' },
  { keys: '/', desc: 'Inserir blocos no editor (títulos, tabelas, colunas, toggle, mermaid)' },
  { keys: '[[', desc: 'Criar link bidirecional / backlink para Documento ou Entidade' },
  { keys: 'Ctrl + Alt + M', desc: 'Adicionar comentário inline no texto selecionado' },
  { keys: 'Alt + ↑ / ↓', desc: 'Mover bloco de texto para cima ou para baixo' },
  { keys: 'Ctrl + Z / Y', desc: 'Desfazer / Refazer alterações' },
  { keys: 'Shift + Clique', desc: 'Abrir qualquer página no painel lateral (Multi-Panel)' },
];

const DEFAULT_NOTIFICATIONS: NotificationPreferences = {
  sources: { inbox: true, slack: false, email: true, desktop: true },
  events: {
    all: true,
    accessGranted: true,
    assigned: true,
    mentioned: true,
    mentionMyself: false,
    commentAdded: true,
    reactionAdded: true,
    threadResolved: true,
    aiNotification: true,
    automationRule: true,
    watchEvents: true,
    integrationError: true,
    systemError: true,
  },
  watchRules: {
    onCreate: true,
    onAssign: true,
    onComment: true,
    onFavorite: true,
    unwatchFinalState: false,
  },
};

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className="w-9 h-5 rounded-full transition-colors relative shrink-0 cursor-pointer"
    style={{ background: checked ? 'var(--accent)' : 'var(--border-strong)' }}
  >
    <span
      className="block w-4 h-4 rounded-full bg-white shadow-xs transition-transform"
      style={{ transform: checked ? 'translateX(18px)' : 'translateX(2px)' }}
    />
  </button>
);

const SettingRow: React.FC<{
  title: string;
  description?: string;
  control: React.ReactNode;
}> = ({ title, description, control }) => (
  <div className="flex items-center justify-between gap-3 py-2.5 min-w-0">
    <div className="min-w-0 flex-1 flex items-center gap-1.5">
      <div className="text-[13px] font-medium text-[var(--text-primary)] leading-snug">{title}</div>
      {description && <CardHelpTip text={description} />}
    </div>
    <div className="shrink-0 flex items-center justify-end">{control}</div>
  </div>
);

const SettingsDropdownSection: React.FC<{
  title: string;
  subtitle?: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, badge, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div
      className="rounded-xl border overflow-hidden transition-colors"
      style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)]/60 transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
              {title}
            </span>
            {badge && (
              <span
                className="text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
              >
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5 truncate">{subtitle}</div>
          )}
        </div>
        <ChevronDown
          size={16}
          className={`text-[var(--text-muted)] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open && (
        <div
          className="px-3.5 pb-3.5 pt-2.5 border-t space-y-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {children}
        </div>
      )}
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const {
    state,
    route,
    setTheme,
    setWorkspaceName,
    updateSettings,
    exportWorkspace,
    exportFullBackup,
    importFullBackup,
    importWorkspace,
    exportObsidianVault,
    importObsidianVault,
    resetWorkspace,
    clearWorkspace,
    syncStatus,
    syncVersion,
    lastSyncedAt,
    syncError,
    syncNow,
    listServerBackups,
    createServerBackup,
    restoreServerBackup,
    deleteServerBackup,
  } = useWorkspace();
  const { user, isServerAdmin, encryptionActive, openAuthModal, logout, switchAccount } = useAuth();
  const restoreTutorialWorkspace = useWorkspaceSyncStore((s) => s.restoreTutorialWorkspace);
  const removeTutorialWorkspace = useWorkspaceSyncStore((s) => s.removeTutorialWorkspace);
  const { showAlert, showConfirm } = useDialog();
  const { canInstall, isInstalled, promptInstall, needRefresh, updateServiceWorker } = usePwa();
  const [storageStatus, setStorageStatus] = useState<PersistentStorageStatus>('unsupported');
  const [installingPwa, setInstallingPwa] = useState(false);

  useEffect(() => {
    getPersistentStorageStatus().then(setStorageStatus).catch(() => {});
  }, []);

  const initialSettingsTab: SettingsTab =
    route.page === 'settings' && route.tab && (route.tab !== 'admin' || isServerAdmin)
      ? route.tab
      : 'appearance';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialSettingsTab);

  // Deep-link directly to the requested settings tab whenever route.tab changes
  useEffect(() => {
    if (route.page === 'settings' && route.tab) {
      if (route.tab === 'admin' && !isServerAdmin) return;
      setActiveTab(route.tab);
    }
  }, [route, isServerAdmin]);

  useEffect(() => {
    const onOpenTab = (e: Event) => {
      const tab = (e as CustomEvent<SettingsTab>).detail;
      if (tab === 'admin' && !isServerAdmin) return;
      if (tab) setActiveTab(tab);
    };
    window.addEventListener('zurea:open-settings-tab', onOpenTab);
    return () => window.removeEventListener('zurea:open-settings-tab', onOpenTab);
  }, [isServerAdmin]);

  useEffect(() => {
    if (activeTab === 'admin' && !isServerAdmin) {
      setActiveTab('appearance');
    }
  }, [activeTab, isServerAdmin]);
  const [settingsSearch, setSettingsSearch] = useState('');
  const [notifSourceFilter, setNotifSourceFilter] = useState<'inbox' | 'email' | 'desktop' | 'slack'>('inbox');
  const [serverBackups, setServerBackups] = useState<ServerBackupItem[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [exportingFullBackup, setExportingFullBackup] = useState(false);
  const [restoringFullBackup, setRestoringFullBackup] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const fullBackupInputRef = useRef<HTMLInputElement | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [newHighlightHex, setNewHighlightHex] = useState('#A7F3D0');
  const [newHighlightName, setNewHighlightName] = useState('');
  const [newTextHex, setNewTextHex] = useState('#0284C7');
  const [newTextName, setNewTextName] = useState('');
  const [newFontSize, setNewFontSize] = useState('20px');

  const [chName, setChName] = useState('');
  const [chLevel, setChLevel] = useState<1 | 2 | 3 | 4>(2);
  const [chColor, setChColor] = useState('#2563EB');
  const [chBg, setChBg] = useState('#DBEAFE');
  const [chSize, setChSize] = useState('20px');
  const [chBold, setChBold] = useState(true);

  const loadBackupsList = async () => {
    if (!user) return;
    setLoadingBackups(true);
    try {
      const list = await listServerBackups();
      setServerBackups(list);
    } catch {
      // silent if offline
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    if (user) loadBackupsList();
    else setServerBackups([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!state) return null;

  const settings = state.settings;
  const currentLang = settings?.language ?? 'pt';
  const currentAccent = settings?.accentColor ?? '#c86d20';
  const currentFontSize = settings?.editorFontSize ?? 'md';
  const currentVisualTheme = settings?.visualTheme ?? 'warm';
  const highlightPalette = settings?.highlightColors ?? DEFAULT_HIGHLIGHT_COLORS;
  const textColorPalette = settings?.textColors ?? DEFAULT_TEXT_COLORS;
  const fontSizePalette = settings?.fontSizes ?? DEFAULT_FONT_SIZES;
  const tableFontSize = settings?.tableFontSize ?? '13px';
  const customHeadings = settings?.customHeadingStyles ?? DEFAULT_CUSTOM_HEADINGS;

  const notif: NotificationPreferences = {
    sources: { ...DEFAULT_NOTIFICATIONS.sources, ...(settings?.notifications?.sources ?? {}) },
    events: { ...DEFAULT_NOTIFICATIONS.events, ...(settings?.notifications?.events ?? {}) },
    watchRules: { ...DEFAULT_NOTIFICATIONS.watchRules, ...(settings?.notifications?.watchRules ?? {}) },
  };

  const updateNotif = (patch: Partial<NotificationPreferences>) => {
    updateSettings({
      notifications: {
        sources: patch.sources ?? notif.sources,
        events: patch.events ?? notif.events,
        watchRules: patch.watchRules ?? notif.watchRules,
      },
    });
  };

  const navGroups: {
    group: string;
    items: { id: SettingsTab; label: string; keywords: string; icon: React.ReactNode }[];
  }[] = [
    {
      group: 'Interface & Pessoal',
      items: [
        {
          id: 'appearance',
          label: 'Aparência & Tema',
          keywords: 'tema escuro claro amoled accent cor destaque fonte densidade cantos animacao',
          icon: <Palette size={15} />,
        },
        {
          id: 'editor',
          label: 'Editor & Paletas',
          keywords: 'editor paleta cores marca texto tabela titulos fonte ortografia',
          icon: <Highlighter size={15} />,
        },
        {
          id: 'preferences',
          label: 'Navegação & Regional',
          keywords: 'idioma portugues ingles data hora semana inicio painel navegacao barra inferior celular mobile atalhos',
          icon: <SlidersHorizontal size={15} />,
        },
        {
          id: 'notifications',
          label: 'Notificações',
          keywords: 'alertas inbox email desktop eventos',
          icon: <Bell size={15} />,
        },
      ],
    },
    {
      group: 'Workspace & Plataforma',
      items: [
        {
          id: 'general',
          label: 'Geral & Dados',
          keywords: 'nome logo limpar zerar demonstracao exportar importar obsidian json',
          icon: <Building2 size={15} />,
        },
        {
          id: 'storage',
          label: 'Armazenamento',
          keywords: 'armazenamento local arquivos descarregar offload offline backup espaco disco indexeddb',
          icon: <HardDrive size={15} />,
        },
        {
          id: 'ai',
          label: 'IA & Integrações',
          keywords: 'ia ai gemini openai groq ollama telegram bot webhook chave api chat resumo flashcards organizar',
          icon: <Sparkles size={15} />,
        },
        {
          id: 'users',
          label: 'Usuários & Sync',
          keywords: 'conta login sincronizacao nuvem dispositivos',
          icon: <Users size={15} />,
        },
        {
          id: 'security',
          label: 'Segurança & Backups',
          keywords: 'criptografia backup restaurar servidor senha',
          icon: <Shield size={15} />,
        },
        ...(isServerAdmin
          ? [
              {
                id: 'admin' as SettingsTab,
                label: 'Painel Admin',
                keywords: 'admin master servidor saude usuarios backup sqlite wal auditoria politicas',
                icon: <ServerCog size={15} />,
              },
            ]
          : []),
        {
          id: 'public-sharing',
          label: 'Compartilhamento',
          keywords: 'publico link indexacao',
          icon: <Globe size={15} />,
        },
        {
          id: 'lab',
          label: 'Experimental Lab',
          keywords: 'zen foco experimental recursos',
          icon: <FlaskConical size={15} />,
        },
        {
          id: 'about',
          label: 'Sobre o App',
          keywords: 'sobre versao git 2.5.0 licenca github changelog plataforma ambiente',
          icon: <Info size={15} />,
        },
      ],
    },
  ];

  const qSearch = settingsSearch.trim().toLowerCase();
  const filteredNavGroups = navGroups
    .map((g) => ({
      ...g,
      items: qSearch
        ? g.items.filter(
            (it) =>
              it.label.toLowerCase().includes(qSearch) ||
              it.keywords.toLowerCase().includes(qSearch)
          )
        : g.items,
    }))
    .filter((g) => g.items.length > 0);

  const handleExportFullBackup = async () => {
    setExportingFullBackup(true);
    try {
      const res = await exportFullBackup();
      if (res) {
        const kb = Math.max(1, Math.round(res.sizeBytes / 1024));
        await showAlert({
          title: 'Backup completo baixado!',
          message: `Arquivo "${res.fileName}" (${kb} KB) salvo com todos os espaços, documentos, versões, bases, entidades, investigações, configurações e ${res.attachmentsCount} anexo(s) binário(s).`,
          variant: 'success',
        });
      }
    } catch (err) {
      await showAlert({
        title: 'Erro ao gerar backup completo',
        message: toAppFailure(err).userMessage,
        variant: 'error',
      });
    } finally {
      setExportingFullBackup(false);
    }
  };

  const handleImportFullBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await showConfirm({
      title: 'Restaurar backup completo?',
      message: `Os dados atuais serão substituídos pelo arquivo "${file.name}" (incluindo anexos binários se for .zip). Deseja continuar?`,
      confirmLabel: 'Restaurar',
    });
    if (!ok) {
      e.target.value = '';
      return;
    }
    setRestoringFullBackup(true);
    try {
      const res = await importFullBackup(file);
      await showAlert({
        title: 'Backup restaurado com sucesso!',
        message: `Workspace restaurado integralmente${res.attachmentsRestored > 0 ? ` com ${res.attachmentsRestored} anexo(s) binário(s)` : ''}.`,
        variant: 'success',
      });
    } catch (err) {
      await showAlert({
        title: 'Falha ao restaurar backup',
        message: err instanceof Error ? err.message : 'Arquivo de backup inválido.',
        variant: 'error',
      });
    } finally {
      setRestoringFullBackup(false);
      e.target.value = '';
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const ok = importWorkspace(String(reader.result ?? ''));
      await showAlert({
        title: ok ? 'Backup restaurado' : 'Arquivo inválido',
        message: ok ? 'Backup JSON restaurado com sucesso!' : 'Arquivo JSON inválido.',
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportObsidianZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await importObsidianVault(file);
      await showAlert({
        title: 'Vault Obsidian importado!',
        message: `${res.spaces} espaço(s), ${res.documents} nota(s) e ${res.whiteboards} whiteboard(s) importados.`,
      });
    } catch {
      await showAlert({ title: 'Falha na importação', message: 'Não foi possível ler o arquivo .zip.' });
    }
    e.target.value = '';
  };

  const handleImportObsidianFolder = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const res = await importObsidianVault(files);
      await showAlert({
        title: 'Pasta Obsidian importada!',
        message: `${res.spaces} espaço(s), ${res.documents} nota(s) e ${res.whiteboards} whiteboard(s) importados.`,
      });
    } catch {
      await showAlert({ title: 'Falha na importação', message: 'Não foi possível ler a pasta selecionada.' });
    }
    e.target.value = '';
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      showAlert({ title: 'Imagem muito grande', message: 'Envie um logo de até 512 KB (recomendado 256×256px).' });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateSettings({ workspaceLogoDataUrl: String(reader.result || '') });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const selectClass =
    'w-full sm:w-auto min-w-[160px] px-3 py-2 sm:py-1.5 rounded-lg border text-[13px] outline-none bg-[var(--bg-canvas)] text-[var(--text-primary)] cursor-pointer focus:border-[var(--accent)]';

  return (
    <div className="h-full flex flex-col md:flex-row overflow-hidden bg-[var(--bg-canvas)]">
      {/* Mobile Section Dropdown Selector */}
      <div
        className="md:hidden px-4 py-3 border-b shrink-0 flex items-center gap-2.5"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <ZureaLogo size={20} />
        <select
          value={activeTab}
          onChange={(e) => setActiveTab(e.target.value as SettingsTab)}
          aria-label="Selecionar seção de configurações"
          className="flex-1 px-3 py-2 rounded-lg border text-[14px] font-medium bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {navGroups.map((grp) => (
            <optgroup key={grp.group} label={grp.group}>
              {grp.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {/* Desktop Left Settings Navigation */}
      <aside
        className="hidden md:flex md:w-64 shrink-0 border-r p-4 overflow-y-auto flex-col gap-3"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="hidden md:flex items-center gap-2.5 px-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <ZureaLogo size={24} />
          <div>
            <div className="font-bold text-[14.5px] leading-tight text-[var(--text-primary)]">
              Configurações
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Ajustes da plataforma</div>
          </div>
        </div>

        {/* Quick Settings Search */}
        <div className="hidden md:block relative">
          <Search
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="text"
            value={settingsSearch}
            onChange={(e) => setSettingsSearch(e.target.value)}
            placeholder="Buscar ajuste..."
            className="w-full pl-8 pr-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        </div>

        <nav className="flex md:flex-col gap-3 md:gap-5">
          {filteredNavGroups.map((grp) => (
            <div key={grp.group} className="flex md:flex-col items-center md:items-stretch gap-1 shrink-0">
              <div className="hidden md:block px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] whitespace-nowrap transition-all cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      {/* Right Settings Content Area */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 md:px-10 py-5 sm:py-8 space-y-5 pb-24">
          {/* ==================== 0. APPEARANCE & PLATFORM THEME ==================== */}
          {activeTab === 'appearance' && (() => {
            const ap = resolveAppearance(state.theme, settings);
            const ed = resolveEditorSettings(settings);
            const effectiveTheme = resolveEffectiveSurfaceTheme(ap);
            const isDark = isDarkSurfaceTheme(effectiveTheme);
            const accentHex = getAccentDisplayHex(ap.accentColor, isDark);
            const previewFontStack = getFontFamilyStack(ap.fontFamily);
            const previewLineHeight = getEditorLineHeightValue(ed.lineHeight);
            const previewParaSpacing = getEditorParagraphSpacingValue(ed.paragraphSpacing);

            const updateAppearance = (patch: Partial<typeof ap>) => {
              const next = { ...ap, ...patch };
              updateSettings({
                appearance: next,
                accentColor: next.accentColor,
                editorFontSize: next.fontSize,
                defaultWideDocs: next.pageWidth === 'full',
                uiDensity: next.uiDensity,
                fontFamily: next.fontFamily === 'sans' ? 'inter' : next.fontFamily,
              });
            };

            const handleResetAppearanceAndEditor = () => {
              setTheme(DEFAULT_APPEARANCE_SETTINGS.theme);
              updateSettings({
                appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
                editor: { ...DEFAULT_EDITOR_SETTINGS },
                accentColor: DEFAULT_APPEARANCE_SETTINGS.accentColor,
                editorFontSize: DEFAULT_APPEARANCE_SETTINGS.fontSize,
                defaultWideDocs: false,
                fontFamily: 'inter',
                uiDensity: 'default',
                borderRadius: 'soft',
                reduceMotion: false,
              });
            };

            return (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full mb-1.5"
                    style={{ background: 'var(--accent-soft)', color: 'var(--text-active)' }}
                  >
                    <Sparkles size={11} /> Personalização Visual
                  </div>
                  <h1 className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                    Aparência & Tema
                  </h1>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                    Personalize tema, cor de acento, estilo de superfície, densidade e tipografia com prévia instantânea.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetAppearanceAndEditor}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <RotateCcw size={13} /> Restaurar padrões de Aparência e Editor
                </button>
              </div>

              {/* 0. Live Interactive Editorial Preview Card */}
              <section
                className="zurea-card p-5 rounded-2xl border space-y-3"
                style={{
                  background: ap.surfaceStyle === 'minimal' ? 'var(--surface-1)' : 'var(--bg-elevated)',
                  borderColor: ap.surfaceStyle === 'minimal' ? 'transparent' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Prévia ao vivo da nota
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {ed.fontSizePx}px · entrelinha {previewLineHeight} · {ap.surfaceStyle === 'minimal' ? 'Minimalista' : 'Estruturado'}
                  </span>
                </div>
                <div
                  className="p-4 rounded-xl border"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: ap.surfaceStyle === 'minimal' ? 'transparent' : 'var(--border-subtle)',
                    fontFamily: previewFontStack,
                    fontSize: `${ed.fontSizePx}px`,
                    lineHeight: previewLineHeight,
                  }}
                >
                  <div
                    className="font-bold tracking-tight text-[var(--text-primary)]"
                    style={{
                      fontSize: ed.headingScale === 'editorial' ? '1.45em' : '1.25em',
                      marginBottom: previewParaSpacing,
                    }}
                  >
                    Planejamento Editorial do Zurea
                  </div>
                  <p
                    className="text-[var(--text-primary)]"
                    style={{ margin: `0 0 ${previewParaSpacing} 0` }}
                  >
                    Combine leitura limpa com{' '}
                    <mark
                      style={{
                        background: 'var(--hl-yellow)',
                        color: 'inherit',
                        borderRadius: '4px',
                        padding: '0.04em 0.24em',
                      }}
                    >
                      marca-texto calibrado
                    </mark>{' '}
                    e conexões como{' '}
                    <span
                      className="px-1.5 py-0.5 rounded-md font-medium"
                      style={{ background: 'var(--accent-soft)', color: 'var(--text-active)' }}
                    >
                      [[Projeto Mobile]]
                    </span>
                    .
                  </p>
                  <div
                    className="rounded-xl px-3 py-2 text-[0.9em]"
                    style={{
                      background: 'var(--callout-info-bg)',
                      borderLeft: '3px solid var(--callout-info-border)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <strong style={{ color: 'var(--callout-info-border)' }}>Dica:</strong> Todas as alterações refletem instantaneamente no desktop e no celular.
                  </div>
                </div>
              </section>

              {/* 1. Surface Theme + System Theme Sync */}
              <section
                className="zurea-card p-5 rounded-2xl border space-y-4"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Tema de Superfície
                  </div>
                  <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-secondary)] cursor-pointer">
                    <span>Seguir tema do sistema</span>
                    <ToggleSwitch
                      checked={Boolean(ap.followSystemTheme)}
                      onChange={(v) => updateAppearance({ followSystemTheme: v })}
                      ariaLabel="Seguir tema do sistema"
                    />
                  </label>
                </div>

                {ap.followSystemTheme && (
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <div className="space-y-1">
                      <div className="text-[11.5px] font-medium text-[var(--text-muted)]">
                        Tema claro preferido
                      </div>
                        <select
                          value={ap.preferredLightTheme ?? 'pure'}
                          onChange={(e) =>
                            updateAppearance({
                              preferredLightTheme: e.target.value as import('../types/workspace').LightSurfaceTheme,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          {SURFACE_THEMES.filter((t) => !t.isDark).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11.5px] font-medium text-[var(--text-muted)]">
                          Tema escuro preferido
                        </div>
                        <select
                          value={ap.preferredDarkTheme ?? 'graphite'}
                          onChange={(e) =>
                            updateAppearance({
                              preferredDarkTheme: e.target.value as import('../types/workspace').DarkSurfaceTheme,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          {SURFACE_THEMES.filter((t) => t.isDark).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  {SURFACE_THEMES.map((tm) => {
                    const active = effectiveTheme === tm.id;
                    return (
                      <button
                        key={tm.id}
                        type="button"
                        onClick={() => {
                          updateAppearance({ theme: tm.id, followSystemTheme: false });
                          setTheme(tm.id);
                        }}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'ring-2 ring-[var(--accent)] border-transparent'
                            : 'hover:border-[var(--border-strong)]'
                        }`}
                        style={{
                          background: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {/* Mini UI Swatch */}
                        <div
                          className="h-16 sm:h-20 rounded-lg border overflow-hidden flex mb-2.5"
                          style={{ background: tm.bg, borderColor: tm.border }}
                        >
                          <div
                            className="w-1/4 h-full p-1.5 space-y-1 border-r"
                            style={{ background: tm.surface, borderColor: tm.border }}
                          >
                            <div className="h-1.5 w-6 rounded-full" style={{ background: accentHex }} />
                            <div className="h-1 w-5 rounded-full opacity-35" style={{ background: tm.text }} />
                            <div className="h-1 w-6 rounded-full opacity-25" style={{ background: tm.text }} />
                          </div>
                          <div className="flex-1 p-2 space-y-1.5">
                            <div className="h-2 w-14 rounded-full opacity-80" style={{ background: tm.text }} />
                            <div className="h-1.5 w-20 rounded-full opacity-30" style={{ background: tm.text }} />
                            <div className="pt-1 flex gap-1.5">
                              <div className="h-3 w-8 rounded-md" style={{ background: accentHex }} />
                              <div
                                className="h-3 w-10 rounded-md border"
                                style={{ background: tm.surface, borderColor: tm.border }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-[13px] text-[var(--text-primary)] truncate">
                              {tm.name}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">{tm.description}</div>
                          </div>
                          {active && (
                            <span
                              className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                              style={{
                                background: 'var(--accent)',
                                color: 'var(--accent-foreground, #ffffff)',
                              }}
                            >
                              <Check size={12} />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Cor de Acento (7 Cores Calibradas + Personalizada) */}
              <section
                className="zurea-card p-5 rounded-2xl border space-y-4"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Cor de Acento
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)]">
                      Aplicada em links <code>[[...]]</code>, seleção, botões primários e navegação ativa
                    </div>
                  </div>
                  <label
                    title="Escolher cor personalizada"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
                  >
                    <input
                      type="color"
                      value={accentHex}
                      onChange={(e) => updateAppearance({ accentColor: e.target.value })}
                      className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                    />
                    <span>Personalizada</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {APPEARANCE_ACCENT_PRESETS.map((preset) => {
                    const active = ap.accentColor === preset.id;
                    const swatchColor = isDark ? preset.darkHex : preset.lightHex;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateAppearance({ accentColor: preset.id })}
                        title={preset.name}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12px] font-medium transition-all cursor-pointer ${
                          active
                            ? 'ring-2 ring-[var(--accent)] border-transparent font-semibold text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                        }`}
                        style={{
                          background: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span
                          className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                          style={{ background: swatchColor }}
                        >
                          {active && <Check size={10} color={preset.foreground} />}
                        </span>
                        <span>{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 3. Estilo Visual, Densidade & Tipografia Separada */}
              <section
                className="zurea-card p-5 rounded-2xl border space-y-5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Type size={14} /> Estilo Visual, Densidade & Tipografia
                </div>

                {/* Surface Style (Estruturado vs Minimalista) & Density (Compacta, Padrão, Confortável) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Estilo Visual (Depoluição)
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'structured', label: 'Estruturado' },
                          { id: 'minimal', label: 'Minimalista' },
                        ] as const
                      ).map((opt) => {
                        const active = (ap.surfaceStyle ?? 'structured') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateAppearance({ surfaceStyle: opt.id })}
                            className={`py-2 rounded-lg text-[12px] transition-all cursor-pointer ${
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

                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Densidade da Interface
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'compact', label: 'Compacta' },
                          { id: 'default', label: 'Padrão' },
                          { id: 'comfortable', label: 'Confortável' },
                        ] as const
                      ).map((opt) => {
                        const active = ap.uiDensity === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateAppearance({ uiDensity: opt.id })}
                            className={`py-2 rounded-lg text-[11.5px] transition-all cursor-pointer ${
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
                </div>

                {/* Separate UI Font & Editor Font */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Fonte da Interface
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'sans', label: 'Inter (Sans)' },
                          { id: 'system', label: 'Sistema' },
                        ] as const
                      ).map((opt) => {
                        const active = (ap.uiFontFamily ?? 'sans') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateAppearance({ uiFontFamily: opt.id })}
                            className={`py-2 rounded-lg text-[12px] transition-all cursor-pointer ${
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

                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Fonte do Editor
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'sans', label: 'Sans' },
                          { id: 'serif', label: 'Serif' },
                          { id: 'mono', label: 'Mono' },
                        ] as const
                      ).map((opt) => {
                        const active = ap.fontFamily === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateAppearance({ fontFamily: opt.id })}
                            className={`py-2 rounded-lg text-[12px] transition-all cursor-pointer ${
                              active
                                ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                            style={{
                              fontFamily: getFontFamilyStack(opt.id),
                              background: active ? 'var(--bg-elevated)' : 'transparent',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Extra ergonomics */}
                <div className="divide-y divide-[var(--border-subtle)] pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <SettingRow
                    title="Barra de abas (Desktop)"
                    description="Exibe abas abertas no topo do desktop (oculta no Modo Foco e mobile)"
                    control={
                      <ToggleSwitch
                        checked={Boolean(settings?.showTabBar)}
                        onChange={(v) => updateSettings({ showTabBar: v })}
                        ariaLabel="Exibir barra de abas"
                      />
                    }
                  />

                  <SettingRow
                    title="Estilo dos Cantos (Bordas)"
                    description="Altera o arredondamento de cartões, botões e painéis"
                    control={
                      <select
                        value={settings?.borderRadius ?? 'soft'}
                        onChange={(e) =>
                          updateSettings({
                            borderRadius: e.target.value as 'sharp' | 'soft' | 'round',
                          })
                        }
                        className={selectClass}
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <option value="sharp">Reto (Minimalista)</option>
                        <option value="soft">Suave (Padrão)</option>
                        <option value="round">Arredondado</option>
                      </select>
                    }
                  />

                  <SettingRow
                    title="Reduzir animações"
                    description="Deixa transições instantâneas para maior foco e desempenho"
                    control={
                      <ToggleSwitch
                        checked={Boolean(settings?.reduceMotion)}
                        onChange={(v) => updateSettings({ reduceMotion: v })}
                        ariaLabel="Reduzir animações"
                      />
                    }
                  />
                </div>
              </section>
            </>
            );
          })()}

          {/* ==================== 1. NAVIGATION & REGIONAL ==================== */}
          {activeTab === 'preferences' && (
            <>
              <div>
                <h1 className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                  Navegação & Regional
                </h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Idioma, formato de datas, comportamento ao iniciar e navegação em painéis.
                </p>
              </div>

              {/* Idioma & Formato Regional */}
              <section
                className="p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="pb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Languages size={14} /> Idioma & Formato Regional
                </div>

                <SettingRow
                  title="Idioma da interface"
                  description="Escolha o idioma padrão do Zurea"
                  control={
                    <select
                      value={currentLang}
                      onChange={(e) => updateSettings({ language: e.target.value as 'pt' | 'en' })}
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="pt">🇧🇷 Português (Brasil)</option>
                      <option value="en">🇺🇸 English</option>
                    </select>
                  }
                />

                <SettingRow
                  title="Primeiro dia da semana"
                  description="Define qual dia inicia os calendários e seletores de data"
                  control={
                    <select
                      value={settings?.firstDayOfWeek ?? 'sunday'}
                      onChange={(e) =>
                        updateSettings({ firstDayOfWeek: e.target.value as 'sunday' | 'monday' })
                      }
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="sunday">Domingo</option>
                      <option value="monday">Segunda-feira</option>
                    </select>
                  }
                />

                <SettingRow
                  title="Dias de fim de semana"
                  description="Define os dias não úteis exibidos no calendário"
                  control={
                    <select
                      value={settings?.weekendDays ?? 'sat_sun'}
                      onChange={(e) =>
                        updateSettings({
                          weekendDays: e.target.value as 'sat_sun' | 'fri_sat' | 'sun_only',
                        })
                      }
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="sat_sun">Sábado e Domingo</option>
                      <option value="fri_sat">Sexta e Sábado</option>
                      <option value="sun_only">Apenas Domingo</option>
                    </select>
                  }
                />

                <SettingRow
                  title="Formato de data"
                  description="Como as datas aparecem em todo o aplicativo"
                  control={
                    <select
                      value={settings?.dateFormat ?? 'DD/MM/YYYY'}
                      onChange={(e) =>
                        updateSettings({
                          dateFormat: e.target.value as 'DD/MM/YYYY' | 'MMM DD, YYYY' | 'YYYY-MM-DD',
                        })
                      }
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="DD/MM/YYYY">28/02/1992 (BR)</option>
                      <option value="MMM DD, YYYY">Feb 28, 1992</option>
                      <option value="YYYY-MM-DD">1992-02-28 (ISO)</option>
                    </select>
                  }
                />

                <SettingRow
                  title="Formato de hora"
                  description="Escolha entre relógio 24 horas ou 12 horas"
                  control={
                    <select
                      value={settings?.timeFormat ?? '24h'}
                      onChange={(e) =>
                        updateSettings({ timeFormat: e.target.value as '24h' | '12h' })
                      }
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="24h">16:30 (24h)</option>
                      <option value="12h">4:30 PM (12h)</option>
                    </select>
                  }
                />

                <SettingRow
                  title="Formato de número"
                  description="Separadores de milhar e decimal"
                  control={
                    <select
                      value={settings?.numberFormat ?? '1.234.567,89'}
                      onChange={(e) =>
                        updateSettings({
                          numberFormat: e.target.value as '1.234.567,89' | '1,234,567.89',
                        })
                      }
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="1.234.567,89">1.234.567,89</option>
                      <option value="1,234,567.89">1,234,567.89</option>
                    </select>
                  }
                />
              </section>

              {/* Navegação & Aplicativo Desktop/Web */}
              <section
                className="p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="pb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Monitor size={14} /> Navegação & Aplicativo
                </div>

                <SettingRow
                  title="Navegação de painel único"
                  description="Exibe apenas um painel expandido por vez (recomendado para telas pequenas)"
                  control={
                    <ToggleSwitch
                      checked={Boolean(settings?.onePanelNavigation)}
                      onChange={(v) => updateSettings({ onePanelNavigation: v })}
                      ariaLabel="Navegação de painel único"
                    />
                  }
                />

                <SettingRow
                  title="Ao iniciar (On startup)"
                  description="Escolha o que exibir ao abrir o Zurea"
                  control={
                    <select
                      value={settings?.onStartup ?? 'last_tabs'}
                      onChange={(e) =>
                        updateSettings({
                          onStartup: e.target.value as 'last_tabs' | 'home' | 'daily_note',
                        })
                      }
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="last_tabs">Últimas abas abertas</option>
                      <option value="home">Página Inicial</option>
                      <option value="daily_note">Nota Diária</option>
                    </select>
                  }
                />

                <SettingRow
                  title="Nova aba padrão"
                  description="O que exibir ao abrir uma nova aba"
                  control={
                    <select
                      value={settings?.defaultNewTab ?? 'top_sidebar'}
                      onChange={(e) =>
                        updateSettings({
                          defaultNewTab: e.target.value as 'top_sidebar' | 'home' | 'new_doc',
                        })
                      }
                      className={selectClass}
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="top_sidebar">Página do topo da sidebar</option>
                      <option value="home">Página Inicial</option>
                      <option value="new_doc">Novo Documento</option>
                    </select>
                  }
                />

                <SettingRow
                  title="Badge de notificações no ícone"
                  description="Exibe contador de notificações não lidas no ícone do aplicativo"
                  control={
                    <ToggleSwitch
                      checked={settings?.badgeNotificationIcon ?? true}
                      onChange={(v) => updateSettings({ badgeNotificationIcon: v })}
                      ariaLabel="Badge de notificações"
                    />
                  }
                />

                <SettingRow
                  title="Verificar ortografia ao digitar"
                  description="Destaca erros ortográficos no editor de texto"
                  control={
                    <ToggleSwitch
                      checked={settings?.checkSpelling ?? true}
                      onChange={(v) => updateSettings({ checkSpelling: v })}
                      ariaLabel="Verificar ortografia"
                    />
                  }
                />
              </section>

              {/* Personalização da Barra Inferior Mobile */}
              <MobileNavSettingsCard />
            </>
          )}

          {/* ==================== 1B. EDITOR & PALETTES ==================== */}
          {activeTab === 'editor' && (() => {
            const ed = resolveEditorSettings(settings);
            const updateEditor = (patch: Partial<typeof ed>) => {
              updateSettings({
                editor: { ...ed, ...patch },
              });
            };
            const handleResetEditorAndAppearance = () => {
              setTheme(DEFAULT_APPEARANCE_SETTINGS.theme);
              updateSettings({
                appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
                editor: { ...DEFAULT_EDITOR_SETTINGS },
                accentColor: DEFAULT_APPEARANCE_SETTINGS.accentColor,
                editorFontSize: DEFAULT_APPEARANCE_SETTINGS.fontSize,
                defaultWideDocs: false,
                fontFamily: 'inter',
                uiDensity: 'default',
                borderRadius: 'soft',
                reduceMotion: false,
              });
            };
            return (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                    Editor & Paletas
                  </h1>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                    Ajuste tipografia fina, entrelinha, margens de leitura, comportamento no celular e paletas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetEditorAndAppearance}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <RotateCcw size={13} /> Restaurar padrões de Aparência e Editor
                </button>
              </div>

              {/* Group 1: Fine Typography & Reading Layout */}
              <section
                className="zurea-card p-5 rounded-2xl border space-y-5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Type size={14} /> Tipografia & Conforto de Leitura
                </div>

                {/* Font Size Slider 14px - 20px */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[13.5px] font-medium text-[var(--text-primary)]">
                        Tamanho da fonte do editor
                      </div>
                      <div className="text-[12px] text-[var(--text-muted)]">
                        Ajuste fino entre {EDITOR_FONT_SIZE_MIN}px e {EDITOR_FONT_SIZE_MAX}px
                      </div>
                    </div>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[12px] font-semibold font-mono"
                      style={{ background: 'var(--accent-soft)', color: 'var(--text-active)' }}
                    >
                      {ed.fontSizePx}px
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[var(--text-muted)]">{EDITOR_FONT_SIZE_MIN}px</span>
                    <input
                      type="range"
                      min={EDITOR_FONT_SIZE_MIN}
                      max={EDITOR_FONT_SIZE_MAX}
                      step={1}
                      value={ed.fontSizePx}
                      onChange={(e) => updateEditor({ fontSizePx: Number(e.target.value) })}
                      aria-label="Tamanho da fonte do editor"
                      className="flex-1 accent-[var(--accent)] cursor-pointer"
                    />
                    <span className="text-[11px] text-[var(--text-muted)]">{EDITOR_FONT_SIZE_MAX}px</span>
                  </div>
                </div>

                {/* Line Height + Paragraph Spacing + Heading Scale */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Altura de linha
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'compact', label: '1.45' },
                          { id: 'comfortable', label: '1.65' },
                          { id: 'wide', label: '1.85' },
                        ] as const
                      ).map((opt) => {
                        const active = ed.lineHeight === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateEditor({ lineHeight: opt.id })}
                            className={`py-1.5 rounded-lg text-[12px] transition-all cursor-pointer ${
                              active
                                ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                            style={active ? { background: 'var(--bg-elevated)' } : undefined}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Espaçamento entre parágrafos
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'compact', label: 'Compacto' },
                          { id: 'normal', label: 'Normal' },
                          { id: 'wide', label: 'Amplo' },
                        ] as const
                      ).map((opt) => {
                        const active = ed.paragraphSpacing === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateEditor({ paragraphSpacing: opt.id })}
                            className={`py-1.5 rounded-lg text-[11px] transition-all cursor-pointer ${
                              active
                                ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                            style={active ? { background: 'var(--bg-elevated)' } : undefined}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Estilo dos Títulos
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'balanced', label: 'Equilibrado' },
                          { id: 'editorial', label: 'Editorial' },
                        ] as const
                      ).map((opt) => {
                        const active = ed.headingScale === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateEditor({ headingScale: opt.id })}
                            className={`py-1.5 rounded-lg text-[11.5px] transition-all cursor-pointer ${
                              active
                                ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                            style={active ? { background: 'var(--bg-elevated)' } : undefined}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Reading Width (Desktop) & Horizontal Margin (Mobile) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Largura de leitura (Desktop)
                    </div>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'narrow', label: '680px' },
                          { id: 'standard', label: '780px' },
                          { id: 'wide', label: '960px' },
                          { id: 'full', label: 'Cheia' },
                        ] as const
                      ).map((opt) => {
                        const active = ed.desktopWidth === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateEditor({ desktopWidth: opt.id })}
                            className={`py-1.5 rounded-lg text-[11px] transition-all cursor-pointer ${
                              active
                                ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                            style={active ? { background: 'var(--bg-elevated)' } : undefined}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Margens laterais (Mobile)
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                      {(
                        [
                          { id: 'compact', label: '14px' },
                          { id: 'standard', label: '20px' },
                          { id: 'comfortable', label: '26px' },
                        ] as const
                      ).map((opt) => {
                        const active = ed.mobileMargin === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateEditor({ mobileMargin: opt.id })}
                            className={`py-1.5 rounded-lg text-[11.5px] transition-all cursor-pointer ${
                              active
                                ? 'shadow-xs font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                            style={active ? { background: 'var(--bg-elevated)' } : undefined}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <SettingRow
                    title="Tamanho da fonte da Tabela"
                    description="Escala de leitura nas visualizações em Tabela"
                    control={
                      <select
                        value={tableFontSize}
                        onChange={(e) => updateSettings({ tableFontSize: e.target.value })}
                        className={selectClass}
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        {['11px', '12px', '13px', '14px', '15px', '16px'].map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    }
                  />
                </div>
              </section>

              {/* Group 2: Mobile & Focus Mode Behavior */}
              <section
                className="zurea-card p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="pb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <SlidersHorizontal size={14} /> Comportamento no Mobile e Foco
                </div>

                <SettingRow
                  title="Ocultar cabeçalho ao rolar (mobile)"
                  description="Recolhe o cabeçalho da nota ao rolar para baixo e traz de volta ao rolar para cima"
                  control={
                    <ToggleSwitch
                      checked={ed.autoHideHeaderOnScroll}
                      onChange={(v) => updateEditor({ autoHideHeaderOnScroll: v })}
                      ariaLabel="Ocultar cabeçalho ao rolar"
                    />
                  }
                />

                <SettingRow
                  title="Abrir notas sem acionar teclado automaticamente (mobile)"
                  description="Inicia em modo leitura confortável; toque no texto ou em 'Editar' para abrir o teclado"
                  control={
                    <ToggleSwitch
                      checked={ed.openMobileInReadMode}
                      onChange={(v) => updateEditor({ openMobileInReadMode: v })}
                      ariaLabel="Abrir notas sem acionar teclado automaticamente"
                    />
                  }
                />

                <SettingRow
                  title="Exibir contagem de palavras e tempo de leitura no rodapé"
                  description="Mostra um indicador discreto na parte inferior das notas"
                  control={
                    <ToggleSwitch
                      checked={ed.showWordCountFooter}
                      onChange={(v) => updateEditor({ showWordCountFooter: v })}
                      ariaLabel="Exibir contagem de palavras"
                    />
                  }
                />

                <SettingRow
                  title="Destacar parágrafo atual no Modo Foco"
                  description="Suaviza os demais parágrafos para manter foco total na linha em edição (typewriter dim)"
                  control={
                    <ToggleSwitch
                      checked={ed.focusModeDimParagraphs}
                      onChange={(v) => updateEditor({ focusModeDimParagraphs: v })}
                      ariaLabel="Destacar parágrafo atual no Modo Foco"
                    />
                  }
                />
              </section>

              {/* Paletas de Destaque, Fonte, Tamanhos & Títulos Personalizados (Listas Suspensas) */}
              <section
                className="p-4 sm:p-5 rounded-2xl border space-y-2.5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)] pb-1">
                  <Highlighter size={14} /> Paletas do Editor, Tabela & Títulos Personalizados
                </div>

                {/* Highlight Palette Dropdown */}
                <SettingsDropdownSection
                  title="Cores de Destaque (Hover na barra flutuante & Tabela)"
                  subtitle="Marca-texto do editor e destaque de linhas nas tabelas"
                  badge={`${highlightPalette.length} cores`}
                >
                  <div className="flex flex-wrap gap-1.5">
                    {highlightPalette.map((hl) => (
                      <span
                        key={hl.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px]"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="w-3.5 h-3.5 rounded-sm border border-black/15" style={{ background: hl.color }} />
                        <span>{hl.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({
                              highlightColors: highlightPalette.filter((x) => x.id !== hl.id),
                            })
                          }
                          className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      value={newHighlightHex}
                      onChange={(e) => setNewHighlightHex(e.target.value)}
                      className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <input
                      type="text"
                      value={newHighlightName}
                      onChange={(e) => setNewHighlightName(e.target.value)}
                      placeholder="Nome (ex: Menta)"
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateSettings({
                          highlightColors: [
                            ...highlightPalette,
                            { id: uid('hl'), name: newHighlightName.trim() || newHighlightHex, color: newHighlightHex },
                          ],
                        });
                        setNewHighlightName('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Plus size={12} /> Adicionar
                    </button>
                  </div>
                </SettingsDropdownSection>

                {/* Text Colors Dropdown */}
                <SettingsDropdownSection
                  title="Cores da Fonte"
                  subtitle="Paleta rápida para colorir textos no editor e tabelas"
                  badge={`${textColorPalette.length} cores`}
                >
                  <div className="flex flex-wrap gap-1.5">
                    {textColorPalette.map((tc) => (
                      <span
                        key={tc.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px]"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="font-bold" style={{ color: tc.color }}>A</span>
                        <span>{tc.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({
                              textColors: textColorPalette.filter((x) => x.id !== tc.id),
                            })
                          }
                          className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      value={newTextHex}
                      onChange={(e) => setNewTextHex(e.target.value)}
                      className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <input
                      type="text"
                      value={newTextName}
                      onChange={(e) => setNewTextName(e.target.value)}
                      placeholder="Nome (ex: Azul Marinho)"
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateSettings({
                          textColors: [
                            ...textColorPalette,
                            { id: uid('tx'), name: newTextName.trim() || newTextHex, color: newTextHex },
                          ],
                        });
                        setNewTextName('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Plus size={12} /> Adicionar
                    </button>
                  </div>
                </SettingsDropdownSection>

                {/* Font sizes Dropdown */}
                <SettingsDropdownSection
                  title="Tamanhos de Fonte (Editor & Tabela)"
                  subtitle="Opções disponíveis no seletor de tamanho de texto"
                  badge={`${fontSizePalette.length} tamanhos`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {fontSizePalette.map((sz) => (
                      <span
                        key={sz}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[12px]"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        {sz}
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({ fontSizes: fontSizePalette.filter((x) => x !== sz) })
                          }
                          className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newFontSize}
                      onChange={(e) => setNewFontSize(e.target.value)}
                      placeholder="Ex: 20px"
                      className="w-24 px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newFontSize.trim();
                        if (clean && !fontSizePalette.includes(clean)) {
                          updateSettings({ fontSizes: [...fontSizePalette, clean] });
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Plus size={12} /> Adicionar
                    </button>
                  </div>
                </SettingsDropdownSection>

                {/* Personalização dos Títulos H1–H4 (Cores & Bordas do Bloco) */}
                <SettingsDropdownSection
                  title="Estilo dos Títulos (H1 – H4)"
                  subtitle="Personalize cor do texto, fundo e bordas separadas de bloco para cada nível de título em todas as notas"
                  badge="H1–H4"
                  defaultOpen
                >
                  {(() => {
                    const currentStyles = ed.headingLevelStyles ?? {};
                    const setLevelStyle = (
                      lvl: 'h1' | 'h2' | 'h3' | 'h4',
                      patch: Partial<import('../types/workspace').HeadingLevelStyle> | null
                    ) => {
                      const next = { ...currentStyles };
                      if (patch === null) {
                        delete next[lvl];
                      } else {
                        next[lvl] = { ...(next[lvl] ?? {}), ...patch };
                      }
                      updateEditor({ headingLevelStyles: next });
                    };

                    const applyHeadingPreset = (
                      preset: 'default' | 'blocks' | 'boxes' | 'editorial' | 'minimal'
                    ) => {
                      if (preset === 'default') {
                        updateEditor({ headingLevelStyles: {} });
                      } else if (preset === 'blocks') {
                        updateEditor({
                          headingLevelStyles: {
                            h1: { color: '#4f46e5', bgColor: 'rgba(79,70,229,0.10)', borderStyle: 'left', borderColor: '#4f46e5' },
                            h2: { color: '#0891b2', bgColor: 'rgba(8,145,178,0.09)', borderStyle: 'left', borderColor: '#0891b2' },
                            h3: { color: '#059669', bgColor: 'rgba(5,150,105,0.08)', borderStyle: 'left', borderColor: '#059669' },
                            h4: { color: '#d97706', bgColor: 'rgba(217,119,6,0.08)', borderStyle: 'bottom', borderColor: '#d97706' },
                          },
                        });
                      } else if (preset === 'boxes') {
                        updateEditor({
                          headingLevelStyles: {
                            h1: { borderStyle: 'box', borderColor: '#6366f1', bgColor: 'rgba(99,102,241,0.08)' },
                            h2: { borderStyle: 'box', borderColor: '#0ea5e9', bgColor: 'rgba(14,165,233,0.07)' },
                            h3: { borderStyle: 'left', borderColor: '#10b981' },
                            h4: { borderStyle: 'bottom', borderColor: '#94a3b8' },
                          },
                        });
                      } else if (preset === 'editorial') {
                        updateEditor({
                          headingLevelStyles: {
                            h1: { borderStyle: 'top-bottom', borderColor: '#64748b' },
                            h2: { borderStyle: 'bottom', borderColor: '#4f46e5' },
                            h3: { borderStyle: 'left', borderColor: '#4f46e5' },
                            h4: { borderStyle: 'none' },
                          },
                        });
                      } else if (preset === 'minimal') {
                        updateEditor({
                          headingLevelStyles: {
                            h1: { borderStyle: 'none' },
                            h2: { borderStyle: 'none' },
                            h3: { borderStyle: 'none' },
                            h4: { borderStyle: 'none' },
                          },
                        });
                      }
                    };

                    const levels: Array<{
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
                              onClick={() => applyHeadingPreset(p.id)}
                              className="px-2.5 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        {/* Per-level cards */}
                        <div className="space-y-2.5">
                          {levels.map(({ key, label, sample, sampleSize }) => {
                            const cfg = currentStyles[key] ?? {};
                            const bStyle = cfg.borderStyle ?? '';
                            const previewBorderColor = cfg.borderColor || 'var(--accent)';
                            const borderExtra: React.CSSProperties =
                              bStyle === 'left'
                                ? { borderLeft: `3.5px solid ${previewBorderColor}`, padding: '4px 10px', borderRadius: '0 8px 8px 0' }
                                : bStyle === 'bottom'
                                  ? { borderBottom: `2px solid ${previewBorderColor}`, paddingBottom: '4px' }
                                  : bStyle === 'box'
                                    ? { border: `1.5px solid ${previewBorderColor}`, padding: '5px 10px', borderRadius: '10px' }
                                    : bStyle === 'top-bottom'
                                      ? { borderTop: `1.5px solid ${previewBorderColor}`, borderBottom: `1.5px solid ${previewBorderColor}`, padding: '4px 8px' }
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
                                          borderStyle: (e.target.value || undefined) as
                                            | import('../types/workspace').HeadingBorderStyle
                                            | undefined,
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
                  })()}
                </SettingsDropdownSection>

                {/* Títulos Personalizados Dropdown */}
                <SettingsDropdownSection
                  title="Títulos Personalizados"
                  subtitle="Aparecem no menu T ▾ da barra flutuante e no comando /"
                  badge={`${customHeadings.length} estilos`}
                >
                  <div className="space-y-1.5">
                    {customHeadings.map((ch) => (
                      <div
                        key={ch.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <span
                          className="px-2 py-0.5 rounded text-[13px] truncate"
                          style={{
                            color: ch.color,
                            background: ch.bgColor || 'transparent',
                            fontWeight: ch.bold ? 700 : 500,
                          }}
                        >
                          {ch.name} (H{ch.level} · {ch.fontSize || 'auto'})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({
                              customHeadingStyles: customHeadings.filter((x) => x.id !== ch.id),
                            })
                          }
                          className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer shrink-0"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={chName}
                      onChange={(e) => setChName(e.target.value)}
                      placeholder="Ex: Artigo de Lei"
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                    <select
                      value={chLevel}
                      onChange={(e) => setChLevel(Number(e.target.value) as 1 | 2 | 3 | 4)}
                      className="px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value={1}>H1</option>
                      <option value={2}>H2</option>
                      <option value={3}>H3</option>
                      <option value={4}>H4</option>
                    </select>
                    <input
                      type="color"
                      value={chColor}
                      onChange={(e) => setChColor(e.target.value)}
                      title="Cor do texto"
                      className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <input
                      type="color"
                      value={chBg}
                      onChange={(e) => setChBg(e.target.value)}
                      title="Cor de fundo"
                      className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <input
                      type="text"
                      value={chSize}
                      onChange={(e) => setChSize(e.target.value)}
                      className="w-16 px-2 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                    <label className="inline-flex items-center gap-1 text-[12px] text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chBold}
                        onChange={(e) => setChBold(e.target.checked)}
                      />
                      Negrito
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!chName.trim()) return;
                        updateSettings({
                          customHeadingStyles: [
                            ...customHeadings,
                            {
                              id: uid('ch'),
                              name: chName.trim(),
                              level: chLevel,
                              color: chColor,
                              bgColor: chBg,
                              fontSize: chSize.trim() || undefined,
                              bold: chBold,
                            },
                          ],
                        });
                        setChName('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Plus size={13} /> Criar Título
                    </button>
                  </div>
                </SettingsDropdownSection>
              </section>
            </>
            );
          })()}

          {/* ==================== 2. NOTIFICATIONS ==================== */}
          {activeTab === 'notifications' && (
            <>
              <div>
                <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">Notificações</h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Escolha onde e quando você deseja ser notificado.
                </p>
              </div>

              {/* Sources */}
              <section
                className="p-5 rounded-2xl border space-y-3"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Fontes (Sources)
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        key: 'inbox' as const,
                        title: 'Inbox',
                        desc: 'Caixa de entrada do Zurea no menu esquerdo.',
                        icon: <Inbox size={16} />,
                      },
                      {
                        key: 'email' as const,
                        title: 'E-mail',
                        desc: 'Receba notificações no seu cliente de e-mail.',
                        icon: <Mail size={16} />,
                      },
                      {
                        key: 'desktop' as const,
                        title: 'Desktop / Celular',
                        desc: 'Receba notificações push no navegador ou app.',
                        icon: <Monitor size={16} />,
                      },
                      {
                        key: 'slack' as const,
                        title: 'Slack',
                        desc: 'Receba alertas no seu workspace do Slack.',
                        icon: <MessageSquare size={16} />,
                      },
                    ]
                  ).map((src) => (
                    <div
                      key={src.key}
                      className="p-3.5 rounded-xl border flex items-start justify-between gap-3"
                      style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 text-[var(--accent)]">{src.icon}</span>
                        <div>
                          <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                            {src.title}
                          </div>
                          <div className="text-[11.5px] text-[var(--text-muted)]">{src.desc}</div>
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={notif.sources[src.key]}
                        onChange={(v) =>
                          updateNotif({ sources: { ...notif.sources, [src.key]: v } })
                        }
                        ariaLabel={src.title}
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* Configuration */}
              <section
                className="p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Configuração
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)]">
                      Defina quais eventos geram alertas na fonte selecionada
                    </div>
                  </div>
                  <select
                    value={notifSourceFilter}
                    onChange={(e) =>
                      setNotifSourceFilter(e.target.value as 'inbox' | 'email' | 'desktop' | 'slack')
                    }
                    className={selectClass}
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <option value="inbox">Fonte: Inbox</option>
                    <option value="email">Fonte: E-mail</option>
                    <option value="desktop">Fonte: Desktop / Celular</option>
                    <option value="slack">Fonte: Slack</option>
                  </select>
                </div>

                {(
                  [
                    ['all', 'Todas as notificações'],
                    ['accessGranted', 'Você recebeu acesso a uma entidade'],
                    ['assigned', 'Você foi atribuído a uma entidade'],
                    ['mentioned', 'Você foi mencionado em uma entidade, documento ou quadro'],
                    ['mentionMyself', 'Notificar quando eu mencionar @eu mesmo no texto'],
                    ['commentAdded', 'Um comentário foi adicionado em item atribuído ou acompanhado'],
                    ['reactionAdded', 'Uma reação foi adicionada a um comentário que criei'],
                    ['threadResolved', 'Uma thread de comentário da qual participei foi resolvida'],
                    ['aiNotification', 'Notificação enviada por assistente / IA'],
                    ['automationRule', 'Notificação enviada por qualquer regra de automação'],
                    ['watchEvents', 'Watch — Qualquer evento em uma entidade acompanhada'],
                    ['integrationError', 'Arquiteto — Erro de integração'],
                    ['systemError', 'Arquiteto — Erro de sistema'],
                  ] as const
                ).map(([key, label]) => (
                  <SettingRow
                    key={key}
                    title={label}
                    control={
                      <ToggleSwitch
                        checked={notif.events[key]}
                        onChange={(v) => updateNotif({ events: { ...notif.events, [key]: v } })}
                        ariaLabel={label}
                      />
                    }
                  />
                ))}
              </section>

              {/* Watch rules */}
              <section
                className="p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="pb-3">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Regras de Watch
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    Se estiver recebendo muitas notificações, desative algumas regras abaixo.
                  </div>
                </div>

                {(
                  [
                    ['onCreate', 'Acompanhar automaticamente entidades, documentos e quadros que eu criar'],
                    ['onAssign', 'Acompanhar automaticamente entidades atribuídas a mim'],
                    ['onComment', 'Acompanhar automaticamente itens em que eu adicionar um comentário'],
                    ['onFavorite', 'Acompanhar automaticamente itens que eu adicionar aos Favoritos'],
                    ['unwatchFinalState', 'Parar de acompanhar automaticamente entidades movidas para estado final'],
                  ] as const
                ).map(([key, label]) => (
                  <SettingRow
                    key={key}
                    title={label}
                    control={
                      <ToggleSwitch
                        checked={notif.watchRules[key]}
                        onChange={(v) =>
                          updateNotif({ watchRules: { ...notif.watchRules, [key]: v } })
                        }
                        ariaLabel={label}
                      />
                    }
                  />
                ))}
              </section>
            </>
          )}

          {/* ==================== 3. EXPERIMENTAL LAB ==================== */}
          {activeTab === 'lab' && (
            <>
              <div>
                <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">Experimental Lab</h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Teste recursos experimentais e consulte os atalhos de produtividade do Zurea.
                </p>
              </div>

              <section
                className="p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <SettingRow
                  title="Modo Foco Zen"
                  description="Reduz elementos visuais durante a leitura e escrita prolongada"
                  control={
                    <ToggleSwitch
                      checked={Boolean(settings?.experimental?.zenFocusMode)}
                      onChange={(v) =>
                        updateSettings({
                          experimental: { ...(settings?.experimental ?? {}), zenFocusMode: v },
                        })
                      }
                    />
                  }
                />
                <SettingRow
                  title="Indicador de Sync em Tempo Real"
                  description="Destaca visualmente quando uma mesclagem automática PC ↔ Celular acontece"
                  control={
                    <ToggleSwitch
                      checked={settings?.experimental?.realtimeSyncPulse ?? true}
                      onChange={(v) =>
                        updateSettings({
                          experimental: { ...(settings?.experimental ?? {}), realtimeSyncPulse: v },
                        })
                      }
                    />
                  }
                />
                <SettingRow
                  title="Preview Inteligente de Backlinks"
                  description="Mostra contexto expandido ao passar sobre links [[...]]"
                  control={
                    <ToggleSwitch
                      checked={settings?.experimental?.smartBacklinkPreview ?? true}
                      onChange={(v) =>
                        updateSettings({
                          experimental: {
                            ...(settings?.experimental ?? {}),
                            smartBacklinkPreview: v,
                          },
                        })
                      }
                    />
                  }
                />
              </section>

              <section
                className="p-5 rounded-2xl border space-y-3"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Keyboard size={14} /> Atalhos de Teclado
                </div>
                <div className="divide-y divide-[var(--border-subtle)]" style={{ borderColor: 'var(--border-subtle)' }}>
                  {SHORTCUTS.map((s) => (
                    <div key={s.keys} className="py-2 flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-[var(--text-secondary)]">{s.desc}</span>
                      <kbd
                        className="px-2 py-0.5 rounded border font-mono text-[11.5px] shrink-0"
                        style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-strong)' }}
                      >
                        {s.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* ==================== 4. GENERAL ==================== */}
          {activeTab === 'general' && (
            <>
              <div>
                <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">Geral</h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Identidade do workspace, funcionalidades, importação do Obsidian e zona de perigo.
                </p>
              </div>

              {/* Aplicativo & Offline (PWA) */}
              <section
                className="p-5 rounded-2xl border space-y-4"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Aplicativo &amp; Offline (PWA)
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                      isInstalled
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Monitor size={12} />
                    {isInstalled ? 'Instalado (Standalone)' : 'Executando no navegador'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className="p-3.5 rounded-xl border space-y-1"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
                      <HardDrive size={14} style={{ color: 'var(--accent)' }} />
                      Armazenamento Persistente
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)]">
                      {storageStatus === 'granted'
                        ? 'Ativo — o navegador protege o IndexedDB contra limpeza automática.'
                        : storageStatus === 'denied'
                          ? 'Padrão — dados locais podem ser limpos se o dispositivo ficar sem espaço.'
                          : 'Não suportado ou indisponível neste navegador.'}
                    </div>
                    {storageStatus === 'denied' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await ensurePersistentStorage();
                          setStorageStatus(ok ? 'granted' : 'denied');
                        }}
                        className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <ShieldCheck size={12} /> Solicitar persistência
                      </button>
                    )}
                  </div>

                  <div
                    className="p-3.5 rounded-xl border space-y-1"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
                      <Download size={14} style={{ color: 'var(--accent)' }} />
                      Instalação no Dispositivo
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)]">
                      {isInstalled
                        ? 'O Zurea já está instalado como aplicativo independente neste dispositivo.'
                        : canInstall
                          ? 'Instale o Zurea na tela inicial para acesso rápido e uso offline.'
                          : 'Disponível via menu do navegador ("Instalar aplicativo" / "Adicionar à tela inicial").'}
                    </div>
                  </div>
                </div>

                {!isWebCryptoAvailable() && (
                  <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[12px] text-amber-700 dark:text-amber-300">
                    {INSECURE_CONTEXT_CRYPTO_MESSAGE}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  {canInstall && (
                    <button
                      type="button"
                      disabled={installingPwa}
                      onClick={async () => {
                        setInstallingPwa(true);
                        try {
                          await promptInstall();
                        } finally {
                          setInstallingPwa(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white cursor-pointer disabled:opacity-60"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Download size={14} />
                      {installingPwa ? 'Abrindo instalação...' : 'Instalar Zurea neste dispositivo'}
                    </button>
                  )}

                  {needRefresh && (
                    <button
                      type="button"
                      onClick={() => updateServiceWorker(true)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-[13px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <RefreshCw size={14} style={{ color: 'var(--accent)' }} />
                      Atualizar aplicativo agora
                    </button>
                  )}
                </div>
              </section>

              {/* Workspace Name & Logo */}
              <section
                className="p-5 rounded-2xl border space-y-5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Workspace
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[13.5px] font-medium text-[var(--text-primary)]">
                      Nome
                    </label>
                    <span className="text-[11.5px] text-[var(--text-muted)]">
                      {state.workspaceName.length}/30 caracteres
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={30}
                    value={state.workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value.slice(0, 30))}
                    className="w-full px-3 py-2 rounded-xl border text-[14px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-medium text-[var(--text-primary)]">
                    Espaço padrão das Notas Diárias (Alt+D)
                  </label>
                  <select
                    value={settings?.dailyNotesSpaceId ?? ''}
                    onChange={(e) =>
                      updateSettings({
                        dailyNotesSpaceId: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border text-[13.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <option value="">Automático (Espaço &ldquo;Diário&rdquo;)</option>
                    {state.spaces.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.icon} {sp.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="text-[13.5px] font-medium text-[var(--text-primary)]">Logo</div>
                  <div className="text-[12px] text-[var(--text-muted)]">
                    Tamanho recomendado: 256×256px (PNG, JPG ou SVG)
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    {settings?.workspaceLogoDataUrl ? (
                      <img
                        src={settings.workspaceLogoDataUrl}
                        alt="Logo do Workspace"
                        className="w-14 h-14 rounded-2xl object-cover border"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      />
                    ) : (
                      <ZureaLogo size={56} />
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Upload size={13} /> Enviar logo
                      </button>
                      {settings?.workspaceLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => updateSettings({ workspaceLogoDataUrl: undefined })}
                          className="px-3 py-1.5 rounded-lg text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          Usar logo padrão Zurea
                        </button>
                      )}
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Available functionality */}
              <section
                className="p-5 rounded-2xl border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Funcionalidades disponíveis
                </div>
                <SettingRow
                  title="Desativar documentos em todo o workspace"
                  description="Se preferir usar apenas Bancos de Dados para armazenar notas e documentos, você pode ocultar a funcionalidade padrão de Documentos."
                  control={
                    <ToggleSwitch
                      checked={Boolean(settings?.disableDocuments)}
                      onChange={(v) => updateSettings({ disableDocuments: v })}
                      ariaLabel="Desativar documentos"
                    />
                  }
                />
              </section>

              {/* Backup Completo da Aplicação (.zip) */}
              <section
                className="p-4 sm:p-5 rounded-2xl border space-y-3"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)] min-w-0">
                    <DatabaseBackup size={14} className="shrink-0" style={{ color: 'var(--accent)' }} />
                    <span className="truncate">Backup Completo (.zip)</span>
                  </div>
                  <CardHelpTip text="Baixe um único arquivo .zip contendo 100% da aplicação: espaços, documentos e histórico de versões, bases de dados (rollups, fórmulas, templates), entidades, views, whiteboards, investigações, configurações e todos os anexos binários." />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={exportingFullBackup}
                    onClick={handleExportFullBackup}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Download size={14} />
                    {exportingFullBackup ? 'Gerando backup...' : 'Baixar Backup (.zip)'}
                  </button>
                  <button
                    type="button"
                    disabled={restoringFullBackup}
                    onClick={() => fullBackupInputRef.current?.click()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-60"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Upload size={14} />
                    {restoringFullBackup ? 'Restaurando...' : 'Restaurar (.zip / .json)'}
                  </button>
                  <input
                    ref={fullBackupInputRef}
                    type="file"
                    accept=".zip,.json"
                    className="hidden"
                    onChange={handleImportFullBackup}
                  />
                </div>
              </section>

              {/* Obsidian Vault & Local JSON Backup */}
              <section
                className="p-5 rounded-2xl border space-y-3"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <HardDrive size={14} /> Obsidian Vault & Exportação Local
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <FolderInput size={14} /> Importar Pasta Obsidian
                  </button>
                  <button
                    type="button"
                    onClick={() => zipInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Package size={14} /> Importar Vault (.zip)
                  </button>
                  <button
                    type="button"
                    onClick={exportObsidianVault}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Download size={14} /> Exportar Vault Obsidian
                  </button>
                  <button
                    type="button"
                    onClick={exportWorkspace}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Download size={14} /> Exportar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Upload size={14} /> Restaurar JSON
                  </button>

                  <input ref={jsonInputRef} type="file" accept=".json" className="hidden" onChange={handleImportJson} />
                  <input ref={zipInputRef} type="file" accept=".zip" className="hidden" onChange={handleImportObsidianZip} />
                  <input
                    ref={folderInputRef}
                    type="file"
                    webkitdirectory=""
                    multiple
                    className="hidden"
                    onChange={handleImportObsidianFolder}
                  />
                </div>
              </section>

              {/* Danger Zone */}
              <section
                className="p-5 rounded-2xl border space-y-3"
                style={{
                  background: 'rgba(239, 68, 68, 0.04)',
                  borderColor: 'rgba(239, 68, 68, 0.35)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-red-500">
                    Zona de Perigo &amp; Reinicialização
                  </div>
                  <CardHelpTip text="Ações para zerar completamente o workspace, carregar os dados de demonstração ou restaurar/excluir o espaço de Tutoriais (12 guias interativos)." />
                </div>

                {/* Opção 1: Limpar tudo (deixar zerado) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                      Limpar Workspace (Zerar)
                    </div>
                    <CardHelpTip text="Apaga todos os espaços, bancos de dados, notas e visualizações, deixando o workspace 100% vazio para começar do zero." />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await showConfirm({
                        title: 'Limpar Workspace (Zerar tudo)',
                        message:
                          'Tem certeza? Todos os espaços, bancos, notas e views locais serão apagados e o workspace ficará completamente zerado.',
                        confirmLabel: 'Limpar e deixar zerado',
                        danger: true,
                      });
                      if (ok) await clearWorkspace();
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold cursor-pointer shrink-0"
                  >
                    <Trash2 size={13} /> Limpar tudo
                  </button>
                </div>

                <div className="h-px" style={{ background: 'rgba(239, 68, 68, 0.2)' }} />

                {/* Opção 2: Restaurar dados de demonstração */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                      Dados de Demonstração
                    </div>
                    <CardHelpTip text="Substitui os dados atuais por um workspace de exemplo moderno com Projetos & Tarefas (Kanban, Calendário, Timeline e Rollup), Base de Conhecimento e Rotina & Hábitos." />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await showConfirm({
                        title: 'Carregar Dados de Demonstração',
                        message:
                          'Isso substituirá os dados locais atuais pelos dados de demonstração do Zurea. Deseja continuar?',
                        confirmLabel: 'Carregar demonstração',
                        danger: true,
                      });
                      if (ok) await resetWorkspace();
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border text-[12px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
                    style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }}
                  >
                    <RotateCcw size={13} /> Carregar demonstração
                  </button>
                </div>

                <div className="h-px" style={{ background: 'rgba(239, 68, 68, 0.2)' }} />

                {/* Opção 3: Espaço Tutoriais (Restaurar ou Excluir) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                      Espaço Tutoriais (13 guias)
                    </div>
                    <CardHelpTip
                      text={
                        state.spaces.some((s) => s.id === TUTORIAL_SPACE_ID || s.isTutorial)
                          ? 'O espaço Tutoriais está ativo na barra lateral. Você pode restaurar o conteúdo original ou removê-lo quando quiser.'
                          : 'O espaço Tutoriais foi removido. Clique em Restaurar para trazê-lo de volta a qualquer momento.'
                      }
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        restoreTutorialWorkspace();
                        await showAlert({
                          title: 'Tutoriais restaurados!',
                          message:
                            'O espaço Tutoriais com os 12 guias interativos foi restaurado na barra lateral.',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[12.5px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }}
                    >
                      <RotateCcw size={14} /> Restaurar Tutoriais
                    </button>
                    {state.spaces.some((s) => s.id === TUTORIAL_SPACE_ID || s.isTutorial) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await showConfirm({
                            title: 'Excluir espaço Tutoriais',
                            message:
                              'O espaço Tutoriais será removido da sua barra lateral e não voltará automaticamente ao recarregar. Você poderá restaurá-lo aqui nas Configurações quando quiser.',
                            confirmLabel: 'Excluir Tutoriais',
                            danger: true,
                          });
                          if (ok) removeTutorialWorkspace();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/35 text-[12.5px] font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 size={14} /> Excluir Tutoriais
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ==================== 4B. LOCAL STORAGE (Anytype / AFFiNE style) ==================== */}
          {activeTab === 'storage' && <StorageSettingsPanel />}
          {activeTab === 'ai' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-[20px] font-bold text-[var(--text-primary)] tracking-tight">
                  IA &amp; Integrações
                </h1>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Configure chaves de IA (Gemini, OpenAI, Groq ou Ollama local) e o Bot do Telegram diretamente pelo aplicativo, sem editar arquivos <code>.env</code>.
                </p>
              </div>
              <AiSettingsCard />
              <TelegramIntegrationCard />
            </div>
          )}

          {/* ==================== 4C. SERVER ADMIN MASTER PANEL ==================== */}
          {activeTab === 'admin' && isServerAdmin && <AdminPanelPage />}

          {/* ==================== 5. USERS & SYNC ==================== */}
          {activeTab === 'users' && (
            <>
              <div>
                <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">Usuários & Sincronização</h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Gerencie sua conta conectada e a sincronização em tempo real entre PC e Celular.
                </p>
              </div>

              <section
                className="p-5 rounded-2xl border space-y-4"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                {!user ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                        Nenhuma conta conectada (Modo Offline)
                      </div>
                      <div className="text-[12.5px] text-[var(--text-secondary)]">
                        Faça login ou crie uma conta para sincronizar PC e Celular sem sobrescrita.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAuthModal('login')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <LogIn size={14} /> Entrar / Criar Conta
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-[14px]"
                          style={{ background: 'var(--accent)' }}
                        >
                          {user.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                            {user.name}{' '}
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              Proprietário (Admin)
                            </span>
                          </div>
                          <div className="text-[12px] text-[var(--text-secondary)]">{user.email}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => syncNow().then(loadBackupsList)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          <RefreshCw size={13} /> Sincronizar Agora
                        </button>
                      </div>
                    </div>

                    <div
                      className="p-3.5 rounded-xl border text-[12.5px] flex flex-wrap items-center justify-between gap-2"
                      style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="flex items-center gap-2">
                        <Cloud size={15} className="text-emerald-500" />
                        <span>
                          Status:{' '}
                          <strong>
                            {syncStatus === 'synced'
                              ? `Sincronizado (v${syncVersion})`
                              : syncStatus === 'syncing'
                                ? 'Sincronizando...'
                                : syncStatus === 'error'
                                  ? `Erro: ${syncError}`
                                  : 'Offline'}
                          </strong>
                        </span>
                      </span>
                      {lastSyncedAt && (
                        <span className="text-[var(--text-muted)]">
                          Última atualização: {new Date(lastSyncedAt).toLocaleString('pt-BR')}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ==================== 6. SECURITY & BACKUPS ==================== */}
          {activeTab === 'security' && (
            <>
              <div>
                <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">Segurança & Backups</h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Criptografia em repouso AES-256-GCM, senha, sessão segura e backups versionados no servidor.
                </p>
              </div>

              {/* Private Vault (PIN & Biometrics WebAuthn PRF) */}
              <VaultSettingsCard />

              {/* Security Posture Card */}
              <section
                className="p-5 rounded-2xl border space-y-4"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                    <ShieldCheck size={14} /> Proteção da Conta & Dados Locais
                  </div>
                  {encryptionActive && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck size={12} /> AES-256-GCM Ativo
                    </span>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5 text-[12px] text-[var(--text-secondary)]">
                  <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                    <strong className="text-[var(--text-primary)] block mb-0.5">Hash de Senha & Sessão</strong>
                    bcrypt (cost 12) + JWT 15min + Refresh Token rotativo em cookie HttpOnly.
                  </div>
                  <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                    <strong className="text-[var(--text-primary)] block mb-0.5">Criptografia Local</strong>
                    Web Crypto AES-256-GCM (PBKDF2 210k) com chave exclusiva em memória.
                  </div>
                </div>

                {user ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openAuthModal('change-password')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <KeyRound size={14} /> Alterar Senha
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await showConfirm({
                          title: 'Trocar de conta',
                          message:
                            'Suas alterações sincronizadas estão salvas no servidor. O cache local será limpo para você entrar com outra conta. Continuar?',
                          confirmLabel: 'Trocar de conta',
                        });
                        if (ok) await switchAccount();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <ArrowLeftRight size={14} /> Trocar de Conta
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await showConfirm({
                          title: 'Sair com segurança',
                          message:
                            'Sua sessão será revogada no servidor, o cofre será trancado e o cache local será limpo. Continuar?',
                          confirmLabel: 'Deslogar',
                          danger: true,
                        });
                        if (ok) await logout();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-500/35 text-[12.5px] font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <LogOut size={14} /> Deslogar (Sair)
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    <LogIn size={14} /> Entrar para Ativar Criptografia & Backups
                  </button>
                )}
              </section>

              {/* Portabilidade em Markdown (.md / .zip) */}
              <MarkdownPortabilityCard />

              {/* Versioned Server Backups */}
              <section
                className="p-5 rounded-2xl border space-y-3"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13.5px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <DatabaseBackup size={15} style={{ color: 'var(--accent)' }} />
                    Backups Versionados no Servidor ({serverBackups.length})
                  </div>
                  {user && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await createServerBackup();
                          await loadBackupsList();
                          await showAlert({
                            title: 'Backup criado!',
                            message: 'Snapshot salvo com sucesso no servidor.',
                          });
                        } catch (err) {
                          await showAlert({
                            title: 'Erro ao criar backup',
                            message: toAppFailure(err).userMessage,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Plus size={13} /> Criar Backup Agora
                    </button>
                  )}
                </div>

                {!user ? (
                  <div className="text-[12.5px] text-[var(--text-muted)]">
                    Conecte sua conta para visualizar e restaurar backups automáticos no servidor.
                  </div>
                ) : loadingBackups ? (
                  <div className="text-[12.5px] text-[var(--text-muted)]">Carregando backups...</div>
                ) : serverBackups.length === 0 ? (
                  <div className="text-[12.5px] text-[var(--text-muted)]">
                    Nenhum backup ainda. Clique em "Criar Backup Agora".
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {serverBackups.map((bk) => (
                      <div
                        key={bk.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-[12px]"
                        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--text-primary)] truncate">{bk.label}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            v{bk.version} · {Math.max(1, Math.round(bk.sizeBytes / 1024))} KB ·{' '}
                            {new Date(bk.createdAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await showConfirm({
                                title: 'Restaurar backup',
                                message: `Restaurar "${bk.label}"? Um backup automático do estado atual será criado antes.`,
                                confirmLabel: 'Restaurar',
                              });
                              if (!ok) return;
                              try {
                                const restoredName = await restoreServerBackup(bk.id);
                                await loadBackupsList();
                                await showAlert({
                                  title: 'Restaurado!',
                                  message: `Workspace restaurado a partir de "${restoredName}".`,
                                });
                              } catch (err) {
                                await showAlert({
                                  title: 'Falha ao restaurar',
                                  message: toAppFailure(err).userMessage,
                                });
                              }
                            }}
                            className="px-2.5 py-1 rounded-md border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                            style={{ borderColor: 'var(--border-strong)' }}
                          >
                            Restaurar
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteServerBackup(bk.id);
                                await loadBackupsList();
                              } catch (err) {
                                await showAlert({
                                  title: 'Erro ao excluir',
                                  message: toAppFailure(err).userMessage,
                                });
                              }
                            }}
                            title="Excluir backup"
                            className="p-1 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* ==================== 7. PUBLIC SHARING ==================== */}
          {activeTab === 'public-sharing' && (
            <>
              <div>
                <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">
                  Compartilhamento Público
                </h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Controle links públicos de leitura e o endereço de acesso pelo celular.
                </p>
              </div>

              <section
                className="p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <SettingRow
                  title="Permitir links públicos somente leitura"
                  description="Permite compartilhar documentos e visualizações específicas por link"
                  control={
                    <ToggleSwitch
                      checked={Boolean(settings?.publicSharingEnabled)}
                      onChange={(v) => updateSettings({ publicSharingEnabled: v })}
                    />
                  }
                />
                <SettingRow
                  title="Permitir indexação por buscadores"
                  description="Mantém páginas públicas ocultas do Google quando desativado"
                  control={
                    <ToggleSwitch
                      checked={Boolean(settings?.publicSharingAllowIndexing)}
                      onChange={(v) => updateSettings({ publicSharingAllowIndexing: v })}
                    />
                  }
                />
                <SettingRow
                  title="Endereço atual do aplicativo (PC / Celular)"
                  description={window.location.origin}
                  control={
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(window.location.origin).catch(() => {});
                        showAlert({
                          title: 'Link copiado!',
                          message: `Endereço ${window.location.origin} copiado para a área de transferência.`,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <Copy size={13} /> Copiar endereço
                    </button>
                  }
                />
              </section>
            </>
          )}

          {/* ==================== 8. SOBRE O APP ==================== */}
          {activeTab === 'about' && (() => {
            const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.5.0';
            const gitCommit = typeof __GIT_COMMIT__ !== 'undefined' ? __GIT_COMMIT__ : '';
            const repoUrl = (
              (import.meta.env.VITE_GITHUB_REPO_URL as string | undefined) ||
              'https://github.com/Dkrv400619/Zurea'
            ).replace(/\/+$/, '');
            const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
            const isCapacitor = typeof window !== 'undefined' && 'Capacitor' in window;
            const runtimeLabel = isTauri
              ? 'Desktop Nativo (Tauri v2)'
              : isCapacitor
                ? 'Mobile Nativo (Android Capacitor)'
                : isInstalled
                  ? 'PWA Instalado (Standalone)'
                  : 'Navegador Web';

            return (
              <>
                <div>
                  <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">
                    Sobre o Zurea
                  </h1>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                    Informações da versão, ambiente de execução, arquitetura e código aberto.
                  </p>
                </div>

                {/* Hero Card */}
                <section
                  className="zurea-card p-5 rounded-2xl border space-y-4"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <ZureaLogo size={46} />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-[17px] font-bold text-[var(--text-primary)]">
                            Zurea
                          </h2>
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold"
                            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            v{appVersion}
                          </span>
                          {gitCommit && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono text-[var(--text-muted)] border"
                              style={{ borderColor: 'var(--border-subtle)' }}
                              title="Commit Git atual"
                            >
                              <GitBranch size={11} />
                              {gitCommit}
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                          Workspace local-first com notas ricas, bases de dados, grafo, IA nativa e cofre criptografado.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const text = `Zurea v${appVersion}${gitCommit ? ` (${gitCommit})` : ''} · ${runtimeLabel}`;
                        navigator.clipboard?.writeText(text).catch(() => {});
                        showAlert({
                          title: 'Versão copiada',
                          message: `${text} copiado para a área de transferência.`,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <Copy size={13} />
                      <span>Copiar versão</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                    <div
                      className="p-3 rounded-xl border"
                      style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[11px] text-[var(--text-muted)]">Versão Git</div>
                      <div className="text-[13.5px] font-semibold text-[var(--text-primary)] mt-0.5">
                        v{appVersion}
                      </div>
                    </div>
                    <div
                      className="p-3 rounded-xl border"
                      style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[11px] text-[var(--text-muted)]">Plataforma</div>
                      <div className="text-[13.5px] font-semibold text-[var(--text-primary)] mt-0.5">
                        {runtimeLabel}
                      </div>
                    </div>
                    <div
                      className="p-3 rounded-xl border"
                      style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[11px] text-[var(--text-muted)]">Licença</div>
                      <div className="text-[13.5px] font-semibold text-[var(--text-primary)] mt-0.5">
                        Open Source (MIT)
                      </div>
                    </div>
                  </div>
                </section>

                {/* Destaques da Arquitetura */}
                <section
                  className="zurea-card p-5 rounded-2xl border space-y-3"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Destaques da Versão v{appVersion}
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12.5px] text-[var(--text-secondary)]">
                    <li className="flex items-start gap-2">
                      <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      <span>Armazenamento Local-First (IndexedDB + sincronização opcional self-hosted)</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      <span>Suíte completa de IA (Gemini, OpenAI, Groq, Ollama), RAG semântico e flashcards</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      <span>Cofre Privado com criptografia real AES-256-GCM e desbloqueio biométrico</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      <span>Bases de dados com Tabela, Kanban, Calendário, Timeline, Rollups e Fórmulas</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      <span>11 paletas de temas, 12 cores de acento e personalização editorial por página</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      <span>Exportação PDF multipágina, Markdown (.zip), Localizar e Substituir com Regex</span>
                    </li>
                  </ul>
                </section>

                {/* Links Oficiais */}
                <section
                  className="zurea-card p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <SettingRow
                    title="Repositório no GitHub"
                    description={repoUrl}
                    control={
                      <a
                        href={repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <ExternalLink size={13} /> Abrir GitHub
                      </a>
                    }
                  />
                  <SettingRow
                    title="Notas de Versão (Releases)"
                    description={`Acompanhe atualizações e downloads para Windows, Linux e Android`}
                    control={
                      <a
                        href={`${repoUrl}/releases`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <ExternalLink size={13} /> Ver Releases
                      </a>
                    }
                  />
                  <SettingRow
                    title="Reportar Problema ou Sugestão"
                    description="Abra uma issue para bugs ou melhorias"
                    control={
                      <a
                        href={`${repoUrl}/issues`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <ExternalLink size={13} /> Abrir Issue
                      </a>
                    }
                  />
                </section>
              </>
            );
          })()}

          {/* Open Source Footer */}
          <footer
            className="pt-6 mt-6 border-t flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span>
              Gosta do Zurea?{' '}
              <a
                href={
                  (import.meta.env.VITE_GITHUB_REPO_URL as string | undefined) ||
                  'https://github.com/zurea-app/zurea'
                }
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Dê uma estrela no GitHub
              </a>{' '}
              e{' '}
              <a
                href={`${
                  (
                    (import.meta.env.VITE_GITHUB_REPO_URL as string | undefined) ||
                    'https://github.com/zurea-app/zurea'
                  ).replace(/\/+$/, '')
                }/issues`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                abra uma issue
              </a>
              .
            </span>
            <span>
              v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.5.0'} · Local-First · Open Source (MIT)
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
};
