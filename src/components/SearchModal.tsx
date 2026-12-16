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
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { searchWorkspace, syncWorkspaceSearchIndex } from '../utils/searchIndex';

interface SearchResult {
  id: string;
  label: string;
  subtitle: string;
  snippet?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const SearchModal: React.FC = () => {
  const {
    state,
    searchOpen,
    setSearchOpen,
    setRoute,
    createDocument,
    openOrCreateDailyNote,
    exportObsidianVault,
    toggleTheme,
  } = useWorkspace();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setSelectedIndex(0);
      if (state) {
        syncWorkspaceSearchIndex(state);
      }
    }
  }, [searchOpen, state]);

  const results: SearchResult[] = useMemo(() => {
    if (!state) return [];
    const q = query.trim();
    const qLower = q.toLowerCase();
    const list: SearchResult[] = [];

    const actions: SearchResult[] = [
      {
        id: 'cmd-daily',
        label: 'Abrir Nota Diária de Hoje',
        subtitle: 'Obsidian Daily Note',
        icon: <CalendarCheck size={15} />,
        action: () => openOrCreateDailyNote(),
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
        label: state.theme === 'dark' ? 'Mudar para tema Claro' : 'Mudar para tema Escuro',
        subtitle: 'Aparência',
        icon: state.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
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
      for (const doc of state.documents) {
        if (doc.deletedAt) continue;
        list.push({
          id: `doc-${doc.id}`,
          label: doc.title || 'Untitled',
          subtitle: doc.isPrivate ? 'Private Document' : 'Document',
          icon: <span className="text-sm">{doc.icon || '📄'}</span>,
          action: () => setRoute({ page: 'document', id: doc.id }),
        });
      }

      for (const wb of state.whiteboards) {
        list.push({
          id: `wb-${wb.id}`,
          label: wb.name,
          subtitle: 'Whiteboard Canvas',
          icon: <Palette size={15} className="text-amber-500" />,
          action: () => setRoute({ page: 'whiteboard', id: wb.id }),
        });
      }

      for (const view of state.views) {
        const Icon = view.type === 'board' ? Kanban : view.type === 'list' ? List : Table2;
        list.push({
          id: `view-${view.id}`,
          label: view.name,
          subtitle: `${view.type.toUpperCase()} View`,
          icon: <Icon size={15} />,
          action: () => setRoute({ page: 'view', id: view.id }),
        });
      }

      for (const db of state.databases) {
        list.push({
          id: `db-${db.id}`,
          label: db.name,
          subtitle: 'Database (Fields, Relations, Automations)',
          icon: <DbIcon size={15} style={{ color: db.color }} />,
          action: () => setRoute({ page: 'database', id: db.id, tab: 'fields' }),
        });
      }

      for (const ent of state.entities) {
        if (ent.deletedAt) continue;
        const db = state.databases.find((d) => d.id === ent.databaseId);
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

    // Full-text ranked search via MiniSearch (title boost + body snippets)
    const hits = searchWorkspace(state, q, 15);
    const docsById = new Map(state.documents.map((d) => [d.id, d]));
    const wbsById = new Map(state.whiteboards.map((w) => [w.id, w]));
    const viewsById = new Map(state.views.map((v) => [v.id, v]));
    const dbsById = new Map(state.databases.map((d) => [d.id, d]));
    const entsById = new Map(state.entities.map((e) => [e.id, e]));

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
  }, [state, query, setRoute, createDocument, openOrCreateDailyNote, exportObsidianVault, toggleTheme]);

  useEffect(() => {
    if (!searchOpen) return;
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
  }, [searchOpen, results, selectedIndex, setSearchOpen]);

  if (!searchOpen || !state) return null;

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
