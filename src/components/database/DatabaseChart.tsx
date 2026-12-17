import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { DatabaseChartConfig } from '../../types/workspace';
import { useDatabaseStore } from '../../store/stores/useDatabaseStore';
import { aggregateDatabaseChart } from '../../core/database/chartAggregator';

interface DatabaseChartProps {
  config: DatabaseChartConfig;
  compact?: boolean;
}

function formatMetricValue(val: number, isPercent: boolean): string {
  if (!Number.isFinite(val)) return '0';
  const formatted = Number.isInteger(val)
    ? val.toLocaleString('pt-BR')
    : val.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return isPercent ? `${formatted}%` : formatted;
}

export const DatabaseChart: React.FC<DatabaseChartProps> = ({
  config,
  compact = false,
}) => {
  const databases = useDatabaseStore((s) => s.databases);
  const entities = useDatabaseStore((s) => s.entities);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const data = useMemo(
    () => aggregateDatabaseChart(config, databases, entities),
    [config, databases, entities]
  );

  const displayTitle = config.title?.trim() || `${data.databaseIcon} ${data.databaseName}`;

  if (data.totalEntities === 0 && config.chartType !== 'progress') {
    return (
      <div
        className="rounded-xl border p-4 text-center space-y-1.5"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="text-[13px] font-semibold text-[var(--text-primary)]">{displayTitle}</div>
        <div className="py-4 flex flex-col items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
          <BarChart3 size={18} className="opacity-50" />
          <span>Sem registros nesta base ainda.</span>
        </div>
      </div>
    );
  }

  // 4. PROGRESS / KPI CARD
  if (config.chartType === 'progress') {
    const goal =
      config.targetValue && config.targetValue > 0
        ? config.targetValue
        : data.isPercent
          ? 100
          : Math.max(data.totalValue, 1);
    const pct = data.isPercent
      ? Math.max(0, Math.min(100, data.totalValue))
      : Math.max(0, Math.min(100, Math.round((data.totalValue / goal) * 100)));

    return (
      <div
        className="zurea-database-chart rounded-xl border p-4 space-y-3"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
            {displayTitle}
          </div>
          <span
            className="text-[11.5px] font-bold px-2 py-0.5 rounded-full shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {Math.round(pct)}%
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            {formatMetricValue(data.totalValue, data.isPercent)}
          </div>
          {!data.isPercent && config.targetValue && config.targetValue > 0 ? (
            <div className="text-[12px] text-[var(--text-muted)]">
              Meta: {formatMetricValue(config.targetValue, false)}
            </div>
          ) : (
            <div className="text-[11.5px] text-[var(--text-muted)]">
              {data.totalEntities} {data.totalEntities === 1 ? 'registro' : 'registros'}
            </div>
          )}
        </div>

        <div
          className="w-full h-2.5 rounded-full overflow-hidden"
          style={{ background: 'var(--bg-subtle)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${pct}%`, background: 'var(--accent)' }}
          />
        </div>
      </div>
    );
  }

  // 3. DONUT CHART (Pure SVG)
  if (config.chartType === 'donut') {
    const sumPositive = data.points.reduce((acc, p) => acc + Math.max(0, p.value), 0);
    const radius = compact ? 42 : 52;
    const strokeW = compact ? 14 : 16;
    const size = (radius + strokeW) * 2;
    const cx = size / 2;
    const cy = size / 2;
    const circumference = 2 * Math.PI * radius;

    let accOffset = 0;
    const slices = data.points.map((p, idx) => {
      const frac = sumPositive > 0 ? Math.max(0, p.value) / sumPositive : 0;
      const dashLen = frac * circumference;
      const offset = accOffset;
      accOffset += dashLen;
      return { ...p, idx, dashLen, offset, pct: Math.round(frac * 100) };
    });

    const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

    return (
      <div
        className="zurea-database-chart rounded-xl border p-4 space-y-3"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
            {displayTitle}
          </span>
          <span className="text-[11px] text-[var(--text-muted)] shrink-0">
            {data.totalEntities} itens
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative shrink-0">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
              <circle
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke="var(--bg-subtle)"
                strokeWidth={strokeW}
              />
              {slices.map((s) => (
                <circle
                  key={s.idx}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hoveredIdx === s.idx ? strokeW + 3 : strokeW}
                  strokeDasharray={`${s.dashLen} ${Math.max(0, circumference - s.dashLen)}`}
                  strokeDashoffset={-s.offset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  className="transition-all duration-150 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(s.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <div className="text-[15px] font-bold text-[var(--text-primary)] leading-tight">
                {activeSlice
                  ? formatMetricValue(activeSlice.value, data.isPercent)
                  : formatMetricValue(data.totalValue, data.isPercent)}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[76px]">
                {activeSlice ? activeSlice.label : 'Total'}
              </div>
            </div>
          </div>

          <div className="flex-1 w-full min-w-0 space-y-1.5 max-h-36 overflow-y-auto no-scrollbar">
            {slices.map((s) => (
              <div
                key={s.idx}
                onMouseEnter={() => setHoveredIdx(s.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[12px] cursor-pointer transition-colors ${
                  hoveredIdx === s.idx ? 'bg-[var(--bg-hover)]' : ''
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: s.color }}
                  />
                  <span className="truncate text-[var(--text-primary)]">{s.label}</span>
                </span>
                <span className="shrink-0 font-semibold text-[var(--text-secondary)]">
                  {formatMetricValue(s.value, data.isPercent)}{' '}
                  <span className="text-[10.5px] font-normal text-[var(--text-muted)]">
                    ({s.pct}%)
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 2. LINE CHART (Pure SVG with smooth area + hover tooltip)
  if (config.chartType === 'line') {
    const pts = data.points.slice(0, 18);
    const svgW = 420;
    const svgH = compact ? 140 : 180;
    const padL = 32;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const maxV = Math.max(data.maxValue, 1);

    const coords = pts.map((p, i) => {
      const x =
        pts.length === 1
          ? padL + plotW / 2
          : padL + (i / (pts.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, p.value) / maxV) * plotH;
      return { ...p, x, y, i };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(
            1
          )} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';

    const activePt = hoveredIdx !== null ? coords[hoveredIdx] : null;

    return (
      <div
        className="zurea-database-chart rounded-xl border p-4 space-y-2"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
            {displayTitle}
          </span>
          <span className="text-[11.5px] font-medium text-[var(--text-muted)] shrink-0">
            {activePt
              ? `${activePt.label}: ${formatMetricValue(activePt.value, data.isPercent)}`
              : `Total: ${formatMetricValue(data.totalValue, data.isPercent)}`}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={displayTitle}
        >
          {/* Horizontal grid lines */}
          {[0, 0.5, 1].map((frac) => {
            const y = padT + plotH * (1 - frac);
            const labelVal = Math.round(maxV * frac);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  x2={svgW - padR}
                  y1={y}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="var(--text-muted)"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {areaPath && (
            <path d={areaPath} fill="var(--accent)" fillOpacity="0.14" />
          )}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c) => {
            const isHovered = hoveredIdx === c.i;
            return (
              <g
                key={c.i}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(c.i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <circle cx={c.x} cy={c.y} r={10} fill="transparent" />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isHovered ? 5 : 3.5}
                  fill="var(--accent)"
                  stroke="var(--bg-elevated)"
                  strokeWidth="2"
                />
                {(pts.length <= 7 || c.i === 0 || c.i === pts.length - 1 || isHovered) && (
                  <text
                    x={c.x}
                    y={svgH - 6}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                  >
                    {c.label.length > 10 ? `${c.label.slice(0, 9)}…` : c.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // 1. BAR CHART (Default — Pure SVG vertical bars with hover tooltip)
  const bars = data.points.slice(0, 12);
  const svgW = 420;
  const svgH = compact ? 148 : 186;
  const padL = 32;
  const padR = 12;
  const padT = 18;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxV = Math.max(data.maxValue, 1);
  const slotW = bars.length > 0 ? plotW / bars.length : plotW;
  const barW = Math.min(38, Math.max(12, slotW * 0.62));
  const activeBar = hoveredIdx !== null ? bars[hoveredIdx] : null;

  return (
    <div
      className="zurea-database-chart rounded-xl border p-4 space-y-2"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
          {displayTitle}
        </span>
        <span className="text-[11.5px] font-medium text-[var(--text-muted)] shrink-0">
          {activeBar
            ? `${activeBar.label}: ${formatMetricValue(activeBar.value, data.isPercent)}`
            : `Total: ${formatMetricValue(data.totalValue, data.isPercent)}`}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={displayTitle}
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          const labelVal = Math.round(maxV * frac);
          return (
            <g key={frac}>
              <line
                x1={padL}
                x2={svgW - padR}
                y1={y}
                y2={y}
                stroke="var(--border-subtle)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9.5"
                fill="var(--text-muted)"
              >
                {labelVal}
              </text>
            </g>
          );
        })}

        {bars.map((b, idx) => {
          const h = Math.max(2, (Math.max(0, b.value) / maxV) * plotH);
          const x = padL + idx * slotW + (slotW - barW) / 2;
          const y = padT + plotH - h;
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={idx}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={5}
                fill={b.color}
                fillOpacity={hoveredIdx === null || isHovered ? 0.92 : 0.45}
                className="transition-all duration-150"
              />
              {(isHovered || bars.length <= 6) && (
                <text
                  x={x + barW / 2}
                  y={y - 5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  {formatMetricValue(b.value, data.isPercent)}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={svgH - 7}
                textAnchor="middle"
                fontSize="9.5"
                fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
              >
                {b.label.length > 9 ? `${b.label.slice(0, 8)}…` : b.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
