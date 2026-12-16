import { Database, Entity, FieldDefinition } from '../types/workspace';

/**
 * Lightweight, safe Fibery-inspired Formula Evaluator (no eval/Function).
 * Supports:
 * - count(FieldName) -> number of linked relation items or multi-select items
 * - daysUntil(DateField) -> integer days until date (negative if overdue)
 * - if(FieldName, "TrueText", "FalseText") -> conditional text
 * - upper(FieldName) / lower(FieldName) / len(FieldName)
 * - concat(FieldA, " - ", FieldB)
 * - Direct field reference: Name, Status, etc.
 */
export function evaluateFormula(
  expression: string | undefined,
  entity: Entity,
  database: Database
): string {
  if (!expression || !expression.trim()) return '—';
  const expr = expression.trim();

  const resolveFieldRaw = (token: string): unknown => {
    const clean = token.trim();
    if (
      (clean.startsWith('"') && clean.endsWith('"')) ||
      (clean.startsWith("'") && clean.endsWith("'"))
    ) {
      return clean.slice(1, -1);
    }
    if (clean.toLowerCase() === 'name') return entity.name;
    const field = database.fields.find(
      (f) => f.name.toLowerCase() === clean.toLowerCase()
    );
    if (!field) {
      if (!Number.isNaN(Number(clean)) && clean !== '') return Number(clean);
      return clean;
    }
    return getDisplayOrRawValue(field, entity);
  };

  const getDisplayOrRawValue = (field: FieldDefinition, ent: Entity): unknown => {
    const v = ent.values[field.id];
    if (field.type === 'select' && typeof v === 'string') {
      return field.options?.find((o) => o.id === v)?.label ?? '';
    }
    if (field.type === 'multi-select' && Array.isArray(v)) {
      return v
        .map((id) => field.options?.find((o) => o.id === id)?.label)
        .filter(Boolean);
    }
    return v;
  };

  // Match function call: fnName(arg1, arg2, ...)
  const fnMatch = expr.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\((.*)\)$/);
  if (fnMatch) {
    const fn = fnMatch[1].toLowerCase();
    const args = splitArgs(fnMatch[2]);

    if (fn === 'count') {
      const val = resolveFieldRaw(args[0] ?? '');
      if (Array.isArray(val)) return String(val.length);
      if (typeof val === 'string') return val ? '1' : '0';
      return val ? '1' : '0';
    }

    if (fn === 'daysuntil') {
      const val = resolveFieldRaw(args[0] ?? '');
      if (typeof val !== 'string' || !val) return '—';
      const target = new Date(`${val}T00:00:00`);
      if (Number.isNaN(target.getTime())) return '—';
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
      if (diffDays === 0) return 'Hoje';
      if (diffDays > 0) return `em ${diffDays}d`;
      return `${Math.abs(diffDays)}d atrasado`;
    }

    if (fn === 'if') {
      const condRaw = resolveFieldRaw(args[0] ?? '');
      const truthy = Array.isArray(condRaw) ? condRaw.length > 0 : Boolean(condRaw);
      const chosen = truthy ? resolveFieldRaw(args[1] ?? '""') : resolveFieldRaw(args[2] ?? '""');
      return formatValue(chosen);
    }

    if (fn === 'upper') {
      return formatValue(resolveFieldRaw(args[0] ?? '')).toUpperCase();
    }

    if (fn === 'lower') {
      return formatValue(resolveFieldRaw(args[0] ?? '')).toLowerCase();
    }

    if (fn === 'len') {
      const v = resolveFieldRaw(args[0] ?? '');
      if (Array.isArray(v)) return String(v.length);
      return String(formatValue(v).length);
    }

    if (fn === 'concat') {
      return args.map((a) => formatValue(resolveFieldRaw(a))).join('');
    }
  }

  // Simple arithmetic: FieldA + FieldB or FieldA * 2
  const mathMatch = expr.match(/^([^+\-*/]+)\s*([+\-*/])\s*([^+\-*/]+)$/);
  if (mathMatch) {
    const left = Number(resolveFieldRaw(mathMatch[1]));
    const right = Number(resolveFieldRaw(mathMatch[3]));
    if (!Number.isNaN(left) && !Number.isNaN(right)) {
      const op = mathMatch[2];
      if (op === '+') return String(left + right);
      if (op === '-') return String(left - right);
      if (op === '*') return String(left * right);
      if (op === '/') return right === 0 ? '∞' : (left / right).toFixed(2);
    }
  }

  return formatValue(resolveFieldRaw(expr)) || '—';
}

function splitArgs(raw: string): string[] {
  const result: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if ((ch === '"' || ch === "'") && (!quote || quote === ch)) {
      quote = quote === ch ? null : ch;
      current += ch;
    } else if (ch === ',' && !quote) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (Array.isArray(val)) return val.join(', ');
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  return String(val);
}
