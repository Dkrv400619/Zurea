import React, { useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import { BarChart3, Settings2, Trash2, X } from 'lucide-react';
import {
  DatabaseChartConfig,
  DatabaseChartMetric,
  DatabaseChartType,
} from '../../types/workspace';
import { useDatabaseStore } from '../../store/stores/useDatabaseStore';
import { DatabaseChart } from '../database/DatabaseChart';

const DatabaseChartNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
}) => {
  const databases = useDatabaseStore((s) => s.databases);
  const [configOpen, setConfigOpen] = useState(!node.attrs.databaseId);

  const selectedDbId: string = node.attrs.databaseId || databases[0]?.id || '';
  const selectedDb = databases.find((d) => d.id === selectedDbId) ?? null;

  const config: DatabaseChartConfig = {
    databaseId: selectedDbId,
    chartType: (node.attrs.chartType as DatabaseChartType) || 'bar',
    groupByPropertyId: node.attrs.groupByPropertyId || 'none',
    metric: (node.attrs.metric as DatabaseChartMetric) || 'count',
    valuePropertyId: node.attrs.valuePropertyId || undefined,
    title: node.attrs.title || '',
    targetValue:
      typeof node.attrs.targetValue === 'number' && node.attrs.targetValue > 0
        ? node.attrs.targetValue
        : undefined,
  };

  const numericFields = (selectedDb?.fields ?? []).filter(
    (f) => f.type === 'number' || f.type === 'rollup' || f.type === 'formula'
  );
  const checkableFields = (selectedDb?.fields ?? []).filter(
    (f) => f.type === 'checkbox' || f.type === 'select'
  );

  return (
    <NodeViewWrapper
      className="zurea-database-chart group/chart relative my-3"
      data-database-chart="true"
      contentEditable={false}
    >
      {/* Floating Hover Controls */}
      <div className="zurea-no-print absolute top-2.5 right-2.5 z-20 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover/chart:opacity-100 focus-within:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={() => setConfigOpen((o) => !o)}
          title="Configurar gráfico"
          className="p-1.5 rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer shadow-xs transition-colors"
          style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--border-subtle)' }}
        >
          <Settings2 size={13} />
        </button>
        <button
          type="button"
          onClick={() => deleteNode()}
          title="Remover gráfico"
          className="p-1.5 rounded-lg border text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer shadow-xs transition-colors"
          style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--border-subtle)' }}
        >
          <Trash2 size={13} />
        </button>
      </div>

      {/* Live Chart */}
      {selectedDbId ? (
        <DatabaseChart config={config} />
      ) : (
        <div
          className="rounded-xl border p-6 text-center space-y-2"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <BarChart3 size={20} className="mx-auto text-[var(--text-muted)]" />
          <div className="text-[13px] text-[var(--text-secondary)]">
            Crie uma Base de Dados primeiro para vincular um gráfico ao vivo.
          </div>
        </div>
      )}

      {/* Configuration Popover */}
      {configOpen && databases.length > 0 && (
        <div
          data-zurea-popover="open"
          className="zurea-popover-enter zurea-no-print mt-2 p-3.5 rounded-2xl border space-y-3 text-[12px]"
          style={{
            background: 'var(--toolbar-bg)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <BarChart3 size={13} style={{ color: 'var(--accent)' }} />
              Configurar Gráfico de Base
            </span>
            <button
              type="button"
              onClick={() => setConfigOpen(false)}
              className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Título (opcional)</span>
              <input
                type="text"
                value={config.title || ''}
                onChange={(e) => updateAttributes({ title: e.target.value })}
                placeholder="Ex.: Tarefas por Status"
                className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Base de Dados</span>
              <select
                value={selectedDbId}
                onChange={(e) =>
                  updateAttributes({
                    databaseId: e.target.value,
                    groupByPropertyId: 'none',
                    valuePropertyId: '',
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {databases.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.icon} {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Tipo de Gráfico</span>
              <select
                value={config.chartType}
                onChange={(e) => updateAttributes({ chartType: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <option value="bar">Barras</option>
                <option value="line">Linha</option>
                <option value="donut">Rosca (Donut)</option>
                <option value="progress">Progresso / KPI</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Agrupar por</span>
              <select
                value={config.groupByPropertyId}
                onChange={(e) => updateAttributes({ groupByPropertyId: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <option value="none">Sem agrupamento (Total)</option>
                {(selectedDb?.fields ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Métrica</span>
              <select
                value={config.metric}
                onChange={(e) => updateAttributes({ metric: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <option value="count">Contagem de itens</option>
                <option value="sum">Soma (campo numérico/rollup/fórmula)</option>
                <option value="avg">Média</option>
                <option value="percent_checked">% Concluídos</option>
              </select>
            </label>

            {(config.metric === 'sum' || config.metric === 'avg') && (
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Campo de Valor</span>
                <select
                  value={config.valuePropertyId || ''}
                  onChange={(e) => updateAttributes({ valuePropertyId: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="">Automático</option>
                  {numericFields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.type})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {config.metric === 'percent_checked' && (
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Campo de Conclusão</span>
                <select
                  value={config.valuePropertyId || ''}
                  onChange={(e) => updateAttributes({ valuePropertyId: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="">Automático</option>
                  {checkableFields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {config.chartType === 'progress' && config.metric !== 'percent_checked' && (
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Meta (opcional)</span>
                <input
                  type="number"
                  min={1}
                  value={config.targetValue ?? ''}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    updateAttributes({ targetValue: Number.isFinite(n) && n > 0 ? n : null });
                  }}
                  placeholder="Ex.: 100"
                  className="w-full px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </label>
            )}
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const DatabaseChartNode = Node.create({
  name: 'databaseChart',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      databaseId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-database-id') || '',
        renderHTML: (attrs) => ({ 'data-database-id': attrs.databaseId || '' }),
      },
      chartType: {
        default: 'bar',
        parseHTML: (el) => el.getAttribute('data-chart-type') || 'bar',
        renderHTML: (attrs) => ({ 'data-chart-type': attrs.chartType || 'bar' }),
      },
      groupByPropertyId: {
        default: 'none',
        parseHTML: (el) => el.getAttribute('data-group-by') || 'none',
        renderHTML: (attrs) => ({ 'data-group-by': attrs.groupByPropertyId || 'none' }),
      },
      metric: {
        default: 'count',
        parseHTML: (el) => el.getAttribute('data-metric') || 'count',
        renderHTML: (attrs) => ({ 'data-metric': attrs.metric || 'count' }),
      },
      valuePropertyId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-value-property') || '',
        renderHTML: (attrs) => ({ 'data-value-property': attrs.valuePropertyId || '' }),
      },
      title: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-title') || '',
        renderHTML: (attrs) => ({ 'data-title': attrs.title || '' }),
      },
      targetValue: {
        default: null,
        parseHTML: (el) => {
          const raw = el.getAttribute('data-target-value');
          const n = raw ? Number(raw) : NaN;
          return Number.isFinite(n) && n > 0 ? n : null;
        },
        renderHTML: (attrs) =>
          attrs.targetValue ? { 'data-target-value': String(attrs.targetValue) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-database-chart]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-database-chart': 'true',
        class: 'zurea-database-chart',
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DatabaseChartNodeView);
  },
});
