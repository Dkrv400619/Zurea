import React, { useMemo, useState } from 'react';
import { BarChart3, PieChart, AlignLeft, Columns2, Database as DbIcon } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';

const CHART_PALETTE = [
  '#C86D20',
  '#3B82F6',
  '#10B981',
  '#8B5CF6',
  '#EC4899',
  '#F59E0B',
  '#EF4444',
  '#64748B',
];

export const ReportsPage: React.FC<{ isSecondary?: boolean }> = ({ isSecondary }) => {
  const { state, openInSplit } = useWorkspace();
  const [selectedDbId, setSelectedDbId] = useState<string>('');
  const [groupFieldId, setGroupFieldId] = useState<string>('');
  const [metricFieldId, setMetricFieldId] = useState<string>('__count');
  const [chartType, setChartType] = useState<'bar' | 'donut' | 'horizontal'>('bar');

  if (!state) return null;

  const activeEntities = state.entities.filter((e) => !e.deletedAt);
  const activeDocs = state.documents.filter((d) => !d.deletedAt);

  const db =
    state.databases.find((d) => d.id === selectedDbId) ?? state.databases[0] ?? null;

  const groupableFields = db
    ? db.fields.filter(
        (f) => f.type === 'select' || f.type === 'checkbox' || f.type === 'relation'
      )
    : [];

  const numberFields = db ? db.fields.filter((f) => f.type === 'number') : [];

  const effectiveGroupField =
    groupableFields.find((f) => f.id === groupFieldId) ?? groupableFields[0] ?? null;

  const dbEntities = db ? activeEntities.filter((e) => e.databaseId === db.id) : [];

  const series = useMemo(() => {
    if (!db || !effectiveGroupField) return [];
    const buckets = new Map<string, { label: string; value: number; color: string }>();

    const addToBucket = (key: string, label: string, color: string, amount: number) => {
      const prev = buckets.get(key);
      if (prev) prev.value += amount;
      else buckets.set(key, { label, value: amount, color });
    };

    dbEntities.forEach((ent) => {
      const amount =
        metricFieldId === '__count'
          ? 1
          : Number(ent.values[metricFieldId] ?? 0) || 0;

      const raw = ent.values[effectiveGroupField.id];

      if (effectiveGroupField.type === 'select') {
        const opt = effectiveGroupField.options?.find((o) => o.id === raw);
        if (opt) addToBucket(opt.id, opt.label, opt.color, amount);
        else addToBucket('__none', 'Sem categoria', '#94A3B8', amount);
      } else if (effectiveGroupField.type === 'checkbox') {
        const checked = Boolean(raw);
        addToBucket(
          checked ? 'yes' : 'no',
          checked ? 'Marcado (Sim)' : 'Desmarcado (Não)',
          checked ? '#10B981' : '#94A3B8',
          amount
        );
      } else if (effectiveGroupField.type === 'relation') {
        const ids = Array.isArray(raw) ? (raw as string[]) : [];
        if (ids.length === 0) {
          addToBucket('__none', 'Sem vínculo', '#94A3B8', amount);
        } else {
          ids.forEach((tid, idx) => {
            const rel = activeEntities.find((x) => x.id === tid);
            addToBucket(
              tid,
              rel?.name ?? 'Vinculado',
              CHART_PALETTE[idx % CHART_PALETTE.length],
              amount
            );
          });
        }
      }
    });

    return Array.from(buckets.values()).sort((a, b) => b.value - a.value);
  }, [db, effectiveGroupField, dbEntities, metricFieldId, activeEntities]);

  const totalMetric = series.reduce((sum, s) => sum + s.value, 0);
  const maxVal = Math.max(1, ...series.map((s) => s.value));

  // Donut chart slices
  const donutSlices = useMemo(() => {
    const r = 74;
    const circumference = 2 * Math.PI * r;
    let offset = 0;
    return series.map((s, idx) => {
      const frac = totalMetric > 0 ? s.value / totalMetric : 0;
      const dash = frac * circumference;
      const slice = {
        ...s,
        color: s.color || CHART_PALETTE[idx % CHART_PALETTE.length],
        dashArray: `${dash} ${circumference - dash}`,
        dashOffset: -offset,
        pct: Math.round(frac * 100),
      };
      offset += dash;
      return slice;
    });
  }, [series, totalMetric]);

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)] safe-area-x py-6 md:py-8 pb-24 md:pb-10">
      <div className="max-w-[var(--ds-container-page)] mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 size={22} style={{ color: 'var(--accent)' }} />
            <div>
              <h1 className="text-2xl font-bold text-[var(--text-primary)]">
                Gráficos & Relatórios
              </h1>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Analise qualquer Database em tempo real com gráficos de barras, rosca e métricas.
              </p>
            </div>
          </div>

          {!isSecondary && (
            <button
              onClick={() => openInSplit({ page: 'reports' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Columns2 size={14} />
              Abrir ao lado
            </button>
          )}
        </div>

        {/* Workspace KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Registros (Entities)', value: activeEntities.length },
            { label: 'Documentos', value: activeDocs.length },
            { label: 'Databases', value: state.databases.length },
            { label: 'Whiteboards', value: state.whiteboards.length },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="p-4 rounded-xl border"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11.5px] font-medium text-[var(--text-muted)]">{kpi.label}</div>
              <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">{kpi.value}</div>
            </div>
          ))}
        </div>

        {/* Report Controls */}
        <div
          className="p-4 rounded-xl border flex flex-wrap items-center gap-3 text-[13px]"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5">
            <DbIcon size={14} className="text-[var(--text-muted)]" />
            <select
              value={db?.id ?? ''}
              onChange={(e) => {
                setSelectedDbId(e.target.value);
                setGroupFieldId('');
                setMetricFieldId('__count');
              }}
              className="px-2.5 py-1.5 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {state.databases.map((d) => (
                <option key={d.id} value={d.id}>
                  Database: {d.name}
                </option>
              ))}
            </select>
          </div>

          {groupableFields.length > 0 && (
            <select
              value={effectiveGroupField?.id ?? ''}
              onChange={(e) => setGroupFieldId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {groupableFields.map((f) => (
                <option key={f.id} value={f.id}>
                  Agrupar por: {f.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={metricFieldId}
            onChange={(e) => setMetricFieldId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <option value="__count">Métrica: Contagem</option>
            {numberFields.map((nf) => (
              <option key={nf.id} value={nf.id}>
                Soma de: {nf.name}
              </option>
            ))}
          </select>

          <div
            className="ml-auto inline-flex p-0.5 rounded-lg border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                { id: 'bar', icon: <BarChart3 size={14} />, label: 'Barras' },
                { id: 'donut', icon: <PieChart size={14} />, label: 'Rosca' },
                { id: 'horizontal', icon: <AlignLeft size={14} />, label: 'Lista' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setChartType(t.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] cursor-pointer ${
                  chartType === t.id
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Chart Canvas */}
        <div
          className="p-6 rounded-2xl border min-h-[320px] flex flex-col justify-center"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          {series.length === 0 ? (
            <div className="text-center text-[13.5px] text-[var(--text-muted)]">
              Sem dados suficientes neste Database para gerar o gráfico.
            </div>
          ) : chartType === 'bar' ? (
            <div className="space-y-4">
              <div className="flex items-end justify-around gap-4 h-56 pt-6 px-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                {series.map((s, idx) => {
                  const pct = Math.max(6, Math.round((s.value / maxVal) * 100));
                  const col = s.color || CHART_PALETTE[idx % CHART_PALETTE.length];
                  return (
                    <div key={s.label} className="flex-1 max-w-[110px] h-full flex flex-col items-center justify-end gap-2">
                      <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                        {s.value}
                      </span>
                      <div
                        className="w-full rounded-t-lg transition-all duration-300"
                        style={{ height: `${pct}%`, background: col }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-around gap-4 px-4">
                {series.map((s) => (
                  <div
                    key={s.label}
                    className="flex-1 max-w-[110px] text-center text-[12px] text-[var(--text-secondary)] truncate"
                  >
                    {s.label}
                  </div>
                ))}
              </div>
            </div>
          ) : chartType === 'donut' ? (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-10">
              <svg width="200" height="200" viewBox="0 0 200 200">
                <circle
                  cx="100"
                  cy="100"
                  r="74"
                  fill="none"
                  stroke="var(--bg-subtle)"
                  strokeWidth="26"
                />
                {donutSlices.map((sl) => (
                  <circle
                    key={sl.label}
                    cx="100"
                    cy="100"
                    r="74"
                    fill="none"
                    stroke={sl.color}
                    strokeWidth="26"
                    strokeDasharray={sl.dashArray}
                    strokeDashoffset={sl.dashOffset}
                    transform="rotate(-90 100 100)"
                  />
                ))}
                <text
                  x="100"
                  y="96"
                  textAnchor="middle"
                  fontSize="24"
                  fontWeight="700"
                  fill="var(--text-primary)"
                >
                  {totalMetric}
                </text>
                <text
                  x="100"
                  y="115"
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--text-muted)"
                >
                  Total
                </text>
              </svg>

              <div className="space-y-2.5 min-w-[200px]">
                {donutSlices.map((sl) => (
                  <div key={sl.label} className="flex items-center justify-between gap-4 text-[13px]">
                    <span className="flex items-center gap-2 text-[var(--text-primary)]">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ background: sl.color }}
                      />
                      <span>{sl.label}</span>
                    </span>
                    <span className="font-mono text-[12.5px] text-[var(--text-secondary)]">
                      {sl.value} ({sl.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3.5 max-w-2xl mx-auto w-full">
              {series.map((s, idx) => {
                const pct = totalMetric > 0 ? Math.round((s.value / totalMetric) * 100) : 0;
                const col = s.color || CHART_PALETTE[idx % CHART_PALETTE.length];
                return (
                  <div key={s.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-[var(--text-primary)]">{s.label}</span>
                      <span className="text-[var(--text-secondary)] font-mono text-[12px]">
                        {s.value} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full overflow-hidden bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(3, pct)}%`, background: col }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
