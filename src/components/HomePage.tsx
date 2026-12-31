import React, { useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  Database as DbIcon,
  FileText,
  Folder,
  FolderInput,
  Kanban,
  List,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Settings2,
  Star,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { useRouteScrollRestoration } from '../core/navigation/routeViewState';
import { useDialog } from '../store/DialogContext';
import { formatRelativeDate, uid } from '../utils/id';
import { DatabaseChart } from './database/DatabaseChart';
import { EmptyState, PageSkeleton } from './StateFeedback';
import { PwaInstallBanner } from './ui/PwaInstallBanner';
import { MobileBottomSheet } from './MobileBottomSheet';
import {
  DatabaseChartMetric,
  DatabaseChartType,
  HomeChartWidgetConfig,
  ViewType,
} from '../types/workspace';

function viewTypeLabelPt(type: ViewType): string {
  switch (type) {
    case 'board':
      return 'Quadro';
    case 'list':
      return 'Lista';
    case 'calendar':
      return 'Calendário';
    case 'timeline':
      return 'Linha do tempo';
    case 'gallery':
      return 'Galeria';
    case 'feed':
      return 'Feed';
    case 'form':
      return 'Formulário';
    default:
      return 'Tabela';
  }
}

export const HomePage: React.FC = () => {
  const {
    state,
    setRoute,
    setSearchOpen,
    createDocument,
    exportObsidianVault,
    importObsidianVault,
  } = useWorkspace();
  const { showAlert } = useDialog();
  const updateSettings = useWorkspaceSyncStore((s) => s.updateSettings);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const [vaultSheetOpen, setVaultSheetOpen] = useState(false);
  const [editingChartId, setEditingChartId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useRouteScrollRestoration(scrollRef, '#/home');

  if (!state) return <PageSkeleton variant="home" message="Carregando início..." />;

  const homeCharts: HomeChartWidgetConfig[] = state.settings?.homeConfig?.charts ?? [];

  const saveHomeCharts = (nextCharts: HomeChartWidgetConfig[]) => {
    updateSettings({
      homeConfig: {
        ...state.settings?.homeConfig,
        showChartsWidget: true,
        charts: nextCharts,
      },
    });
  };

  const handleAddHomeChart = () => {
    const firstDb = state.databases[0];
    if (!firstDb) return;
    const firstSelect = firstDb.fields.find((f) => f.type === 'select');
    const created: HomeChartWidgetConfig = {
      id: uid('hchart'),
      databaseId: firstDb.id,
      chartType: 'bar',
      groupByPropertyId: firstSelect?.id ?? 'none',
      metric: 'count',
      title: `${firstDb.name}`,
    };
    saveHomeCharts([...homeCharts, created]);
    setEditingChartId(created.id);
  };

  const handleUpdateHomeChart = (id: string, patch: Partial<HomeChartWidgetConfig>) => {
    saveHomeCharts(homeCharts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleRemoveHomeChart = (id: string) => {
    saveHomeCharts(homeCharts.filter((c) => c.id !== id));
    if (editingChartId === id) setEditingChartId(null);
  };

  const handleImportZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await importObsidianVault(file);
    e.target.value = '';
    setVaultSheetOpen(false);
    await showAlert({
      title:
        res.documents + res.whiteboards > 0
          ? 'Cofre Obsidian importado'
          : 'Nenhum arquivo encontrado',
      message:
        res.documents + res.whiteboards > 0
          ? `${res.documents} notas, ${res.whiteboards} quadros e ${res.spaces} espaços foram adicionados ao seu workspace.`
          : 'Nenhum arquivo .md ou .canvas foi encontrado no arquivo .zip.',
      variant: res.documents + res.whiteboards > 0 ? 'success' : 'error',
    });
  };

  const handleImportFolder = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const res = await importObsidianVault(files);
    e.target.value = '';
    setVaultSheetOpen(false);
    await showAlert({
      title:
        res.documents + res.whiteboards > 0
          ? 'Pasta importada'
          : 'Nenhum arquivo encontrado',
      message:
        res.documents + res.whiteboards > 0
          ? `${res.documents} notas, ${res.whiteboards} quadros e ${res.spaces} espaços foram adicionados ao seu workspace.`
          : 'Nenhum arquivo .md ou .canvas foi encontrado na pasta selecionada.',
      variant: res.documents + res.whiteboards > 0 ? 'success' : 'error',
    });
  };

  const activeDocCount = state.documents.filter((d) => !d.deletedAt).length;
  const activeEntityCount = state.entities.filter((e) => !e.deletedAt).length;

  const recentDocs = [...state.documents]
    .filter((d) => !d.deletedAt && !isItemLockedAndSealed(d, state.spaces, isVaultUnlocked))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const recentEntities = [...state.entities]
    .filter((e) => !e.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const handleCreateQuickNote = () => {
    const targetSpace = state.spaces.find(
      (s) => !s.isTutorial && !isItemLockedAndSealed(s, state.spaces, isVaultUnlocked)
    );
    const created = createDocument(targetSpace?.id ?? null, 'Sem título');
    setRoute({ page: 'document', id: created.id });
  };

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto bg-[var(--bg-canvas)] safe-area-x py-6 md:py-8 pb-24 md:pb-10"
    >
      <div className="max-w-[var(--ds-container-page)] mx-auto space-y-6 md:space-y-8">
        {/* Header with 1 clear primary action + secondary actions tucked away */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 className="ds-h1 text-[var(--text-primary)] break-words">
              Bem-vindo ao {state.workspaceName}
            </h1>
            <p className="text-[0.875rem] text-[var(--text-secondary)]">
              {state.spaces.length} espaços · {activeDocCount} notas · {state.databases.length} bases ·{' '}
              {activeEntityCount} registros
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCreateQuickNote}
              className="flex-1 md:flex-none min-h-[48px] px-4 rounded-[var(--ds-radius-control)] text-[0.9375rem] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-foreground, #ffffff)',
              }}
            >
              <Plus size={18} />
              <span>Nova nota</span>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buscar no workspace"
              className="hidden md:inline-flex min-h-[48px] items-center gap-2 px-4 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <Search size={18} />
              <span>Buscar</span>
              <kbd className="text-[0.75rem] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-mono">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setVaultSheetOpen(true)}
              aria-label="Mais ações do início"
              title="Importar ou exportar"
              className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] border flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <MoreHorizontal size={20} />
            </button>
          </div>
        </div>

        {/* Discreet, dismissible PWA Install Banner (Android/Desktop & iOS Safari) */}
        <PwaInstallBanner />

        {/* Hidden file inputs for Obsidian import */}
        <input
          ref={zipInputRef}
          type="file"
          accept=".zip,application/zip"
          onChange={handleImportZip}
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          onChange={handleImportFolder}
          className="hidden"
        />

        {/* Favorites */}
        {state.favorites.length > 0 && (
          <section className="space-y-3" aria-label="Favoritos">
            <h2 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
              <Star size={14} className="text-amber-500 fill-amber-500" />
              Favoritos
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {state.favorites.map((fav) => {
                if (fav.kind === 'document') {
                  const doc = state.documents.find((d) => d.id === fav.id && !d.deletedAt);
                  if (!doc) return null;
                  return (
                    <button
                      key={`doc-${doc.id}`}
                      type="button"
                      onClick={() => setRoute({ page: 'document', id: doc.id })}
                      className="zurea-card min-h-[64px] flex items-center gap-3 p-4 rounded-[var(--ds-radius-card)] border text-left hover:border-[var(--accent)] transition-colors cursor-pointer min-w-0"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <span
                        className="w-10 h-10 rounded-[var(--ds-radius-control)] flex items-center justify-center shrink-0 text-lg"
                        style={{ background: 'var(--bg-subtle)' }}
                      >
                        {doc.icon || <FileText size={18} className="text-[var(--text-secondary)]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-[0.9375rem] text-[var(--text-primary)] truncate">
                          {doc.title || 'Sem título'}
                        </div>
                        <div className="text-[0.75rem] text-[var(--text-muted)]">Nota</div>
                      </div>
                    </button>
                  );
                }
                if (fav.kind === 'view') {
                  const v = state.views.find((x) => x.id === fav.id);
                  if (!v) return null;
                  const Icon = v.type === 'board' ? Kanban : v.type === 'list' ? List : Table2;
                  return (
                    <button
                      key={`view-${v.id}`}
                      type="button"
                      onClick={() => setRoute({ page: 'view', id: v.id })}
                      className="zurea-card min-h-[64px] flex items-center gap-3 p-4 rounded-[var(--ds-radius-card)] border text-left hover:border-[var(--accent)] transition-colors cursor-pointer min-w-0"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <span
                        className="w-10 h-10 rounded-[var(--ds-radius-control)] flex items-center justify-center shrink-0"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <Icon size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-[0.9375rem] text-[var(--text-primary)] truncate">
                          {v.name}
                        </div>
                        <div className="text-[0.75rem] text-[var(--text-muted)]">
                          {viewTypeLabelPt(v.type)}
                        </div>
                      </div>
                    </button>
                  );
                }
                if (fav.kind === 'entity') {
                  const e = state.entities.find((x) => x.id === fav.id && !x.deletedAt);
                  if (!e) return null;
                  return (
                    <button
                      key={`ent-${e.id}`}
                      type="button"
                      onClick={() => setRoute({ page: 'entity', id: e.id })}
                      className="zurea-card min-h-[64px] flex items-center gap-3 p-4 rounded-[var(--ds-radius-card)] border text-left hover:border-[var(--accent)] transition-colors cursor-pointer min-w-0"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <span
                        className="w-10 h-10 rounded-[var(--ds-radius-control)] flex items-center justify-center shrink-0"
                        style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                      >
                        <FileText size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-[0.9375rem] text-[var(--text-primary)] truncate">
                          {e.name}
                        </div>
                        <div className="text-[0.75rem] text-[var(--text-muted)]">Registro</div>
                      </div>
                    </button>
                  );
                }
                return null;
              })}
            </div>
          </section>
        )}

        {/* Recent Documents & Entities (2 balanced columns on tablet/desktop) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="space-y-3 min-w-0" aria-label="Notas recentes">
            <h2 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
              <Clock size={14} />
              Notas recentes
            </h2>
            {recentDocs.length === 0 ? (
              <EmptyState
                title="Nenhuma nota ainda"
                description="Crie sua primeira nota para começar a organizar suas ideias."
                actionLabel="Criar primeira nota"
                onAction={handleCreateQuickNote}
              />
            ) : (
              <div
                className="zurea-card rounded-[var(--ds-radius-card)] border divide-y overflow-hidden"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                {recentDocs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setRoute({ page: 'document', id: doc.id })}
                    className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="shrink-0 text-base">
                        {doc.icon || <FileText size={16} className="text-[var(--text-muted)]" />}
                      </span>
                      <span className="text-[0.9375rem] font-medium text-[var(--text-primary)] truncate">
                        {doc.title || 'Sem título'}
                      </span>
                    </span>
                    <span className="text-[0.75rem] text-[var(--text-muted)] shrink-0">
                      {formatRelativeDate(doc.updatedAt)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 min-w-0" aria-label="Registros recentes">
            <h2 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
              <DbIcon size={14} />
              Registros recentes
            </h2>
            {recentEntities.length === 0 ? (
              <EmptyState
                title="Nenhum registro recente"
                description="Os itens adicionados às suas bases de dados aparecerão aqui."
              />
            ) : (
              <div
                className="zurea-card rounded-[var(--ds-radius-card)] border divide-y overflow-hidden"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                {recentEntities.map((ent) => {
                  const db = state.databases.find((d) => d.id === ent.databaseId);
                  return (
                    <button
                      key={ent.id}
                      type="button"
                      onClick={() => setRoute({ page: 'entity', id: ent.id })}
                      className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: db?.color ?? 'var(--accent)' }}
                        />
                        <span className="text-[0.9375rem] font-medium text-[var(--text-primary)] truncate">
                          {ent.name}
                        </span>
                      </span>
                      <span className="text-[0.75rem] text-[var(--text-muted)] shrink-0 truncate max-w-[120px]">
                        {db?.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Spaces Grid */}
        <section className="space-y-3" aria-label="Espaços">
          <h2 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
            <Folder size={14} />
            Espaços
          </h2>
          {state.spaces.length === 0 ? (
            <EmptyState
              title="Nenhum espaço criado"
              description="Abra o menu lateral para organizar suas notas e bases em espaços."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {state.spaces.map((sp) => {
                const dbs = state.databases.filter((d) => d.spaceId === sp.id);
                const docs = state.documents.filter(
                  (d) =>
                    d.spaceId === sp.id &&
                    !d.deletedAt &&
                    !isItemLockedAndSealed(d, state.spaces, isVaultUnlocked)
                );
                const views = state.views.filter((v) => v.spaceId === sp.id);
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setRoute({ page: 'space', id: sp.id, parentDocId: null })}
                    className="zurea-card min-h-[76px] p-4 rounded-[var(--ds-radius-card)] border text-left hover:border-[var(--accent)] transition-colors cursor-pointer space-y-2 min-w-0"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg shrink-0">{sp.icon || '📁'}</span>
                      <span className="font-semibold text-[0.9375rem] text-[var(--text-primary)] truncate">
                        {sp.name}
                      </span>
                    </div>
                    <div className="text-[0.75rem] text-[var(--text-muted)]">
                      {docs.length} {docs.length === 1 ? 'nota' : 'notas'} · {dbs.length}{' '}
                      {dbs.length === 1 ? 'base' : 'bases'} · {views.length}{' '}
                      {views.length === 1 ? 'visão' : 'visões'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Database Charts Widget */}
        {state.databases.length > 0 && (
          <section className="space-y-3" aria-label="Gráficos de bases">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
                <BarChart3 size={14} style={{ color: 'var(--accent)' }} />
                Gráficos de bases
              </h2>
              <button
                type="button"
                onClick={handleAddHomeChart}
                className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <Plus size={16} />
                <span>Adicionar gráfico</span>
              </button>
            </div>

            {homeCharts.length === 0 ? (
              <div
                className="rounded-[var(--ds-radius-card)] border border-dashed p-6 text-center text-[0.875rem] text-[var(--text-muted)]"
                style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-subtle)' }}
              >
                Fixe gráficos ao vivo (Barras, Linha, Rosca ou Progresso) alimentados pelas suas bases de dados.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {homeCharts.map((chart) => {
                  const isEditing = editingChartId === chart.id;
                  const chartDb = state.databases.find((d) => d.id === chart.databaseId);
                  const numericFields = (chartDb?.fields ?? []).filter(
                    (f) => f.type === 'number' || f.type === 'rollup' || f.type === 'formula'
                  );
                  const checkFields = (chartDb?.fields ?? []).filter(
                    (f) => f.type === 'checkbox' || f.type === 'select'
                  );
                  return (
                    <div key={chart.id} className="space-y-2 min-w-0">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingChartId(isEditing ? null : chart.id)}
                          aria-label="Configurar gráfico"
                          className="min-h-[48px] min-w-[48px] px-3 rounded-[var(--ds-radius-control)] border inline-flex items-center justify-center gap-1.5 text-[0.875rem] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        >
                          <Settings2 size={16} />
                          <span>Configurar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveHomeChart(chart.id)}
                          aria-label="Remover gráfico"
                          className="min-h-[48px] min-w-[48px] rounded-[var(--ds-radius-control)] border inline-flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <DatabaseChart config={chart} compact />

                      {isEditing && (
                        <div
                          className="p-4 rounded-[var(--ds-radius-card)] border space-y-3"
                          style={{
                            background: 'var(--bg-elevated)',
                            borderColor: 'var(--border-strong)',
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[0.875rem] font-semibold text-[var(--text-primary)]">
                              Configurar gráfico
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingChartId(null)}
                              aria-label="Fechar configuração"
                              className="min-w-[44px] min-h-[44px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                            >
                              <X size={18} />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              value={chart.title || ''}
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, { title: e.target.value })
                              }
                              placeholder="Título do gráfico"
                              aria-label="Título do gráfico"
                              className="min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-strong)' }}
                            />
                            <select
                              value={chart.databaseId}
                              aria-label="Base de dados"
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  databaseId: e.target.value,
                                  groupByPropertyId: 'none',
                                  valuePropertyId: undefined,
                                })
                              }
                              className="min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              {state.databases.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={chart.chartType}
                              aria-label="Tipo de gráfico"
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  chartType: e.target.value as DatabaseChartType,
                                })
                              }
                              className="min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              <option value="bar">Barras</option>
                              <option value="line">Linha</option>
                              <option value="donut">Rosca</option>
                              <option value="progress">Progresso</option>
                            </select>
                            <select
                              value={chart.groupByPropertyId}
                              aria-label="Agrupar por"
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  groupByPropertyId: e.target.value,
                                })
                              }
                              className="min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              <option value="none">Sem agrupamento</option>
                              {(chartDb?.fields ?? []).map((f) => (
                                <option key={f.id} value={f.id}>
                                  Agrupar: {f.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={chart.metric}
                              aria-label="Métrica"
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  metric: e.target.value as DatabaseChartMetric,
                                })
                              }
                              className="min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              <option value="count">Contagem</option>
                              <option value="sum">Soma</option>
                              <option value="avg">Média</option>
                              <option value="percent_checked">% Concluídos</option>
                            </select>
                            {(chart.metric === 'sum' || chart.metric === 'avg') && (
                              <select
                                value={chart.valuePropertyId || ''}
                                aria-label="Campo numérico"
                                onChange={(e) =>
                                  handleUpdateHomeChart(chart.id, {
                                    valuePropertyId: e.target.value || undefined,
                                  })
                                }
                                className="min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                                style={{ borderColor: 'var(--border-strong)' }}
                              >
                                <option value="">Campo: Automático</option>
                                {numericFields.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            {chart.metric === 'percent_checked' && (
                              <select
                                value={chart.valuePropertyId || ''}
                                aria-label="Campo de conclusão"
                                onChange={(e) =>
                                  handleUpdateHomeChart(chart.id, {
                                    valuePropertyId: e.target.value || undefined,
                                  })
                                }
                                className="min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                                style={{ borderColor: 'var(--border-strong)' }}
                              >
                                <option value="">Conclusão: Automático</option>
                                {checkFields.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Secondary Actions Bottom Sheet (Import / Export Obsidian Vault) */}
      <MobileBottomSheet
        open={vaultSheetOpen}
        onClose={() => setVaultSheetOpen(false)}
        title="Portabilidade de dados"
        subtitle="Importe ou exporte suas notas em Markdown"
      >
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => zipInputRef.current?.click()}
            className="w-full min-h-[52px] flex items-center gap-3 px-4 py-3 rounded-[var(--ds-radius-control)] text-left hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
          >
            <FolderInput size={18} style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <div className="text-[0.9375rem] font-medium text-[var(--text-primary)]">
                Importar cofre (.zip)
              </div>
              <div className="text-[0.75rem] text-[var(--text-muted)]">
                Arquivos .md e .canvas compatíveis com Obsidian
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="w-full min-h-[52px] flex items-center gap-3 px-4 py-3 rounded-[var(--ds-radius-control)] text-left hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
          >
            <Folder size={18} style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <div className="text-[0.9375rem] font-medium text-[var(--text-primary)]">
                Importar pasta de notas
              </div>
              <div className="text-[0.75rem] text-[var(--text-muted)]">
                Selecione uma pasta local com notas Markdown
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setVaultSheetOpen(false);
              void exportObsidianVault();
            }}
            className="w-full min-h-[52px] flex items-center gap-3 px-4 py-3 rounded-[var(--ds-radius-control)] text-left hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
          >
            <Package size={18} style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <div className="text-[0.9375rem] font-medium text-[var(--text-primary)]">
                Exportar workspace (.zip)
              </div>
              <div className="text-[0.75rem] text-[var(--text-muted)]">
                Baixe todas as suas notas e quadros em formato aberto
              </div>
            </div>
          </button>
        </div>
      </MobileBottomSheet>
    </div>
  );
};
