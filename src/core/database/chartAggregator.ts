import {
  Database,
  DatabaseChartConfig,
  Entity,
  FieldDefinition,
} from '../../types/workspace';
import { evaluateRollup } from './rollupEngine';
import { evaluateFormulaDetailed } from '../../utils/formulas';

export interface ChartSeriesPoint {
  label: string;
  value: number;
  color: string;
  count: number;
}

export interface ChartAggregationResult {
  points: ChartSeriesPoint[];
  totalValue: number;
  totalEntities: number;
  maxValue: number;
  isPercent: boolean;
  databaseName: string;
  databaseIcon: string;
}

const CHART_PALETTE = [
  '#4f46e5',
  '#059669',
  '#d97706',
  '#0891b2',
  '#7c3aed',
  '#e11d48',
  '#0d9488',
  '#c25934',
  '#2563eb',
  '#65a30d',
];

const aggCache = new WeakMap<
  Database[],
  WeakMap<Entity[], Map<string, ChartAggregationResult>>
>();

function getCache(
  databases: Database[],
  entities: Entity[]
): Map<string, ChartAggregationResult> {
  let byEntities = aggCache.get(databases);
  if (!byEntities) {
    byEntities = new WeakMap();
    aggCache.set(databases, byEntities);
  }
  let map = byEntities.get(entities);
  if (!map) {
    map = new Map();
    byEntities.set(entities, map);
  }
  return map;
}

function readNumericValue(
  entity: Entity,
  field: FieldDefinition | undefined,
  db: Database,
  allDatabases: Database[],
  allEntities: Entity[]
): number | null {
  if (!field) return null;

  if (field.type === 'rollup') {
    const res = evaluateRollup(entity, field, db, allDatabases, allEntities);
    if (typeof res.percentValue === 'number' && Number.isFinite(res.percentValue)) {
      return res.percentValue;
    }
    if (typeof res.raw === 'number' && Number.isFinite(res.raw)) {
      return res.raw;
    }
    return null;
  }

  if (field.type === 'formula') {
    const res = evaluateFormulaDetailed(
      field.formulaExpression ?? '',
      entity,
      db,
      { allDatabases, allEntities }
    );
    if (res.isError) return null;
    if (typeof res.value === 'number' && Number.isFinite(res.value)) return res.value;
    const parsed = Number(res.value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  const raw = entity.values[field.id];
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'boolean') return raw ? 1 : 0;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function isEntityChecked(
  entity: Entity,
  field: FieldDefinition | undefined
): boolean {
  if (!field) return false;
  const raw = entity.values[field.id];
  if (field.type === 'checkbox') return Boolean(raw);
  if (field.type === 'select' && typeof raw === 'string') {
    const opt = field.options?.find((o) => o.id === raw);
    const label = (opt?.label ?? raw).toLowerCase();
    return /conclu|done|feito|finaliz|complet|sim/.test(label);
  }
  return Boolean(raw);
}

function extractGroupKeys(
  entity: Entity,
  groupField: FieldDefinition | undefined
): Array<{ key: string; label: string; color?: string }> {
  if (!groupField) {
    return [{ key: '__all__', label: 'Total' }];
  }

  const raw = entity.values[groupField.id];

  if (groupField.type === 'select') {
    if (typeof raw === 'string' && raw) {
      const opt = groupField.options?.find((o) => o.id === raw);
      return [
        {
          key: opt?.id ?? raw,
          label: opt?.label ?? raw,
          color: opt?.color,
        },
      ];
    }
    return [{ key: '__empty__', label: 'Sem categoria', color: '#94a3b8' }];
  }

  if (groupField.type === 'multi-select') {
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((id) => {
        const opt = groupField.options?.find((o) => o.id === id);
        return {
          key: opt?.id ?? String(id),
          label: opt?.label ?? String(id),
          color: opt?.color,
        };
      });
    }
    return [{ key: '__empty__', label: 'Sem tag', color: '#94a3b8' }];
  }

  if (groupField.type === 'checkbox') {
    return raw
      ? [{ key: 'true', label: 'Concluído', color: '#10b981' }]
      : [{ key: 'false', label: 'Pendente', color: '#94a3b8' }];
  }

  if (groupField.type === 'date') {
    if (typeof raw === 'string' && raw.trim()) {
      const dateStr = raw.trim().slice(0, 10);
      return [{ key: dateStr, label: dateStr }];
    }
    return [{ key: '__empty__', label: 'Sem data', color: '#94a3b8' }];
  }

  const text = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!text) return [{ key: '__empty__', label: 'Vazio', color: '#94a3b8' }];
  return [{ key: text, label: text }];
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function aggregateDatabaseChart(
  config: DatabaseChartConfig,
  allDatabases: Database[],
  allEntities: Entity[]
): ChartAggregationResult {
  const cache = getCache(allDatabases, allEntities);
  const cacheKey = JSON.stringify(config);
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  const db = allDatabases.find((d) => d.id === config.databaseId);
  if (!db) {
    const empty: ChartAggregationResult = {
      points: [],
      totalValue: 0,
      totalEntities: 0,
      maxValue: 0,
      isPercent: config.metric === 'percent_checked',
      databaseName: 'Base não encontrada',
      databaseIcon: '📊',
    };
    cache.set(cacheKey, empty);
    return empty;
  }

  let dbEntities = allEntities.filter(
    (e) => e.databaseId === db.id && !e.deletedAt
  );

  // Optional simple filter
  if (config.filterFieldId && config.filterValue !== undefined && config.filterValue !== '') {
    const fId = config.filterFieldId;
    const fVal = config.filterValue.toLowerCase();
    dbEntities = dbEntities.filter((e) => {
      const raw = e.values[fId];
      if (raw === null || raw === undefined) return false;
      return String(raw).toLowerCase().includes(fVal);
    });
  }

  const groupField =
    config.groupByPropertyId && config.groupByPropertyId !== 'none'
      ? db.fields.find((f) => f.id === config.groupByPropertyId)
      : undefined;

  const valueField = config.valuePropertyId
    ? db.fields.find((f) => f.id === config.valuePropertyId)
    : config.metric === 'percent_checked'
      ? db.fields.find((f) => f.type === 'checkbox') ??
        db.fields.find((f) => f.type === 'select')
      : db.fields.find(
          (f) => f.type === 'number' || f.type === 'rollup' || f.type === 'formula'
        );

  const buckets = new Map<
    string,
    { label: string; color?: string; count: number; sum: number; numCount: number; checkedCount: number }
  >();

  for (const ent of dbEntities) {
    const keys = extractGroupKeys(ent, groupField);
    const numVal =
      config.metric === 'sum' || config.metric === 'avg'
        ? readNumericValue(ent, valueField, db, allDatabases, allEntities)
        : null;
    const checked =
      config.metric === 'percent_checked' ? isEntityChecked(ent, valueField) : false;

    for (const g of keys) {
      let b = buckets.get(g.key);
      if (!b) {
        b = { label: g.label, color: g.color, count: 0, sum: 0, numCount: 0, checkedCount: 0 };
        buckets.set(g.key, b);
      }
      b.count += 1;
      if (numVal !== null) {
        b.sum += numVal;
        b.numCount += 1;
      }
      if (checked) {
        b.checkedCount += 1;
      }
    }
  }

  const entries = Array.from(buckets.entries());
  // Sort chronologically if grouped by date, otherwise by value descending
  const isDateGroup = groupField?.type === 'date';

  let points: ChartSeriesPoint[] = entries.map(([, b], idx) => {
    let val = 0;
    if (config.metric === 'count') {
      val = b.count;
    } else if (config.metric === 'sum') {
      val = round2(b.sum);
    } else if (config.metric === 'avg') {
      val = b.numCount > 0 ? round2(b.sum / b.numCount) : 0;
    } else if (config.metric === 'percent_checked') {
      val = b.count > 0 ? round2((b.checkedCount / b.count) * 100) : 0;
    }
    return {
      label: b.label,
      value: Number.isFinite(val) ? val : 0,
      color: b.color || CHART_PALETTE[idx % CHART_PALETTE.length],
      count: b.count,
    };
  });

  if (isDateGroup) {
    points.sort((a, b) => {
      if (a.label === 'Sem data') return 1;
      if (b.label === 'Sem data') return -1;
      return a.label.localeCompare(b.label);
    });
  } else {
    points.sort((a, b) => b.value - a.value);
  }

  // Compute overall KPI total
  let totalValue = 0;
  if (config.metric === 'count') {
    totalValue = dbEntities.length;
  } else if (config.metric === 'sum') {
    let s = 0;
    for (const ent of dbEntities) {
      const n = readNumericValue(ent, valueField, db, allDatabases, allEntities);
      if (n !== null) s += n;
    }
    totalValue = round2(s);
  } else if (config.metric === 'avg') {
    let s = 0;
    let c = 0;
    for (const ent of dbEntities) {
      const n = readNumericValue(ent, valueField, db, allDatabases, allEntities);
      if (n !== null) {
        s += n;
        c += 1;
      }
    }
    totalValue = c > 0 ? round2(s / c) : 0;
  } else if (config.metric === 'percent_checked') {
    const checkedTotal = dbEntities.filter((e) => isEntityChecked(e, valueField)).length;
    totalValue = dbEntities.length > 0 ? round2((checkedTotal / dbEntities.length) * 100) : 0;
  }

  const maxValue = points.reduce((acc, p) => Math.max(acc, p.value), 0);

  const result: ChartAggregationResult = {
    points,
    totalValue,
    totalEntities: dbEntities.length,
    maxValue,
    isPercent: config.metric === 'percent_checked',
    databaseName: db.name,
    databaseIcon: db.icon || '📊',
  };

  cache.set(cacheKey, result);
  return result;
}
