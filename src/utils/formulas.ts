import { Database, Entity, FieldDefinition } from '../types/workspace';
import { evaluateRollup } from '../core/database/rollupEngine';

export interface FormulaContext {
  allDatabases?: Database[];
  allEntities?: Entity[];
  visited?: Set<string>;
}

export interface FormulaEvalResult {
  value: string;
  raw: unknown;
  isError: boolean;
}

type TokenType =
  | 'number'
  | 'string'
  | 'ident'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

class FormulaSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormulaSyntaxError';
  }
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // String literals ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let str = '';
      i++;
      let closed = false;
      while (i < input.length) {
        if (input[i] === '\\' && i + 1 < input.length) {
          str += input[i + 1];
          i += 2;
        } else if (input[i] === quote) {
          closed = true;
          i++;
          break;
        } else {
          str += input[i++];
        }
      }
      if (!closed) throw new FormulaSyntaxError('Aspas não fechadas');
      tokens.push({ type: 'string', value: str });
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      let num = '';
      while (i < input.length && /[0-9.]/.test(input[i])) {
        num += input[i++];
      }
      if (Number.isNaN(Number(num))) throw new FormulaSyntaxError('Número inválido');
      tokens.push({ type: 'number', value: num });
      continue;
    }

    // Two-char operators
    const two = input.slice(i, i + 2);
    if (two === '==' || two === '!=' || two === '>=' || two === '<=' || two === '&&' || two === '||') {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    // Single-char operators & punctuation
    if ('+-*/%><!='.includes(ch)) {
      tokens.push({ type: 'op', value: ch === '=' ? '==' : ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      i++;
      continue;
    }

    // Identifiers (including accented Portuguese property names like "Esforço", "Revisão", "Negócios")
    if (/[a-zA-ZÀ-ÿ_]/.test(ch)) {
      let id = '';
      while (i < input.length && /[a-zA-ZÀ-ÿ0-9_.]/.test(input[i])) {
        id += input[i++];
      }
      tokens.push({ type: 'ident', value: id });
      continue;
    }

    throw new FormulaSyntaxError(`Caractere inválido: "${ch}"`);
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

function toNumber(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const cleaned = v.trim().replace(',', '.');
    if (cleaned === '') return 0;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : NaN;
  }
  if (Array.isArray(v)) return v.length;
  return 0;
}

function isEmptyVal(v: unknown): boolean {
  if (v === null || v === undefined || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function isTruthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'string') return v.trim().length > 0 && v.toLowerCase() !== 'false';
  return Boolean(v);
}

function parseDateMs(v: unknown): number | null {
  if (typeof v !== 'string' || !v.trim()) return null;
  const trimmed = v.trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00` : trimmed;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function formatFormulaValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (Array.isArray(val)) return val.length ? val.join(', ') : '—';
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '∞';
    const rounded = Math.round(val * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  }
  const s = String(val);
  return s === '' ? '—' : s;
}

/**
 * Safe recursive-descent Formula Evaluator (NO eval, NO new Function).
 * Supports:
 * - prop("Nome da Propriedade") and direct field names (Name, Status, Rollup fields, etc.)
 * - Operators: +, -, *, /, %, ==, !=, >, >=, <, <=, &&, ||, !, parentheses
 * - Functions: if, round, abs, min, max, concat, empty, daysBetween, daysUntil, count, upper, lower, len, today
 */
export function evaluateFormulaDetailed(
  expression: string | undefined,
  entity: Entity,
  database: Database,
  context?: FormulaContext
): FormulaEvalResult {
  if (!expression || !expression.trim()) {
    return { value: '—', raw: null, isError: false };
  }

  const visited = context?.visited ?? new Set<string>();

  const resolveFieldByName = (rawName: string): unknown => {
    const clean = rawName.trim();
    const lower = clean.toLowerCase();
    if (lower === 'name' || lower === 'nome') return entity.name;

    const field: FieldDefinition | undefined = database.fields.find(
      (f) => f.name.trim().toLowerCase() === lower
    );
    if (!field) {
      throw new FormulaSyntaxError(`Campo "${clean}" não encontrado`);
    }

    if (field.type === 'rollup') {
      if (!context?.allDatabases || !context?.allEntities) return 0;
      const res = evaluateRollup(
        entity,
        field,
        database,
        context.allDatabases,
        context.allEntities,
        visited
      );
      if (res.kind === 'error') throw new FormulaSyntaxError(res.formatted);
      return res.raw;
    }

    if (field.type === 'formula') {
      const key = `${entity.id}:${field.id}`;
      if (visited.has(key)) throw new FormulaSyntaxError('Referência circular');
      visited.add(key);
      try {
        const sub = evaluateFormulaDetailed(field.formulaExpression, entity, database, {
          ...context,
          visited,
        });
        if (sub.isError) throw new FormulaSyntaxError(sub.value);
        return sub.raw;
      } finally {
        visited.delete(key);
      }
    }

    const v = entity.values[field.id];
    if (field.type === 'select' && typeof v === 'string') {
      return field.options?.find((o) => o.id === v)?.label ?? '';
    }
    if (field.type === 'multi-select' && Array.isArray(v)) {
      return v
        .map((id) => field.options?.find((o) => o.id === id)?.label)
        .filter((x): x is string => Boolean(x));
    }
    if (field.type === 'checkbox') {
      return Boolean(v);
    }
    return v ?? null;
  };

  try {
    const tokens = tokenize(expression.trim());
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseExpression = (): unknown => parseOr();

    const parseOr = (): unknown => {
      let left = parseAnd();
      while (peek().type === 'op' && peek().value === '||') {
        consume();
        const right = parseAnd();
        left = isTruthy(left) ? left : right;
      }
      return left;
    };

    const parseAnd = (): unknown => {
      let left = parseEquality();
      while (peek().type === 'op' && peek().value === '&&') {
        consume();
        const right = parseEquality();
        left = isTruthy(left) ? right : left;
      }
      return left;
    };

    const parseEquality = (): unknown => {
      let left = parseComparison();
      while (peek().type === 'op' && (peek().value === '==' || peek().value === '!=')) {
        const op = consume().value;
        const right = parseComparison();
        const eq =
          typeof left === 'number' || typeof right === 'number'
            ? toNumber(left) === toNumber(right)
            : String(left ?? '').toLowerCase() === String(right ?? '').toLowerCase();
        left = op === '==' ? eq : !eq;
      }
      return left;
    };

    const parseComparison = (): unknown => {
      let left = parseAdditive();
      while (
        peek().type === 'op' &&
        (peek().value === '>' ||
          peek().value === '>=' ||
          peek().value === '<' ||
          peek().value === '<=')
      ) {
        const op = consume().value;
        const right = parseAdditive();
        const ln = toNumber(left);
        const rn = toNumber(right);
        if (!Number.isNaN(ln) && !Number.isNaN(rn)) {
          if (op === '>') left = ln > rn;
          else if (op === '>=') left = ln >= rn;
          else if (op === '<') left = ln < rn;
          else left = ln <= rn;
        } else {
          const ls = String(left ?? '');
          const rs = String(right ?? '');
          if (op === '>') left = ls > rs;
          else if (op === '>=') left = ls >= rs;
          else if (op === '<') left = ls < rs;
          else left = ls <= rs;
        }
      }
      return left;
    };

    const parseAdditive = (): unknown => {
      let left = parseMultiplicative();
      while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMultiplicative();
        if (op === '+') {
          if (typeof left === 'string' || typeof right === 'string') {
            left = `${left ?? ''}${right ?? ''}`;
          } else {
            left = toNumber(left) + toNumber(right);
          }
        } else {
          left = toNumber(left) - toNumber(right);
        }
      }
      return left;
    };

    const parseMultiplicative = (): unknown => {
      let left = parseUnary();
      while (
        peek().type === 'op' &&
        (peek().value === '*' || peek().value === '/' || peek().value === '%')
      ) {
        const op = consume().value;
        const right = parseUnary();
        const ln = toNumber(left);
        const rn = toNumber(right);
        if (op === '*') left = ln * rn;
        else if (op === '/') {
          if (rn === 0) throw new FormulaSyntaxError('Divisão por zero');
          left = ln / rn;
        } else {
          if (rn === 0) throw new FormulaSyntaxError('Divisão por zero');
          left = ln % rn;
        }
      }
      return left;
    };

    const parseUnary = (): unknown => {
      if (peek().type === 'op' && peek().value === '!') {
        consume();
        return !isTruthy(parseUnary());
      }
      if (peek().type === 'op' && peek().value === '-') {
        consume();
        return -toNumber(parseUnary());
      }
      if (peek().type === 'op' && peek().value === '+') {
        consume();
        return toNumber(parseUnary());
      }
      return parsePrimary();
    };

    const callFunction = (fnName: string, args: unknown[]): unknown => {
      const fn = fnName.toLowerCase();
      switch (fn) {
        case 'prop': {
          const name = String(args[0] ?? '').trim();
          if (!name) throw new FormulaSyntaxError('prop() exige o nome da propriedade');
          return resolveFieldByName(name);
        }
        case 'if': {
          if (args.length < 2) throw new FormulaSyntaxError('if() exige cond, sim, não');
          return isTruthy(args[0]) ? args[1] : (args[2] ?? '');
        }
        case 'round': {
          const n = toNumber(args[0]);
          if (Number.isNaN(n)) return 0;
          const dec = args[1] !== undefined ? Math.max(0, Math.min(8, Math.trunc(toNumber(args[1])))) : 0;
          const factor = Math.pow(10, dec);
          return Math.round(n * factor) / factor;
        }
        case 'abs': {
          const n = toNumber(args[0]);
          return Number.isNaN(n) ? 0 : Math.abs(n);
        }
        case 'min': {
          const nums = args.flat().map(toNumber).filter((n) => !Number.isNaN(n));
          if (nums.length === 0) return 0;
          return Math.min(...nums);
        }
        case 'max': {
          const nums = args.flat().map(toNumber).filter((n) => !Number.isNaN(n));
          if (nums.length === 0) return 0;
          return Math.max(...nums);
        }
        case 'concat': {
          return args
            .map((a) => (a === null || a === undefined ? '' : Array.isArray(a) ? a.join(', ') : String(a)))
            .join('');
        }
        case 'empty': {
          return isEmptyVal(args[0]);
        }
        case 'daysbetween': {
          const ms1 = parseDateMs(args[0]);
          const ms2 = parseDateMs(args[1]);
          if (ms1 === null || ms2 === null) return null;
          return Math.round((ms1 - ms2) / 86400_000);
        }
        case 'daysuntil': {
          const ms = parseDateMs(args[0]);
          if (ms === null) return '—';
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const diffDays = Math.round((ms - today.getTime()) / 86400_000);
          if (diffDays === 0) return 'Hoje';
          if (diffDays > 0) return `em ${diffDays}d`;
          return `${Math.abs(diffDays)}d atrasado`;
        }
        case 'count': {
          const val = args[0];
          if (Array.isArray(val)) return val.length;
          if (isEmptyVal(val)) return 0;
          return 1;
        }
        case 'upper': {
          return formatFormulaValue(args[0]).toUpperCase();
        }
        case 'lower': {
          return formatFormulaValue(args[0]).toLowerCase();
        }
        case 'len': {
          const v = args[0];
          if (Array.isArray(v)) return v.length;
          if (v === null || v === undefined) return 0;
          return String(v).length;
        }
        case 'today':
        case 'now': {
          return new Date().toISOString().slice(0, 10);
        }
        default:
          throw new FormulaSyntaxError(`Função desconhecida: ${fnName}()`);
      }
    };

    const parsePrimary = (): unknown => {
      const tok = peek();
      if (tok.type === 'number') {
        consume();
        return Number(tok.value);
      }
      if (tok.type === 'string') {
        consume();
        return tok.value;
      }
      if (tok.type === 'lparen') {
        consume();
        const val = parseExpression();
        if (peek().type !== 'rparen') {
          throw new FormulaSyntaxError('Parêntese ")" esperado');
        }
        consume();
        return val;
      }
      if (tok.type === 'ident') {
        consume();
        const lower = tok.value.toLowerCase();
        if (peek().type === 'lparen') {
          consume(); // '('
          const args: unknown[] = [];
          if (peek().type !== 'rparen') {
            args.push(parseExpression());
            while (peek().type === 'comma') {
              consume();
              args.push(parseExpression());
            }
          }
          if (peek().type !== 'rparen') {
            throw new FormulaSyntaxError(`Falta ")" em ${tok.value}()`);
          }
          consume();
          return callFunction(tok.value, args);
        }

        if (lower === 'true' || lower === 'sim') return true;
        if (lower === 'false' || lower === 'nao' || lower === 'não') return false;
        if (lower === 'null') return null;

        // Direct field lookup (backwards compatibility with bare property names)
        return resolveFieldByName(tok.value);
      }

      throw new FormulaSyntaxError('Expressão incompleta');
    };

    const raw = parseExpression();
    if (peek().type !== 'eof') {
      throw new FormulaSyntaxError(`Token inesperado: "${peek().value}"`);
    }

    return {
      value: formatFormulaValue(raw),
      raw,
      isError: false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Expressão inválida';
    return {
      value: `Erro: ${msg}`,
      raw: null,
      isError: true,
    };
  }
}

export function evaluateFormula(
  expression: string | undefined,
  entity: Entity,
  database: Database,
  context?: FormulaContext
): string {
  return evaluateFormulaDetailed(expression, entity, database, context).value;
}
