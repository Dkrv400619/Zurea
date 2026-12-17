import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  FileText,
  Database as DbIcon,
  Table2,
  Kanban,
  List,
  Plus,
  Sun,
  Moon,
  Home,
  Inbox,
  Network,
  Palette,
  CalendarCheck,
  LayoutTemplate,
  Trash2,
  BarChart3,
  Package,
  BookOpen,
  Settings,
  Maximize2,
  PanelTop,
  History,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import {
  assembleWorkspaceSnapshot,
  useWorkspaceSyncStore,
} from '../store/stores/useWorkspaceSyncStore';
import { searchWorkspace, syncWorkspaceSearchIndex } from '../utils/searchIndex';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';

interface SearchResult {
  id: string;
  label: string;
  subtitle: string;
  snippet?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const SearchModal: React.FC = () => {
  const searchOpen = useNavigationStore((s) => s.searchOpen);
  const setSearchOpen = useNavigationStore((s) => s.setSearchOpen);
  if (!searchOpen) return null;
  return <SearchModalInner setSearchOpen={setSearchOpen} />;
};

const SearchModalInner: React.FC<{ setSearchOpen: (open: boolean) => void }> = ({
  setSearchOpen,
}) => {
  const setRoute = useNavigationStore((s) => s.setRoute);
  const setQuickCaptureOpen = useNavigationStore((s) => s.setQuickCaptureOpen);
  const toggleFocusMode = useNavigationStore((s) => s.toggleFocusMode);
  const focusMode = useNavigationStore((s) => s.focusMode);
  const documents = useKnowledgeStore((s) => s.documents);
  const spaces = useKnowledgeStore((s) => s.spaces);
  const whiteboards = useKnowledgeStore((s) => s.whiteboards);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const createDocument = useKnowledgeStore((s) => s.createDocument);
  const openOrCreateDailyNote = useKnowledgeStore((s) => s.openOrCreateDailyNote);
  const databases = useDatabaseStore((s) => s.databases);
  const entities = useDatabaseStore((s) => s.entities);
  const views = useDatabaseStore((s) => s.views);
  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const theme = useWorkspaceSyncStore((s) => s.theme);
  const showTabBar = useWorkspaceSyncStore((s) => Boolean(s.settings?.showTabBar));
  const updateSettings = useWorkspaceSyncStore((s) => s.updateSettings);
  const exportObsidianVault = useWorkspaceSyncStore((s) => s.exportObsidianVault);
  const exportFullBackup = useWorkspaceSyncStore((s) => s.exportFullBackup);
  const toggleTheme = useWorkspaceSyncStore((s) => s.toggleTheme);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setQuery('');
    setSelectedIndex(0);
    const snap = assembleWorkspaceSnapshot();
    if (snap) {
      const unlocked = useVaultStore.getState().isUnlocked;
      const safeSnap = {
        ...snap,
        documents: snap.documents.filter(
          (d) => !isItemLockedAndSealed(d, snap.spaces, unlocked)
        ),
      };
      syncWorkspaceSearchIndex(safeSnap);
    }
  }, [isVaultUnlocked]);

  const results: SearchResult[] = useMemo(() => {
    if (!initialized) return [];
    const q = query.trim();
    const qLower = q.toLowerCase();
    const list: SearchResult[] = [];

    const actions: SearchResult[] = [
      ...(useNavigationStore.getState().route.page === 'document'
        ? [
            {
              id: 'cmd-doc-history',
              label: 'Histórico da nota',
              subtitle: 'Versões diárias (15 dias), Diff visual e Log de edições de hoje',
              icon: <History size={15} style={{ color: 'var(--accent)' }} />,
              action: () => useNavigationStore.getState().setHistoryDrawerOpen(true),
            },
          ]
        : []),
      {
        id: 'cmd-focus-mode',
        label: focusMode ? 'Sair do Modo Foco (Ctrl+\\)' : 'Alternar Modo Foco (Ctrl+\\)',
        subtitle: 'Escrita sem distrações com contagem de palavras e tempo de leitura',
        icon: <Maximize2 size={15} style={{ color: 'var(--accent)' }} />,
        action: () => toggleFocusMode(),
      },
      {
        id: 'cmd-toggle-tabbar',
        label: showTabBar ? 'Ocultar barra de abas' : 'Alternar barra de abas',
        subtitle: 'Ativa ou desativa a barra de abas estilo Obsidian no topo',
        icon: <PanelTop size={15} />,
        action: () => updateSettings({ showTabBar: !showTabBar }),
      },
      {
        id: 'cmd-daily',
        label: 'Nota de Hoje (Alt+D)',
        subtitle: 'Abrir ou criar nota diária de hoje',
        icon: <CalendarCheck size={15} />,
        action: () =>
          openOrCreateDailyNote(undefined, {
            preferredSpaceId: useWorkspaceSyncStore.getState().settings?.dailyNotesSpaceId,
          }),
      },
      {
        id: 'cmd-quick-capture',
        label: 'Captura Rápida (Alt+Shift+N)',
        subtitle: 'Anotar para Nota de Hoje ou Inbox',
        icon: <Plus size={15} />,
        action: () => setQuickCaptureOpen(true),
      },
      {
        id: 'cmd-graph',
        label: 'Abrir Grafo de Conhecimento',
        subtitle: 'Obsidian Knowledge Graph',
        icon: <Network size={15} />,
        action: () => setRoute({ page: 'graph' }),
      },
      {
        id: 'cmd-reports',
        label: 'Abrir Gráficos & Relatórios',
        subtitle: 'Charts, Barras, Rosca e KPIs',
        icon: <BarChart3 size={15} />,
        action: () => setRoute({ page: 'reports' }),
      },
      {
        id: 'cmd-full-backup',
        label: 'Baixar Backup Completo do Zurea (.zip)',
        subtitle: 'Workspace completo + anexos binários + configurações',
        icon: <Package size={15} style={{ color: 'var(--accent)' }} />,
        action: () => {
          exportFullBackup();
        },
      },
      {
        id: 'cmd-vault',
        label: 'Exportar Vault Completo do Obsidian (.zip)',
        subtitle: 'Exporta .md + YAML + [[Links]] + .canvas',
        icon: <Package size={15} className="text-purple-500" />,
        action: () => exportObsidianVault(),
      },
      {
        id: 'cmd-tutorial',
        label: 'Abrir Tutorial Completo do Zurea',
        subtitle: 'Guia passo a passo com exemplos práticos',
        icon: <BookOpen size={15} />,
        action: () => setRoute({ page: 'tutorial' }),
      },
      {
        id: 'cmd-settings',
        label: 'Abrir Configurações',
        subtitle: 'Tema, cor de destaque, fonte, Vault & backups',
        icon: <Settings size={15} />,
        action: () => setRoute({ page: 'settings' }),
      },
      {
        id: 'cmd-templates',
        label: 'Explorar Space Templates',
        subtitle: 'CRM, Roadmap, Study Hub, Second Brain',
        icon: <LayoutTemplate size={15} />,
        action: () => setRoute({ page: 'templates' }),
      },
      {
        id: 'cmd-new-doc',
        label: 'Criar novo documento',
        subtitle: 'Ação rápida',
        icon: <Plus size={15} />,
        action: () => createDocument(null, 'New document'),
      },
      {
        id: 'cmd-theme',
        label: theme === 'dark' ? 'Mudar para tema Claro' : 'Mudar para tema Escuro',
        subtitle: 'Aparência',
        icon: theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        action: () => toggleTheme(),
      },
      {
        id: 'cmd-home',
        label: 'Ir para Home',
        subtitle: 'Navegação',
        icon: <Home size={15} />,
        action: () => setRoute({ page: 'home' }),
      },
      {
        id: 'cmd-inbox',
        label: 'Ir para Inbox',
        subtitle: 'Navegação',
        icon: <Inbox size={15} />,
        action: () => setRoute({ page: 'inbox' }),
      },
      {
        id: 'cmd-trash',
        label: 'Abrir Lixeira (Trash)',
        subtitle: 'Restaurar itens apagados',
        icon: <Trash2 size={15} />,
        action: () => setRoute({ page: 'trash' }),
      },
    ];

    if (!q) {
      for (const doc of documents) {
        if (doc.deletedAt) continue;
        if (isItemLockedAndSealed(doc, spaces, isVaultUnlocked)) continue;
        list.push({
          id: `doc-${doc.id}`,
          label: doc.title || 'Untitled',
          subtitle: doc.isPrivate ? 'Private Document' : 'Document',
          icon: <span className="text-sm">{doc.icon || '📄'}</span>,
          action: () => setRoute({ page: 'document', id: doc.id }),
        });
      }

      for (const wb of whiteboards) {
        list.push({
          id: `wb-${wb.id}`,
          label: wb.name,
          subtitle: 'Whiteboard Canvas',
          icon: <Palette size={15} className="text-amber-500" />,
          action: () => setRoute({ page: 'whiteboard', id: wb.id }),
        });
      }

      for (const view of views) {
        const Icon = view.type === 'board' ? Kanban : view.type === 'list' ? List : Table2;
        list.push({
          id: `view-${view.id}`,
          label: view.name,
          subtitle: `${view.type.toUpperCase()} View`,
          icon: <Icon size={15} />,
          action: () => setRoute({ page: 'view', id: view.id }),
        });
      }

      for (const db of databases) {
        list.push({
          id: `db-${db.id}`,
          label: db.name,
          subtitle: 'Database (Fields, Relations, Automations)',
          icon: <DbIcon size={15} style={{ color: db.color }} />,
          action: () => setRoute({ page: 'database', id: db.id, tab: 'fields' }),
        });
      }

      for (const ent of entities) {
        if (ent.deletedAt) continue;
        const db = databases.find((d) => d.id === ent.databaseId);
        list.push({
          id: `ent-${ent.id}`,
          label: ent.name,
          subtitle: db ? db.name : 'Entity',
          icon: <FileText size={15} style={{ color: db?.color }} />,
          action: () => setRoute({ page: 'entity', id: ent.id }),
        });
      }

      list.push(...actions);
      return list.slice(0, 15);
    }

    const snap = assembleWorkspaceSnapshot();
    if (!snap) return [];

    // Full-text ranked search via MiniSearch (title boost + body snippets)
    const hits = searchWorkspace(snap, q, 15);
    const docsById = new Map(documents.map((d) => [d.id, d]));
    const wbsById = new Map(whiteboards.map((w) => [w.id, w]));
    const viewsById = new Map(views.map((v) => [v.id, v]));
    const dbsById = new Map(databases.map((d) => [d.id, d]));
    const entsById = new Map(entities.map((e) => [e.id, e]));

    for (const hit of hits) {
      if (hit.kind === 'document') {
        const doc = docsById.get(hit.itemId);
        if (!doc || doc.deletedAt) continue;
        list.push({
          id: `doc-${doc.id}`,
          label: doc.title || 'Untitled',
          subtitle: doc.isPrivate ? 'Private Document' : 'Document',
          snippet: hit.snippet,
          icon: <span className="text-sm">{doc.icon || '📄'}</span>,
          action: () => setRoute({ page: 'document', id: doc.id }),
        });
      } else if (hit.kind === 'entity') {
        const ent = entsById.get(hit.itemId);
        if (!ent || ent.deletedAt) continue;
        const db = dbsById.get(ent.databaseId);
        list.push({
          id: `ent-${ent.id}`,
          label: ent.name,
          subtitle: db ? db.name : 'Entity',
          snippet: hit.snippet,
          icon: <FileText size={15} style={{ color: db?.color }} />,
          action: () => setRoute({ page: 'entity', id: ent.id }),
        });
      } else if (hit.kind === 'whiteboard') {
        const wb = wbsById.get(hit.itemId);
        if (!wb) continue;
        list.push({
          id: `wb-${wb.id}`,
          label: wb.name,
          subtitle: 'Whiteboard Canvas',
          snippet: hit.snippet,
          icon: <Palette size={15} className="text-amber-500" />,
          action: () => setRoute({ page: 'whiteboard', id: wb.id }),
        });
      } else if (hit.kind === 'view') {
        const view = viewsById.get(hit.itemId);
        if (!view) continue;
        const Icon = view.type === 'board' ? Kanban : view.type === 'list' ? List : Table2;
        list.push({
          id: `view-${view.id}`,
          label: view.name,
          subtitle: `${view.type.toUpperCase()} View`,
          icon: <Icon size={15} />,
          action: () => setRoute({ page: 'view', id: view.id }),
        });
      } else if (hit.kind === 'database') {
        const db = dbsById.get(hit.itemId);
        if (!db) continue;
        list.push({
          id: `db-${db.id}`,
          label: db.name,
          subtitle: 'Database (Fields, Relations, Automations)',
          icon: <DbIcon size={15} style={{ color: db.color }} />,
          action: () => setRoute({ page: 'database', id: db.id, tab: 'fields' }),
        });
      }
    }

    for (const act of actions) {
      if (
        act.label.toLowerCase().includes(qLower) ||
        act.subtitle.toLowerCase().includes(qLower)
      ) {
        list.push(act);
      }
    }

    return list.slice(0, 15);
  }, [
    initialized,
    documents,
    whiteboards,
    views,
    databases,
    entities,
    theme,
    query,
    setRoute,
    createDocument,
    openOrCreateDailyNote,
    exportObsidianVault,
    toggleTheme,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSearchOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (results.length ? (i + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[selectedIndex]) {
        e.preventDefault();
        results[selectedIndex].action();
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [results, selectedIndex, setSearchOpen]);

  if (!initialized) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/45 backdrop-blur-[2px]"
      onMouseDown={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border overflow-hidden"
        style={{
          background: 'var(--toolbar-bg)',
          borderColor: 'var(--toolbar-border)',
          boxShadow: 'var(--shadow-float)',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-3 px-4 py-3 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search size={17} className="text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Buscar documentos, views, whiteboards, entidades ou comandos..."
            autoFocus
            className="flex-1 bg-transparent text-[14.5px] outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <kbd className="text-[11px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] font-mono">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[var(--text-muted)]">
              Nenhum resultado encontrado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.id}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => {
                  item.action();
                  setSearchOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                  idx === selectedIndex
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="flex items-start gap-3 min-w-0 flex-1">
                  <span className="w-6 flex justify-center text-[var(--text-secondary)] pt-0.5 shrink-0">
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium truncate">{item.label}</span>
                    {item.snippet && (
                      <span className="block text-[11.5px] text-[var(--text-muted)] truncate mt-0.5">
                        {item.snippet}
                      </span>
                    )}
                  </span>
                </span>
                <span className="text-[11.5px] text-[var(--text-muted)] shrink-0">
                  {item.subtitle}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
