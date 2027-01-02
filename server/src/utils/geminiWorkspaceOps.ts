import crypto from 'node:crypto';
import { db } from '../db.js';
import {
  escapeHtml,
  isDatabaseRestrictedForAi,
  isDocumentRestrictedForAi,
  isEntityRestrictedForAi,
  isSpaceRestrictedForAi,
  markdownToZureaHtml,
  stripHtmlToPlainText,
  WorkspaceDatabaseLike,
  WorkspaceDocLike,
  WorkspaceEntityLike,
  WorkspaceFieldDefLike,
  WorkspaceSpaceLike,
} from './chatToZureaHtml.js';

export interface ParsedFullWorkspace {
  version: number;
  data: Record<string, unknown>;
  spaces: WorkspaceSpaceLike[];
  documents: WorkspaceDocLike[];
  databases: WorkspaceDatabaseLike[];
  entities: WorkspaceEntityLike[];
  spaceMap: Map<string, WorkspaceSpaceLike>;
  dbMap: Map<string, WorkspaceDatabaseLike>;
  dailyNotesSpaceId: string | null;
}

export function loadFullUserWorkspace(userId: string): ParsedFullWorkspace {
  const row = db
    .prepare('SELECT data_json, version FROM workspaces WHERE user_id = ?')
    .get(userId) as { data_json: string; version: number } | undefined;

  let data: Record<string, unknown> = {};
  if (row?.data_json) {
    try {
      const parsed = JSON.parse(row.data_json);
      if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  const spaces = Array.isArray(data.spaces) ? (data.spaces as WorkspaceSpaceLike[]) : [];
  const documents = Array.isArray(data.documents) ? (data.documents as WorkspaceDocLike[]) : [];
  const databases = Array.isArray(data.databases) ? (data.databases as WorkspaceDatabaseLike[]) : [];
  const entities = Array.isArray(data.entities) ? (data.entities as WorkspaceEntityLike[]) : [];

  const spaceMap = new Map<string, WorkspaceSpaceLike>();
  for (const sp of spaces) {
    if (sp && typeof sp.id === 'string') spaceMap.set(sp.id, sp);
  }
  const dbMap = new Map<string, WorkspaceDatabaseLike>();
  for (const d of databases) {
    if (d && typeof d.id === 'string') dbMap.set(d.id, d);
  }

  const settingsObj =
    data.settings && typeof data.settings === 'object'
      ? (data.settings as Record<string, unknown>)
      : null;
  const rawDailySpace =
    typeof settingsObj?.dailyNotesSpaceId === 'string' ? settingsObj.dailyNotesSpaceId : null;
  const dailyNotesSpaceId =
    rawDailySpace && !isSpaceRestrictedForAi(spaceMap.get(rawDailySpace)) ? rawDailySpace : null;

  return {
    version: row ? Number(row.version ?? 0) : 0,
    data,
    spaces,
    documents,
    databases,
    entities,
    spaceMap,
    dbMap,
    dailyNotesSpaceId,
  };
}

function persistWorkspaceData(
  userId: string,
  prevVersion: number,
  nextData: Record<string, unknown>
): number {
  const nextVersion = prevVersion + 1;
  const nowIso = new Date().toISOString();
  const serialized = JSON.stringify(nextData);
  const exists = db.prepare('SELECT 1 FROM workspaces WHERE user_id = ?').get(userId);
  if (exists) {
    db.prepare(
      'UPDATE workspaces SET data_json = ?, version = ?, updated_at = ? WHERE user_id = ?'
    ).run(serialized, nextVersion, nowIso, userId);
  } else {
    db.prepare(
      'INSERT INTO workspaces (user_id, data_json, version, updated_at) VALUES (?, ?, ?, ?)'
    ).run(userId, serialized, nextVersion, nowIso);
  }
  return nextVersion;
}

// ============================================================================
// NOTES: APPEND / UPDATE / DAILY NOTE
// ============================================================================

export function appendToAllowedNote(
  userId: string,
  noteId: string,
  markdown: string,
  sectionTitle?: string
):
  | { status: 200; documentId: string; title: string; version: number }
  | { status: 403 | 404; error: string } {
  const ws = loadFullUserWorkspace(userId);
  const idx = ws.documents.findIndex((d) => d && d.id === noteId);
  if (idx < 0 || ws.documents[idx].deletedAt) {
    return { status: 404, error: 'Nota não encontrada.' };
  }
  const doc = ws.documents[idx];
  if (isDocumentRestrictedForAi(doc, ws.spaceMap)) {
    return {
      status: 403,
      error: 'Esta nota é restrita (Cofre Privado ou bloqueada para IA) e não pode ser modificada.',
    };
  }

  const chunkHeader = sectionTitle?.trim()
    ? `<hr /><h3>${escapeHtml(sectionTitle.trim())}</h3>`
    : '<hr />';
  const appendedHtml = `${chunkHeader}${markdownToZureaHtml(markdown)}`;
  const nowIso = new Date().toISOString();
  const updatedDoc = {
    ...doc,
    content: `${String(doc.content || '')}${appendedHtml}`,
    updatedAt: nowIso,
  };

  const nextDocs = [...ws.documents];
  nextDocs[idx] = updatedDoc;
  const version = persistWorkspaceData(userId, ws.version, { ...ws.data, documents: nextDocs });

  return {
    status: 200,
    documentId: updatedDoc.id,
    title: String(updatedDoc.title || 'Sem título'),
    version,
  };
}

export function updateAllowedNote(
  userId: string,
  noteId: string,
  patch: { title?: string; markdown?: string }
):
  | { status: 200; documentId: string; title: string; version: number }
  | { status: 403 | 404; error: string } {
  const ws = loadFullUserWorkspace(userId);
  const idx = ws.documents.findIndex((d) => d && d.id === noteId);
  if (idx < 0 || ws.documents[idx].deletedAt) {
    return { status: 404, error: 'Nota não encontrada.' };
  }
  const doc = ws.documents[idx];
  if (isDocumentRestrictedForAi(doc, ws.spaceMap)) {
    return {
      status: 403,
      error: 'Esta nota é restrita (Cofre Privado ou bloqueada para IA) e não pode ser modificada.',
    };
  }

  const nowIso = new Date().toISOString();
  const updatedDoc = {
    ...doc,
    ...(patch.title?.trim() ? { title: patch.title.trim() } : {}),
    ...(typeof patch.markdown === 'string'
      ? { content: markdownToZureaHtml(patch.markdown) }
      : {}),
    updatedAt: nowIso,
  };

  const nextDocs = [...ws.documents];
  nextDocs[idx] = updatedDoc;
  const version = persistWorkspaceData(userId, ws.version, { ...ws.data, documents: nextDocs });

  return {
    status: 200,
    documentId: updatedDoc.id,
    title: String(updatedDoc.title || 'Sem título'),
    version,
  };
}

export function appendToDailyNote(
  userId: string,
  markdown: string,
  opts?: { dateIso?: string; heading?: string }
): { documentId: string; title: string; created: boolean; version: number } {
  const ws = loadFullUserWorkspace(userId);
  const now = new Date();
  const dateKey =
    opts?.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(opts.dateIso)
      ? opts.dateIso
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const existingIdx = ws.documents.findIndex(
    (d) =>
      d &&
      !d.deletedAt &&
      !isDocumentRestrictedForAi(d, ws.spaceMap) &&
      (String(d.title || '').trim() === dateKey ||
        String(d.title || '').includes(dateKey))
  );

  const sectionTitle = opts?.heading?.trim()
    ? `${timeStr} — ${opts.heading.trim()}`
    : `${timeStr} · Gemini`;
  const entryHtml = `<h3>✨ ${escapeHtml(sectionTitle)}</h3>${markdownToZureaHtml(markdown)}`;
  const nowIso = now.toISOString();

  if (existingIdx >= 0) {
    const existing = ws.documents[existingIdx];
    const updatedDoc = {
      ...existing,
      content: `${String(existing.content || '')}<hr />${entryHtml}`,
      updatedAt: nowIso,
    };
    const nextDocs = [...ws.documents];
    nextDocs[existingIdx] = updatedDoc;
    const version = persistWorkspaceData(userId, ws.version, { ...ws.data, documents: nextDocs });
    return {
      documentId: updatedDoc.id,
      title: String(updatedDoc.title || dateKey),
      created: false,
      version,
    };
  }

  const newDocId = `doc-daily-${dateKey}-${crypto.randomBytes(3).toString('hex')}`;
  const newDoc = {
    id: newDocId,
    spaceId: ws.dailyNotesSpaceId,
    parentId: null,
    title: dateKey,
    icon: '📅',
    content: `<h1>📅 ${escapeHtml(dateKey)}</h1>${entryHtml}`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const nextDocs = [newDoc, ...ws.documents];
  const version = persistWorkspaceData(userId, ws.version, { ...ws.data, documents: nextDocs });
  return {
    documentId: newDocId,
    title: dateKey,
    created: true,
    version,
  };
}

// ============================================================================
// DATABASES & KANBAN ENTITIES (NON-RESTRICTED ONLY)
// ============================================================================

/**
 * Resolves field keys (accepting either field.id OR field.name) and select/multiSelect
 * option values (accepting either option.id OR option.label) so Gemini can easily set
 * statuses like "Em andamento" or priorities like "Alta".
 */
export function resolveEntityFieldValues(
  fields: WorkspaceFieldDefLike[],
  inputValues: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!inputValues || typeof inputValues !== 'object') return {};
  const resolved: Record<string, unknown> = {};

  for (const [rawKey, rawVal] of Object.entries(inputValues)) {
    const keyLower = rawKey.trim().toLowerCase();
    const field = fields.find(
      (f) => f.id === rawKey || f.name.trim().toLowerCase() === keyLower
    );
    if (!field) continue;

    if (field.type === 'select' && Array.isArray(field.options) && typeof rawVal === 'string') {
      const valLower = rawVal.trim().toLowerCase();
      const opt = field.options.find(
        (o) => o.id === rawVal || o.label.trim().toLowerCase() === valLower
      );
      resolved[field.id] = opt ? opt.id : rawVal;
      continue;
    }

    if (field.type === 'multiSelect' && Array.isArray(field.options)) {
      const arr = Array.isArray(rawVal) ? rawVal : [rawVal];
      resolved[field.id] = arr
        .map((v) => {
          const s = String(v).trim();
          const sLower = s.toLowerCase();
          const opt = field.options!.find(
            (o) => o.id === s || o.label.trim().toLowerCase() === sLower
          );
          return opt ? opt.id : s;
        })
        .filter(Boolean);
      continue;
    }

    if (field.type === 'checkbox') {
      resolved[field.id] = Boolean(rawVal);
      continue;
    }

    if (field.type === 'number') {
      const num = Number(rawVal);
      resolved[field.id] = Number.isFinite(num) ? num : null;
      continue;
    }

    resolved[field.id] = rawVal;
  }

  return resolved;
}

function formatReadableEntityValues(
  fields: WorkspaceFieldDefLike[],
  values: Record<string, unknown> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const vals = values || {};
  for (const field of fields) {
    const v = vals[field.id];
    if (v === undefined || v === null || v === '') continue;
    if (field.type === 'select' && Array.isArray(field.options) && typeof v === 'string') {
      const opt = field.options.find((o) => o.id === v);
      out[field.name] = opt ? opt.label : v;
    } else if (field.type === 'multiSelect' && Array.isArray(field.options) && Array.isArray(v)) {
      out[field.name] = v.map((id) => {
        const opt = field.options!.find((o) => o.id === id);
        return opt ? opt.label : id;
      });
    } else {
      out[field.name] = v;
    }
  }
  return out;
}

export function listAllowedDatabases(userId: string) {
  const ws = loadFullUserWorkspace(userId);
  return ws.databases
    .filter((d) => !isDatabaseRestrictedForAi(d, ws.spaceMap))
    .map((d) => {
      const sp = d.spaceId ? ws.spaceMap.get(d.spaceId) : undefined;
      const fields = Array.isArray(d.fields) ? d.fields : [];
      return {
        id: d.id,
        name: d.name,
        icon: d.icon || '🗄️',
        spaceId: d.spaceId || null,
        spaceName: sp?.name || 'Sem espaço',
        fields: fields.map((f) => ({
          id: f.id,
          name: f.name,
          type: f.type,
          ...(Array.isArray(f.options) && f.options.length > 0
            ? { options: f.options.map((o) => ({ id: o.id, label: o.label })) }
            : {}),
        })),
      };
    });
}

export function queryAllowedEntities(
  userId: string,
  opts: {
    databaseId: string;
    query?: string;
    fieldNameOrId?: string;
    fieldValue?: string;
    limit?: number;
  }
):
  | {
      status: 200;
      database: { id: string; name: string };
      entities: Array<{
        id: string;
        name: string;
        icon: string;
        values: Record<string, unknown>;
        excerpt: string;
        updatedAt: string;
      }>;
    }
  | { status: 403 | 404; error: string } {
  const ws = loadFullUserWorkspace(userId);
  const database = ws.dbMap.get(opts.databaseId);
  if (!database || database.deletedAt) {
    return { status: 404, error: 'Base de dados não encontrada.' };
  }
  if (isDatabaseRestrictedForAi(database, ws.spaceMap)) {
    return { status: 403, error: 'Esta base de dados pertence a um espaço restrito.' };
  }

  const fields = Array.isArray(database.fields) ? database.fields : [];
  const q = (opts.query || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(50, Number(opts.limit || 25) || 25));

  // Optional field filter (resolves both field name/id and option label/id)
  let filterField: WorkspaceFieldDefLike | undefined;
  let filterExpected: string | undefined;
  if (opts.fieldNameOrId && opts.fieldValue !== undefined) {
    const fLower = opts.fieldNameOrId.trim().toLowerCase();
    filterField = fields.find(
      (f) => f.id === opts.fieldNameOrId || f.name.trim().toLowerCase() === fLower
    );
    if (filterField) {
      const vLower = String(opts.fieldValue).trim().toLowerCase();
      if (Array.isArray(filterField.options)) {
        const opt = filterField.options.find(
          (o) => o.id === opts.fieldValue || o.label.trim().toLowerCase() === vLower
        );
        filterExpected = opt ? opt.id : String(opts.fieldValue);
      } else {
        filterExpected = String(opts.fieldValue);
      }
    }
  }

  const matched = ws.entities
    .filter((e) => {
      if (!e || e.databaseId !== database.id) return false;
      if (isEntityRestrictedForAi(e, ws.dbMap, ws.spaceMap)) return false;

      if (filterField && filterExpected !== undefined) {
        const actual = e.values?.[filterField.id];
        if (Array.isArray(actual)) {
          if (!actual.map(String).includes(filterExpected)) return false;
        } else if (String(actual ?? '').toLowerCase() !== filterExpected.toLowerCase()) {
          return false;
        }
      }

      if (q) {
        const hay = `${e.name || ''} ${stripHtmlToPlainText(String(e.content || ''))}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .slice(0, limit)
    .map((e) => ({
      id: e.id,
      name: e.name || 'Sem nome',
      icon: e.icon || database.icon || '🗂️',
      values: formatReadableEntityValues(fields, e.values),
      excerpt: stripHtmlToPlainText(String(e.content || '')).slice(0, 300),
      updatedAt: String(e.updatedAt || e.createdAt || ''),
    }));

  return {
    status: 200,
    database: { id: database.id, name: database.name },
    entities: matched,
  };
}

export function createAllowedEntity(
  userId: string,
  payload: {
    databaseId: string;
    name: string;
    icon?: string;
    values?: Record<string, unknown>;
    markdown?: string;
  }
):
  | { status: 201; entityId: string; name: string; databaseName: string; version: number }
  | { status: 403 | 404; error: string } {
  const ws = loadFullUserWorkspace(userId);
  const database = ws.dbMap.get(payload.databaseId);
  if (!database || database.deletedAt) {
    return { status: 404, error: 'Base de dados não encontrada.' };
  }
  if (isDatabaseRestrictedForAi(database, ws.spaceMap)) {
    return { status: 403, error: 'Esta base de dados pertence a um espaço restrito.' };
  }

  const fields = Array.isArray(database.fields) ? database.fields : [];
  const resolvedValues = resolveEntityFieldValues(fields, payload.values);
  const nowIso = new Date().toISOString();
  const entityId = `ent-gemini-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const newEntity: WorkspaceEntityLike = {
    id: entityId,
    databaseId: database.id,
    name: payload.name.trim(),
    icon: payload.icon || database.icon || '📌',
    values: resolvedValues,
    content: payload.markdown?.trim() ? markdownToZureaHtml(payload.markdown) : '<p></p>',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextEntities = [newEntity, ...ws.entities];
  const version = persistWorkspaceData(userId, ws.version, { ...ws.data, entities: nextEntities });

  return {
    status: 201,
    entityId,
    name: newEntity.name,
    databaseName: database.name,
    version,
  };
}

export function updateAllowedEntity(
  userId: string,
  entityId: string,
  patch: {
    name?: string;
    values?: Record<string, unknown>;
    markdown?: string;
    appendMarkdown?: string;
  }
):
  | { status: 200; entityId: string; name: string; version: number }
  | { status: 403 | 404; error: string } {
  const ws = loadFullUserWorkspace(userId);
  const idx = ws.entities.findIndex((e) => e && e.id === entityId);
  if (idx < 0 || ws.entities[idx].deletedAt) {
    return { status: 404, error: 'Item não encontrado.' };
  }
  const existing = ws.entities[idx];
  if (isEntityRestrictedForAi(existing, ws.dbMap, ws.spaceMap)) {
    return { status: 403, error: 'Este item é restrito ou pertence a um espaço protegido.' };
  }

  const database = ws.dbMap.get(existing.databaseId);
  const fields = Array.isArray(database?.fields) ? database!.fields! : [];
  const resolvedPatchValues = resolveEntityFieldValues(fields, patch.values);

  let nextContent = String(existing.content || '');
  if (typeof patch.markdown === 'string') {
    nextContent = markdownToZureaHtml(patch.markdown);
  } else if (typeof patch.appendMarkdown === 'string' && patch.appendMarkdown.trim()) {
    nextContent = `${nextContent}<hr />${markdownToZureaHtml(patch.appendMarkdown)}`;
  }

  const nowIso = new Date().toISOString();
  const updatedEntity: WorkspaceEntityLike = {
    ...existing,
    ...(patch.name?.trim() ? { name: patch.name.trim() } : {}),
    values: { ...(existing.values || {}), ...resolvedPatchValues },
    content: nextContent,
    updatedAt: nowIso,
  };

  const nextEntities = [...ws.entities];
  nextEntities[idx] = updatedEntity;
  const version = persistWorkspaceData(userId, ws.version, { ...ws.data, entities: nextEntities });

  return {
    status: 200,
    entityId: updatedEntity.id,
    name: updatedEntity.name,
    version,
  };
}
