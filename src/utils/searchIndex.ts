import MiniSearch from 'minisearch';
import {
  Database,
  DatabaseView,
  DocumentItem,
  Entity,
  Whiteboard,
  WorkspaceState,
} from '../types/workspace';
import { stripHtml } from './backlinks';

export type SearchItemKind = 'document' | 'entity' | 'whiteboard' | 'database' | 'view';

interface IndexedSearchDoc {
  key: string;
  kind: SearchItemKind;
  itemId: string;
  title: string;
  body: string;
}

export interface SearchHit {
  key: string;
  kind: SearchItemKind;
  itemId: string;
  title: string;
  snippet?: string;
  score: number;
}

function normalizeTerm(term: string): string {
  return term
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildSnippet(plainBody: string, query: string, maxLen = 115): string | undefined {
  if (!plainBody) return undefined;
  const normBody = normalizeTerm(plainBody);
  const terms = normalizeTerm(query)
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  let matchIdx = -1;
  for (const t of terms) {
    const idx = normBody.indexOf(t);
    if (idx !== -1 && (matchIdx === -1 || idx < matchIdx)) {
      matchIdx = idx;
    }
  }
  if (matchIdx === -1) return undefined;

  const start = Math.max(0, matchIdx - 32);
  const end = Math.min(plainBody.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < plainBody.length ? '…' : '';
  return `${prefix}${plainBody.slice(start, end).trim()}${suffix}`;
}

class WorkspaceSearchIndex {
  private miniSearch: MiniSearch<IndexedSearchDoc>;
  private itemRefs = new Map<string, object>();
  private plainBodies = new Map<string, string>();
  private keysByKind: Record<SearchItemKind, Set<string>> = {
    document: new Set(),
    entity: new Set(),
    whiteboard: new Set(),
    database: new Set(),
    view: new Set(),
  };

  private prevDocs: DocumentItem[] | null = null;
  private prevEntities: Entity[] | null = null;
  private prevWhiteboards: Whiteboard[] | null = null;
  private prevDatabases: Database[] | null = null;
  private prevViews: DatabaseView[] | null = null;

  constructor() {
    this.miniSearch = new MiniSearch<IndexedSearchDoc>({
      idField: 'key',
      fields: ['title', 'body'],
      storeFields: ['kind', 'itemId', 'title'],
      processTerm: (term) => {
        const norm = normalizeTerm(term);
        return norm.length >= 1 ? norm : null;
      },
      searchOptions: {
        boost: { title: 4, body: 1 },
        prefix: true,
        fuzzy: 0.2,
      },
    });
  }

  private upsertEntry(entry: IndexedSearchDoc, sourceRef: object): void {
    const exists = this.itemRefs.has(entry.key);
    if (exists) {
      this.miniSearch.replace(entry);
    } else {
      this.miniSearch.add(entry);
    }
    this.itemRefs.set(entry.key, sourceRef);
    if (entry.body) {
      this.plainBodies.set(entry.key, entry.body);
    } else {
      this.plainBodies.delete(entry.key);
    }
  }

  private removeKey(kind: SearchItemKind, key: string): void {
    if (this.itemRefs.has(key)) {
      try {
        this.miniSearch.discard(key);
      } catch {
        // ignore if already discarded
      }
      this.itemRefs.delete(key);
      this.plainBodies.delete(key);
    }
    this.keysByKind[kind].delete(key);
  }

  private syncCollection<T extends { id: string }>(
    kind: SearchItemKind,
    items: T[],
    isActive: (item: T) => boolean,
    toDoc: (item: T, key: string) => IndexedSearchDoc
  ): void {
    const nextKeys = new Set<string>();

    for (const item of items) {
      if (!isActive(item)) continue;
      const key = `${kind}:${item.id}`;
      nextKeys.add(key);

      if (this.itemRefs.get(key) === item) {
        continue; // Unchanged reference -> O(1) skip
      }

      const entry = toDoc(item, key);
      this.upsertEntry(entry, item);
      this.keysByKind[kind].add(key);
    }

    // Remove deleted or soft-deleted entries
    for (const oldKey of Array.from(this.keysByKind[kind])) {
      if (!nextKeys.has(oldKey)) {
        this.removeKey(kind, oldKey);
      }
    }
  }

  public sync(state: WorkspaceState): void {
    if (this.prevDocs !== state.documents) {
      this.syncCollection(
        'document',
        state.documents,
        (d) => !d.deletedAt,
        (d, key) => ({
          key,
          kind: 'document',
          itemId: d.id,
          title: d.title || 'Untitled',
          body: d.content ? stripHtml(d.content) : '',
        })
      );
      this.prevDocs = state.documents;
    }

    if (this.prevEntities !== state.entities) {
      this.syncCollection(
        'entity',
        state.entities,
        (e) => !e.deletedAt,
        (e, key) => ({
          key,
          kind: 'entity',
          itemId: e.id,
          title: e.name || 'Entity',
          body: e.content ? stripHtml(e.content) : '',
        })
      );
      this.prevEntities = state.entities;
    }

    if (this.prevWhiteboards !== state.whiteboards) {
      this.syncCollection(
        'whiteboard',
        state.whiteboards,
        () => true,
        (wb, key) => ({
          key,
          kind: 'whiteboard',
          itemId: wb.id,
          title: wb.name,
          body: wb.nodes.map((n) => n.text).filter(Boolean).join(' '),
        })
      );
      this.prevWhiteboards = state.whiteboards;
    }

    if (this.prevDatabases !== state.databases) {
      this.syncCollection(
        'database',
        state.databases,
        () => true,
        (db, key) => ({
          key,
          kind: 'database',
          itemId: db.id,
          title: db.name,
          body: db.fields.map((f) => f.name).join(' '),
        })
      );
      this.prevDatabases = state.databases;
    }

    if (this.prevViews !== state.views) {
      this.syncCollection(
        'view',
        state.views,
        () => true,
        (v, key) => ({
          key,
          kind: 'view',
          itemId: v.id,
          title: v.name,
          body: v.type,
        })
      );
      this.prevViews = state.views;
    }
  }

  public search(state: WorkspaceState, query: string, limit = 15): SearchHit[] {
    this.sync(state);
    const trimmed = query.trim();
    if (!trimmed) return [];

    let rawResults = this.miniSearch.search(trimmed, {
      boost: { title: 4, body: 1 },
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
    });

    if (rawResults.length === 0 && trimmed.includes(' ')) {
      rawResults = this.miniSearch.search(trimmed, {
        boost: { title: 4, body: 1 },
        prefix: true,
        fuzzy: 0.2,
        combineWith: 'OR',
      });
    }

    return rawResults.slice(0, limit).map((hit) => {
      const key = String(hit.id);
      const kind = hit.kind as SearchItemKind;
      const itemId = String(hit.itemId);
      const title = String(hit.title);
      const matchedFields = Object.values(hit.match).flat();
      const matchedBody = matchedFields.includes('body');
      const plainBody = this.plainBodies.get(key) ?? '';
      const snippet = matchedBody ? buildSnippet(plainBody, trimmed) : undefined;

      return {
        key,
        kind,
        itemId,
        title,
        snippet,
        score: hit.score,
      };
    });
  }
}

const singletonIndex = new WorkspaceSearchIndex();

export function syncWorkspaceSearchIndex(state: WorkspaceState): void {
  singletonIndex.sync(state);
}

export function searchWorkspace(
  state: WorkspaceState,
  query: string,
  limit = 15
): SearchHit[] {
  return singletonIndex.search(state, query, limit);
}
