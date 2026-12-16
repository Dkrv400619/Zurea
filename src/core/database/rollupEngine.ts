import {
  Database,
  Entity,
  FieldDefinition,
  FieldValue,
  RollupAggregation,
} from '../../types/workspace';

export interface RollupResult {
  kind: 'number' | 'percent' | 'list' | 'empty' | 'error';
  raw: number | string[] | null;
  formatted: string;
  percentValue?: number; // 0..100
  totalCount?: number;
}

export const ROLLUP_AGGREGATION_LABELS: Record<RollupAggregation, string> = {
  count: 'Contar itens',
  count_values: 'Contar preenchidos',
  sum: 'Soma',
  avg: 'Média',
  min: 'Mínimo',
  max: 'Máximo',
  percent_checked: '% Marcados',
  percent_unchecked: '% Não marcados',
  show_original: 'Mostrar valores',
};

// WeakMap cache keyed by (databasesRef, entitiesRef) -> Map<"entityId:fieldId", RollupResult>
const rollupCache = new WeakMap<
  Database[],
  WeakMap<Entity[], Map<string, RollupResult>>
>();

function getCacheBucket(databases: Database[], entities: Entity[]): Map<string, RollupResult> {
  let entityLevel = rollupCache.get(databases);
  if (!entityLevel) {
    entityLevel = new WeakMap();
    rollupCache.set(databases, entityLevel);
  }
  let bucket = entityLevel.get(entities);
  if (!bucket) {
    bucket = new Map();
    entityLevel.set(entities, bucket);
  }
  return bucket;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded)
    ? rounded.toLocaleString('pt-BR')
    : rounded.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}

function isNonEmptyValue(val: unknown): boolean {
  if (val === null || val === undefined || val === '') return false;
  if (Array.isArray(val)) return val.length > 0;
  return true;
}

function formatTargetFieldValue(
  ent: Entity,
  targetField: FieldDefinition | undefined,
  targetDb: Database,
  allDatabases: Database[],
  allEntities: Entity[],
  visited: Set<string>
): { raw: unknown; display: string } {
  if (!targetField) {
    return { raw: ent.name, display: ent.name };
  }

  if (targetField.type === 'rollup') {
    const nested = evaluateRollupInternal(
      ent,
      targetField,
      targetDb,
      allDatabases,
      allEntities,
      visited
    );
    return { raw: nested.raw, display: nested.formatted };
  }

  const v: FieldValue = ent.values[targetField.id];
  if (targetField.type === 'select' && typeof v === 'string') {
    const label = targetField.options?.find((o) => o.id === v)?.label ?? '';
    return { raw: label, display: label };
  }
  if (targetField.type === 'multi-select' && Array.isArray(v)) {
    const labels = v
      .map((id) => targetField.options?.find((o) => o.id === id)?.label)
      .filter((x): x is string => Boolean(x));
    return { raw: labels, display: labels.join(', ') };
  }
  if (targetField.type === 'checkbox') {
    const b = Boolean(v);
    return { raw: b, display: b ? 'Sim' : 'Não' };
  }
  if (targetField.type === 'relation' && Array.isArray(v)) {
    const names = v
      .map((tid) => allEntities.find((e) => e.id === tid && !e.deletedAt)?.name)
      .filter((x): x is string => Boolean(x));
    return { raw: names, display: names.join(', ') };
  }
  if (v === null || v === undefined || v === '') {
    return { raw: null, display: '' };
  }
  return { raw: v, display: String(v) };
}

function evaluateRollupInternal(
  entity: Entity,
  field: FieldDefinition,
  database: Database,
  allDatabases: Database[],
  allEntities: Entity[],
  visited: Set<string>
): RollupResult {
  const cfg = field.rollupConfig;
  if (!cfg || !cfg.relationPropertyId) {
    return { kind: 'empty', raw: null, formatted: 'Configurar rollup' };
  }

  const visitKey = `${entity.id}:${field.id}`;
  if (visited.has(visitKey)) {
    return { kind: 'error', raw: null, formatted: 'Erro: referência circular' };
  }

  const bucket = getCacheBucket(allDatabases, allEntities);
  const cached = bucket.get(visitKey);
  if (cached) return cached;

  visited.add(visitKey);
  try {
    const relField = database.fields.find(
      (f) => f.id === cfg.relationPropertyId && f.type === 'relation'
    );
    if (!relField || !relField.targetDatabaseId) {
      return { kind: 'error', raw: null, formatted: 'Relação inválida' };
    }

    const targetDb = allDatabases.find((d) => d.id === relField.targetDatabaseId);
    if (!targetDb) {
      return { kind: 'error', raw: null, formatted: 'Base alvo removida' };
    }

    const rawLinkedIds = entity.values[relField.id];
    const linkedIds = Array.isArray(rawLinkedIds) ? (rawLinkedIds as string[]) : [];

    // Fast lookup of active linked entities
    const linkedEntities: Entity[] = [];
    for (const tid of linkedIds) {
      const found = allEntities.find((e) => e.id === tid && !e.deletedAt);
      if (found) linkedEntities.push(found);
    }

    const agg = cfg.aggregation;
    let result: RollupResult;

    if (agg === 'count') {
      const count = linkedEntities.length;
      result = {
        kind: 'number',
        raw: count,
        formatted: formatNumber(count),
        totalCount: count,
      };
      bucket.set(visitKey, result);
      return result;
    }

    const targetField = cfg.targetPropertyId
      ? targetDb.fields.find((f) => f.id === cfg.targetPropertyId)
      : undefined;

    const extracted = linkedEntities.map((le) =>
      formatTargetFieldValue(le, targetField, targetDb, allDatabases, allEntities, visited)
    );

    if (agg === 'count_values') {
      const filled = extracted.filter((x) => isNonEmptyValue(x.raw)).length;
      result = {
        kind: 'number',
        raw: filled,
        formatted: formatNumber(filled),
        totalCount: linkedEntities.length,
      };
    } else if (agg === 'percent_checked' || agg === 'percent_unchecked') {
      const total = linkedEntities.length;
      if (total === 0) {
        result = { kind: 'percent', raw: 0, formatted: '0%', percentValue: 0, totalCount: 0 };
      } else {
        const checkedCount = extracted.filter((x) => Boolean(x.raw)).length;
        const ratio =
          agg === 'percent_checked'
            ? (checkedCount / total) * 100
            : ((total - checkedCount) / total) * 100;
        const pct = Math.round(ratio);
        result = {
          kind: 'percent',
          raw: pct,
          formatted: `${pct}%`,
          percentValue: pct,
          totalCount: total,
        };
      }
    } else if (agg === 'show_original') {
      const items = extracted.map((x) => x.display).filter(Boolean);
      result =
        items.length === 0
          ? { kind: 'empty', raw: [], formatted: '—', totalCount: 0 }
          : { kind: 'list', raw: items, formatted: items.join(', '), totalCount: items.length };
    } else if (agg === 'sum' || agg === 'avg' || agg === 'min' || agg === 'max') {
      // Handle date min/max cleanly if target property is date
      if ((agg === 'min' || agg === 'max') && targetField?.type === 'date') {
        const dates = extracted
          .map((x) => (typeof x.raw === 'string' && x.raw.trim() ? x.raw.trim() : null))
          .filter((d): d is string => Boolean(d))
          .sort();
        if (dates.length === 0) {
          result = { kind: 'empty', raw: null, formatted: '—' };
        } else {
          const picked = agg === 'min' ? dates[0] : dates[dates.length - 1];
          result = { kind: 'list', raw: [picked], formatted: picked };
        }
      } else {
        const nums: number[] = [];
        for (const item of extracted) {
          if (typeof item.raw === 'number' && Number.isFinite(item.raw)) {
            nums.push(item.raw);
          } else if (typeof item.raw === 'string' && item.raw.trim() !== '') {
            const parsed = Number(item.raw.replace(',', '.'));
            if (Number.isFinite(parsed)) nums.push(parsed);
          }
        }

        if (nums.length === 0) {
          result =
            agg === 'sum'
              ? { kind: 'number', raw: 0, formatted: '0', totalCount: 0 }
              : { kind: 'empty', raw: null, formatted: '—', totalCount: 0 };
        } else if (agg === 'sum') {
          const sum = nums.reduce((acc, n) => acc + n, 0);
          result = { kind: 'number', raw: sum, formatted: formatNumber(sum), totalCount: nums.length };
        } else if (agg === 'avg') {
          const avg = nums.reduce((acc, n) => acc + n, 0) / nums.length;
          result = { kind: 'number', raw: avg, formatted: formatNumber(avg), totalCount: nums.length };
        } else if (agg === 'min') {
          const minVal = Math.min(...nums);
          result = {
            kind: 'number',
            raw: minVal,
            formatted: formatNumber(minVal),
            totalCount: nums.length,
          };
        } else {
          const maxVal = Math.max(...nums);
          result = {
            kind: 'number',
            raw: maxVal,
            formatted: formatNumber(maxVal),
            totalCount: nums.length,
          };
        }
      }
    } else {
      result = { kind: 'empty', raw: null, formatted: '—' };
    }

    bucket.set(visitKey, result);
    return result;
  } finally {
    visited.delete(visitKey);
  }
}

export function evaluateRollup(
  entity: Entity,
  field: FieldDefinition,
  database: Database,
  allDatabases: Database[],
  allEntities: Entity[],
  visited?: Set<string>
): RollupResult {
  return evaluateRollupInternal(
    entity,
    field,
    database,
    allDatabases,
    allEntities,
    visited ?? new Set<string>()
  );
}
