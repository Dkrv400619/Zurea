import React, { useRef, useState } from 'react';
import {
  FileText,
  Database as DbIcon,
  Kanban,
  Table2,
  List,
  Star,
  Plus,
  Search,
  Clock,
  Package,
  FolderInput,
  BarChart3,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { useDialog } from '../store/DialogContext';
import { formatRelativeDate, uid } from '../utils/id';
import { DatabaseChart } from './database/DatabaseChart';
import {
  DatabaseChartMetric,
  DatabaseChartType,
  HomeChartWidgetConfig,
} from '../types/workspace';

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
  const [vaultMenuOpen, setVaultMenuOpen] = useState(false);
  const [editingChartId, setEditingChartId] = useState<string | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  if (!state) return null;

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
    setVaultMenuOpen(false);
    await showAlert({
      title: res.documents + res.whiteboards > 0 ? 'Vault Obsidian importado!' : 'Nenhum arquivo encontrado',
      message:
        res.documents + res.whiteboards > 0
          ? `${res.documents} notas, ${res.whiteboards} canvas e ${res.spaces} novos Spaces foram adicionados ao seu workspace.`
          : 'Nenhum arquivo .md ou .canvas foi encontrado no arquivo .zip.',
      variant: res.documents + res.whiteboards > 0 ? 'success' : 'error',
    });
  };

  const handleImportFolder = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const res = await importObsidianVault(files);
    e.target.value = '';
    setVaultMenuOpen(false);
    await showAlert({
      title: res.documents + res.whiteboards > 0 ? 'Pasta do Obsidian importada!' : 'Nenhum arquivo encontrado',
      message:
        res.documents + res.whiteboards > 0
          ? `${res.documents} notas, ${res.whiteboards} canvas e ${res.spaces} novos Spaces foram adicionados ao seu workspace.`
          : 'Nenhum arquivo .md ou .canvas foi encontrado na pasta selecionada.',
      variant: res.documents + res.whiteboards > 0 ? 'success' : 'error',
    });
  };

  const recentDocs = [...state.documents]
    .filter((d) => !d.deletedAt && !isItemLockedAndSealed(d, state.spaces, isVaultUnlocked))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const recentEntities = [...state.entities]
    .filter((e) => !e.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const viewTypeLabel = (type: string): string => {
    switch (type) {
      case 'board':
        return 'Quadro';
      case 'list':
        return 'Lista';
      case 'calendar':
        return 'Calendário';
      case 'timeline':
        return 'Linha do Tempo';
      default:
        return 'Tabela';
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)] px-4 sm:px-8 py-5 sm:py-8 pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0">
            <h1
              className="font-bold tracking-tight text-[var(--text-primary)] leading-tight"
              style={{ fontSize: 'var(--heading-page, clamp(1.25rem, 4vw, 1.75rem))' }}
            >
              {state.workspaceName}
            </h1>
            <p className="text-[0.875rem] text-[var(--text-secondary)] mt-1">
              {state.spaces.length} espaços · {state.documents.filter((d) => !d.deletedAt).length} notas
              <span className="hidden sm:inline">
                {' '}· {state.databases.length} bases · {state.entities.filter((e) => !e.deletedAt).length} registros
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-[0.875rem] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Search size={15} />
              <span>Buscar</span>
              <kbd className="text-[0.75rem] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-mono">
                Ctrl K
              </kbd>
            </button>
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setVaultMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[0.875rem] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <FolderInput size={15} className="text-purple-500" />
                <span>Importar Obsidian</span>
              </button>
              {vaultMenuOpen && (
                <div
                  className="absolute right-0 top-11 z-30 w-56 p-1.5 rounded-xl border space-y-0.5"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => zipInputRef.current?.click()}
                    className="w-full text-left px-3 py-2 rounded-lg text-[0.875rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Importar Vault (.zip)
                  </button>
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="w-full text-left px-3 py-2 rounded-lg text-[0.875rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Importar Pasta do Vault
                  </button>
                </div>
              )}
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
            </div>
            <button
              type="button"
              onClick={() => exportObsidianVault()}
              title="Exportar workspace inteiro como Vault do Obsidian (.zip com .md + .canvas)"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[0.875rem] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Package size={15} className="text-purple-500" />
              <span>Exportar Vault</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const doc = createDocument(state.spaces[0]?.id ?? null, 'Sem título');
                setRoute({ page: 'document', id: doc.id });
              }}
              className="w-full sm:w-auto min-h-[48px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-[0.9375rem] sm:text-[0.875rem] font-semibold cursor-pointer whitespace-nowrap"
              style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
            >
              <Plus size={16} />
              <span>Nova Nota</span>
            </button>
          </div>
        </div>

        {/* Favorites */}
        {state.favorites.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Star size={13} className="text-amber-500 fill-amber-500" />
              Favoritos
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {state.favorites.map((fav) => {
                if (fav.kind === 'document') {
                  const doc = state.documents.find((d) => d.id === fav.id);
                  if (!doc) return null;
                  return (
                    <button
                      key={`doc-${doc.id}`}
                      onClick={() => setRoute({ page: 'document', id: doc.id })}
                      className="zurea-card flex items-center gap-3 p-3 sm:p-3.5 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="text-xl">{doc.icon || '📄'}</span>
                      <div className="min-w-0">
                        <div className="font-medium text-[0.9375rem] text-[var(--text-primary)] truncate">
                          {doc.title}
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
                      onClick={() => setRoute({ page: 'view', id: v.id })}
                      className="flex items-center gap-3 p-3.5 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="p-2 rounded-lg bg-[var(--bg-subtle)] text-[var(--accent)]">
                        <Icon size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-[0.9375rem] text-[var(--text-primary)] truncate">
                          {v.name}
                        </div>
                        <div className="text-[0.75rem] text-[var(--text-muted)]">
                          {viewTypeLabel(v.type)}
                        </div>
                      </div>
                    </button>
                  );
                }
                if (fav.kind === 'entity') {
                  const e = state.entities.find((x) => x.id === fav.id);
                  if (!e) return null;
                  return (
                    <button
                      key={`ent-${e.id}`}
                      onClick={() => setRoute({ page: 'entity', id: e.id })}
                      className="flex items-center gap-3 p-3.5 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="p-2 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        <FileText size={16} />
                      </span>
                      <div className="min-w-0">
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

        {/* Recent Documents & Entities */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Clock size={13} />
              Documentos Recentes
            </h2>
            <div
              className="zurea-card rounded-xl border divide-y"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              {recentDocs.length === 0 ? (
                <div className="p-4 text-[0.875rem] text-[var(--text-muted)] text-center">
                  Nenhuma nota recente ainda.
                </div>
              ) : recentDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setRoute({ page: 'document', id: doc.id })}
                  className="w-full min-h-[48px] flex items-center justify-between px-4 py-2.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{doc.icon || '📄'}</span>
                    <span className="text-[0.9375rem] sm:text-[0.875rem] font-medium text-[var(--text-primary)] truncate">
                      {doc.title || 'Sem título'}
                    </span>
                  </span>
                  <span className="text-[0.75rem] text-[var(--text-muted)] shrink-0 ml-2">
                    {formatRelativeDate(doc.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <DbIcon size={13} />
              Registros Recentes
            </h2>
            <div
              className="rounded-xl border divide-y"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              {recentEntities.length === 0 ? (
                <div className="p-4 text-[0.875rem] text-[var(--text-muted)] text-center">
                  Nenhum registro recente.
                </div>
              ) : recentEntities.map((ent) => {
                const db = state.databases.find((d) => d.id === ent.databaseId);
                return (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => setRoute({ page: 'entity', id: ent.id })}
                    className="w-full min-h-[48px] flex items-center justify-between px-4 py-2.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ background: db?.color ?? '#94A3B8' }}
                      />
                      <span className="text-[0.9375rem] sm:text-[0.875rem] font-medium text-[var(--text-primary)] truncate">
                        {ent.name}
                      </span>
                    </span>
                    <span className="text-[0.75rem] text-[var(--text-muted)] shrink-0 ml-2">
                      {db?.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Gráficos de Bases Widget (Configurable in settings.homeConfig) */}
        {state.databases.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <BarChart3 size={13} style={{ color: 'var(--accent)' }} />
                Gráficos de Bases
              </h2>
              <button
                type="button"
                onClick={handleAddHomeChart}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <Plus size={13} />
                Adicionar gráfico
              </button>
            </div>

            {homeCharts.length === 0 ? (
              <div
                className="rounded-xl border border-dashed p-5 text-center text-[12.5px] text-[var(--text-muted)]"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
              >
                Fixe mini gráficos ao vivo (Barras, Linha, Rosca ou Progresso) alimentados pelas suas Bases de Dados.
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
                    <div key={chart.id} className="group/hchart relative space-y-2">
                      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover/hchart:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => setEditingChartId(isEditing ? null : chart.id)}
                          title="Configurar gráfico"
                          className="p-1.5 rounded-lg border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--border-subtle)' }}
                        >
                          <Settings2 size={12.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveHomeChart(chart.id)}
                          title="Remover da Home"
                          className="p-1.5 rounded-lg border text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                          style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--border-subtle)' }}
                        >
                          <Trash2 size={12.5} />
                        </button>
                      </div>

                      <DatabaseChart config={chart} compact />

                      {isEditing && (
                        <div
                          className="zurea-popover-enter p-3 rounded-xl border space-y-2.5 text-[12px]"
                          style={{
                            background: 'var(--bg-elevated)',
                            borderColor: 'var(--border-strong)',
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[var(--text-primary)]">
                              Configurar gráfico
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingChartId(null)}
                              className="p-0.5 rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                            >
                              <X size={13} />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={chart.title || ''}
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, { title: e.target.value })
                              }
                              placeholder="Título"
                              className="px-2 py-1 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            />
                            <select
                              value={chart.databaseId}
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  databaseId: e.target.value,
                                  groupByPropertyId: 'none',
                                  valuePropertyId: undefined,
                                })
                              }
                              className="px-2 py-1 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              {state.databases.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.icon} {d.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={chart.chartType}
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  chartType: e.target.value as DatabaseChartType,
                                })
                              }
                              className="px-2 py-1 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <option value="bar">Barras</option>
                              <option value="line">Linha</option>
                              <option value="donut">Rosca (Donut)</option>
                              <option value="progress">Progresso / KPI</option>
                            </select>
                            <select
                              value={chart.groupByPropertyId}
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  groupByPropertyId: e.target.value,
                                })
                              }
                              className="px-2 py-1 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-subtle)' }}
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
                              onChange={(e) =>
                                handleUpdateHomeChart(chart.id, {
                                  metric: e.target.value as DatabaseChartMetric,
                                })
                              }
                              className="px-2 py-1 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <option value="count">Contagem</option>
                              <option value="sum">Soma</option>
                              <option value="avg">Média</option>
                              <option value="percent_checked">% Concluídos</option>
                            </select>
                            {(chart.metric === 'sum' || chart.metric === 'avg') && (
                              <select
                                value={chart.valuePropertyId || ''}
                                onChange={(e) =>
                                  handleUpdateHomeChart(chart.id, {
                                    valuePropertyId: e.target.value || undefined,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                                style={{ borderColor: 'var(--border-subtle)' }}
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
                                onChange={(e) =>
                                  handleUpdateHomeChart(chart.id, {
                                    valuePropertyId: e.target.value || undefined,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                                style={{ borderColor: 'var(--border-subtle)' }}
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

        {/* Spaces Grid */}
        <section className="space-y-3">
          <h2 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Espaços
          </h2>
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
                  onClick={() => {
                    if (views[0]) setRoute({ page: 'view', id: views[0].id });
                    else if (docs[0]) setRoute({ page: 'document', id: docs[0].id });
                    else if (dbs[0]) setRoute({ page: 'database', id: dbs[0].id, tab: 'fields' });
                  }}
                  className="w-full min-h-[72px] p-4 rounded-[14px] border text-left hover:border-[var(--accent)] transition-colors cursor-pointer space-y-1.5"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl shrink-0">{sp.icon}</span>
                    <span className="font-semibold text-[0.9375rem] text-[var(--text-primary)] truncate">
                      {sp.name}
                    </span>
                  </div>
                  <div className="text-[0.75rem] text-[var(--text-muted)]">
                    {dbs.length} bases · {docs.length} notas
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
