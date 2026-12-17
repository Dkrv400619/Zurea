import { create } from 'zustand';
import {
  DocProperty,
  DocumentEditLogAction,
  DocumentEditLogEntry,
  DocumentItem,
  DocumentVersion,
  FavoriteRef,
  InboxItem,
  InlineCommentThread,
  Space,
  UserTemplate,
  Whiteboard,
} from '../../types/workspace';
import { uid } from '../../utils/id';
import { pickDefaultIcon } from '../../utils/iconLibrary';
import { markdownToHtml } from '../../utils/backlinks';
import { commitWorkspaceMutation } from './syncBridge';
import { useNavigationStore } from './useNavigationStore';

const MAX_EDIT_LOG_ENTRIES = 40;
const EDIT_LOG_COALESCE_MS = 5 * 60 * 1000;

function countHtmlWords(html: string): number {
  const plain = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .trim();
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

function appendEditLog(
  existing: DocumentEditLogEntry[] | undefined,
  action: DocumentEditLogAction,
  summary: string,
  timestamp: string,
  wordDelta?: number
): DocumentEditLogEntry[] {
  const list = [...(existing ?? [])];
  const latest = list[0];
  if (
    action === 'edited' &&
    latest &&
    latest.action === 'edited' &&
    Math.abs(new Date(timestamp).getTime() - new Date(latest.timestamp).getTime()) < EDIT_LOG_COALESCE_MS
  ) {
    const mergedDelta = (latest.wordDelta ?? 0) + (wordDelta ?? 0);
    const deltaLabel =
      mergedDelta > 0
        ? ` (+${mergedDelta} pal.)`
        : mergedDelta < 0
          ? ` (${mergedDelta} pal.)`
          : '';
    list[0] = {
      ...latest,
      timestamp,
      wordDelta: mergedDelta,
      summary: `Conteúdo editado${deltaLabel}`,
    };
    return list;
  }

  list.unshift({
    id: uid('log'),
    timestamp,
    action,
    summary,
    wordDelta,
  });
  return list.slice(0, MAX_EDIT_LOG_ENTRIES);
}

export function getLocalDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateStr(dt);
}

export function formatDailyNoteTitlePtBr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekdayRaw = dt.toLocaleDateString('pt-BR', { weekday: 'long' });
  const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);
  return `${dateStr} — ${weekday}`;
}

function normalizeSpaceName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export interface KnowledgeSliceData {
  spaces: Space[];
  documents: DocumentItem[];
  whiteboards: Whiteboard[];
  comments: Record<string, InlineCommentThread[]>;
  customTemplates: UserTemplate[];
  favorites: FavoriteRef[];
  inbox: InboxItem[];
}

export interface KnowledgeStoreState extends KnowledgeSliceData {
  hydrateKnowledge: (data: KnowledgeSliceData) => void;

  // Spaces & Templates
  createSpace: (name: string, icon?: string, color?: string, parentSpaceId?: string | null) => Space;
  renameSpace: (spaceId: string, name: string) => void;
  updateSpace: (
    spaceId: string,
    patch: Partial<
      Pick<
        Space,
        | 'name'
        | 'icon'
        | 'color'
        | 'parentSpaceId'
        | 'coverUrl'
        | 'defaultProperties'
        | 'defaultViewMode'
        | 'defaultViewId'
        | 'cardPreview'
        | 'cardSize'
        | 'showPageIcon'
        | 'isHidden'
        | 'isLocked'
        | 'order'
        | 'isFavorite'
      >
    >
  ) => void;
  reorderSpaces: (sourceSpaceId: string, targetSpaceId: string) => void;
  createUserTemplate: (tpl: Omit<UserTemplate, 'id' | 'createdAt' | 'updatedAt'>) => UserTemplate;
  updateUserTemplate: (id: string, patch: Partial<Omit<UserTemplate, 'id' | 'createdAt'>>) => void;
  deleteUserTemplate: (id: string) => void;
  applyUserTemplate: (templateId: string, spaceId: string | null) => DocumentItem | null;

  // Documents
  createDocument: (
    spaceId: string | null,
    title?: string,
    icon?: string,
    parentId?: string | null,
    options?: { navigate?: boolean }
  ) => DocumentItem;
  moveDocument: (docId: string, targetSpaceId: string | null, targetParentId: string | null) => void;
  duplicateDocument: (docId: string) => DocumentItem | null;
  copyDocumentToPrivate: (docId: string) => DocumentItem | null;
  importMarkdownDocument: (spaceId: string | null, filename: string, mdContent: string) => DocumentItem;
  openOrCreateDailyNote: (
    dateStr?: string,
    options?: { navigate?: boolean; preferredSpaceId?: string | null }
  ) => DocumentItem;
  appendToDailyNote: (
    htmlBlock: string,
    dateStr?: string,
    preferredSpaceId?: string | null
  ) => DocumentItem;
  captureToInboxSpace: (title: string, htmlContent: string) => DocumentItem;
  updateDocument: (
    id: string,
    patch: Partial<
      Pick<
        DocumentItem,
        | 'title'
        | 'icon'
        | 'coverUrl'
        | 'cover'
        | 'displayPrefs'
        | 'properties'
        | 'childViewMode'
        | 'cardPreview'
        | 'cardSize'
        | 'content'
        | 'mermaidCode'
      >
    >
  ) => void;
  updateDocumentContent: (id: string, content: string) => void;
  saveDocumentVersion: (docId: string, label?: string) => void;
  restoreDocumentVersion: (docId: string, versionId: string) => void;
  deleteDocumentVersion: (docId: string, versionId: string) => void;
  deleteDocument: (id: string) => void;
  restoreDocument: (id: string) => void;
  purgeDocument: (id: string) => void;

  // Whiteboards
  createWhiteboard: (spaceId: string, name?: string) => Whiteboard;
  updateWhiteboard: (id: string, patch: Partial<Whiteboard>) => void;
  moveWhiteboardToSpace: (wbId: string, targetSpaceId: string) => void;
  duplicateWhiteboard: (wbId: string) => Whiteboard | null;
  deleteWhiteboard: (id: string) => void;

  // Favorites & Inbox
  isFavorite: (ref: FavoriteRef) => boolean;
  toggleFavorite: (ref: FavoriteRef) => void;
  markInboxRead: (id: string) => void;
  markAllInboxRead: () => void;
  deleteInboxItem: (id: string) => void;

  // Inline Comments
  addCommentThread: (docKey: string, quote: string, firstText: string, authorName?: string) => InlineCommentThread;
  addCommentReply: (docKey: string, threadId: string, text: string, authorName?: string) => void;
  toggleResolveCommentThread: (docKey: string, threadId: string) => void;
  deleteCommentThread: (docKey: string, threadId: string) => void;

  // Internal cross-store helpers (used by DatabaseStore / WorkspaceSyncStore without double-committing)
  _pushInboxRaw: (items: InboxItem[]) => void;
  _removeFavoritesRaw: (predicate: (f: FavoriteRef) => boolean) => void;
  _cleanupWhiteboardsForEntitiesRaw: (removedEntityIds: Set<string>) => void;
  _purgeDeletedDocumentsRaw: () => void;
}

export const useKnowledgeStore = create<KnowledgeStoreState>((set, get) => ({
  spaces: [],
  documents: [],
  whiteboards: [],
  comments: {},
  customTemplates: [],
  favorites: [],
  inbox: [],

  hydrateKnowledge: (data) =>
    set({
      spaces: [...data.spaces],
      documents: [...data.documents],
      whiteboards: [...data.whiteboards],
      comments: { ...data.comments },
      customTemplates: [...data.customTemplates],
      favorites: [...data.favorites],
      inbox: [...data.inbox],
    }),

  createSpace: (name, icon, color = '#C86D20', parentSpaceId = null) => {
    const cleanName = name.trim() || 'New Space';
    const space: Space = {
      id: uid('space'),
      parentSpaceId: parentSpaceId ?? null,
      name: cleanName,
      icon: icon && icon !== '📁' ? icon : pickDefaultIcon('space', cleanName),
      color,
      createdAt: new Date().toISOString(),
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ spaces: [...s.spaces, space] }));
    });
    return space;
  },

  renameSpace: (spaceId, name) => {
    const clean = name.trim();
    if (!clean) return;
    commitWorkspaceMutation(() => {
      set((s) => ({
        spaces: s.spaces.map((sp) => (sp.id === spaceId ? { ...sp, name: clean } : sp)),
      }));
    });
  },

  updateSpace: (spaceId, patch) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        spaces: s.spaces.map((sp) => (sp.id === spaceId ? { ...sp, ...patch } : sp)),
      }));
    });
  },

  reorderSpaces: (sourceSpaceId, targetSpaceId) => {
    if (sourceSpaceId === targetSpaceId) return;
    commitWorkspaceMutation(() => {
      const list = [...get().spaces];
      const fromIdx = list.findIndex((s) => s.id === sourceSpaceId);
      const toIdx = list.findIndex((s) => s.id === targetSpaceId);
      if (fromIdx < 0 || toIdx < 0) return false;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      set({ spaces: list });
    });
  },

  createUserTemplate: (tpl) => {
    const now = new Date().toISOString();
    const created: UserTemplate = {
      ...tpl,
      icon: tpl.icon || pickDefaultIcon('template', tpl.name),
      id: uid('utpl'),
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ customTemplates: [...s.customTemplates, created] }));
    });
    return created;
  },

  updateUserTemplate: (id, patch) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      set((s) => ({
        customTemplates: s.customTemplates.map((t) =>
          t.id === id ? { ...t, ...patch, updatedAt: now } : t
        ),
      }));
    });
  },

  deleteUserTemplate: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        customTemplates: s.customTemplates.filter((t) => t.id !== id),
      }));
    });
  },

  applyUserTemplate: (templateId, spaceId) => {
    const tpl = get().customTemplates.find((t) => t.id === templateId);
    if (!tpl) return null;
    const now = new Date().toISOString();
    const doc: DocumentItem = {
      id: uid('doc'),
      spaceId,
      title: tpl.name,
      icon: tpl.icon || '📄',
      content: tpl.content || '<p></p>',
      isPrivate: spaceId === null,
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ documents: [...s.documents, doc] }));
    });
    useNavigationStore.getState().setRoute({ page: 'document', id: doc.id });
    return doc;
  },

  createDocument: (
    spaceId,
    title = 'New document',
    icon,
    parentId = null,
    options
  ) => {
    const resolvedIcon = icon && icon !== '📄' ? icon : pickDefaultIcon('document', title);
    const now = new Date().toISOString();
    const docId = uid('doc');

    const buildInheritedProps = (docs: DocumentItem[], spaces: Space[]): DocProperty[] => {
      const result: DocProperty[] = [];
      const seenNames = new Set<string>();
      const pushFrom = (props: DocProperty[] | undefined, sourceLabel: string) => {
        if (!props || props.length === 0) return;
        for (const p of props) {
          const key = p.name.trim().toLowerCase();
          if (!key || seenNames.has(key)) continue;
          seenNames.add(key);
          result.push({
            id: uid('dprop'),
            name: p.name,
            type: p.type,
            value: p.type === 'multi-select' ? [] : p.type === 'checkbox' ? false : null,
            options: p.options ? p.options.map((o) => ({ ...o })) : undefined,
            inheritedFrom: p.inheritedFrom ?? sourceLabel,
          });
        }
      };

      if (parentId) {
        const parentDoc = docs.find((d) => d.id === parentId && !d.deletedAt);
        if (parentDoc) {
          pushFrom(parentDoc.properties, parentDoc.title || 'Página pai');
        }
      }

      if (spaceId) {
        let cur = spaces.find((s) => s.id === spaceId);
        const guard = new Set<string>();
        while (cur && !guard.has(cur.id)) {
          guard.add(cur.id);
          pushFrom(cur.defaultProperties, cur.name);
          cur = cur.parentSpaceId
            ? spaces.find((s) => s.id === cur!.parentSpaceId)
            : undefined;
        }
      }

      return result;
    };

    const baseDoc: DocumentItem = {
      id: docId,
      spaceId,
      parentId,
      title,
      icon: resolvedIcon,
      content: '<p></p>',
      isPrivate: spaceId === null,
      createdAt: now,
      updatedAt: now,
    };

    commitWorkspaceMutation(() => {
      set((s) => {
        const inherited = buildInheritedProps(s.documents, s.spaces);
        const finalDoc: DocumentItem =
          inherited.length > 0 ? { ...baseDoc, properties: inherited } : baseDoc;
        return {
          documents: [...s.documents, finalDoc],
          inbox: [
            {
              id: uid('inbox'),
              title: `Documento criado: ${title}`,
              description: spaceId
                ? 'Adicionado ao Space do workspace.'
                : 'Adicionado aos seus documentos privados.',
              targetRoute: { page: 'document' as const, id: finalDoc.id },
              read: true,
              createdAt: now,
            },
            ...s.inbox,
          ].slice(0, 50),
        };
      });
    });

    if (options?.navigate !== false) {
      useNavigationStore.getState().setRoute({ page: 'document', id: baseDoc.id });
    }
    return baseDoc;
  },

  moveDocument: (docId, targetSpaceId, targetParentId) => {
    if (docId === targetParentId) return;
    commitWorkspaceMutation(() => {
      const docs = get().documents;
      let cursor = targetParentId;
      while (cursor) {
        if (cursor === docId) return false;
        cursor = docs.find((d) => d.id === cursor)?.parentId ?? null;
      }
      const now = new Date().toISOString();
      set({
        documents: docs.map((d) =>
          d.id === docId
            ? {
                ...d,
                spaceId: targetSpaceId,
                parentId: targetParentId,
                isPrivate: targetSpaceId === null,
                updatedAt: now,
              }
            : d
        ),
      });
    });
  },

  duplicateDocument: (docId) => {
    const orig = get().documents.find((d) => d.id === docId);
    if (!orig) return null;
    const now = new Date().toISOString();
    const copy: DocumentItem = {
      ...orig,
      id: uid('doc'),
      title: `${orig.title || 'Sem título'} (cópia)`,
      properties: orig.properties
        ? orig.properties.map((p) => ({
            ...p,
            id: uid('dprop'),
            value: Array.isArray(p.value) ? [...p.value] : p.value,
            options: p.options ? p.options.map((o) => ({ ...o })) : undefined,
          }))
        : undefined,
      versions: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: undefined,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ documents: [...s.documents, copy] }));
    });
    useNavigationStore.getState().setRoute({ page: 'document', id: copy.id });
    return copy;
  },

  copyDocumentToPrivate: (docId) => {
    const orig = get().documents.find((d) => d.id === docId);
    if (!orig) return null;
    const now = new Date().toISOString();
    const copy: DocumentItem = {
      ...orig,
      id: uid('doc'),
      spaceId: null,
      parentId: null,
      isPrivate: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: undefined,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ documents: [...s.documents, copy] }));
    });
    useNavigationStore.getState().setRoute({ page: 'document', id: copy.id });
    return copy;
  },

  importMarkdownDocument: (spaceId, filename, mdContent) => {
    const now = new Date().toISOString();
    const title = filename.replace(/\.md$/i, '') || 'Imported Note';
    const doc: DocumentItem = {
      id: uid('doc'),
      spaceId,
      title,
      icon: '📝',
      content: markdownToHtml(mdContent),
      isPrivate: spaceId === null,
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ documents: [...s.documents, doc] }));
    });
    useNavigationStore.getState().setRoute({ page: 'document', id: doc.id });
    return doc;
  },

  openOrCreateDailyNote: (dateStr, options) => {
    const targetDate = dateStr || getLocalDateStr();
    const existing = get().documents.find(
      (d) => !d.deletedAt && d.isDailyNote && d.dailyDate === targetDate
    );
    if (existing) {
      if (options?.navigate !== false) {
        useNavigationStore.getState().setRoute({ page: 'document', id: existing.id });
      }
      return existing;
    }

    const now = new Date().toISOString();
    const title = formatDailyNoteTitlePtBr(targetDate);
    let createdDoc!: DocumentItem;

    commitWorkspaceMutation(() => {
      const s = get();
      let targetSpaceId: string | null = null;
      let nextSpaces = s.spaces;

      if (options?.preferredSpaceId && s.spaces.some((sp) => sp.id === options.preferredSpaceId)) {
        targetSpaceId = options.preferredSpaceId;
      } else {
        const diarySpace = s.spaces.find((sp) => normalizeSpaceName(sp.name) === 'diario');
        if (diarySpace) {
          targetSpaceId = diarySpace.id;
        } else {
          const newDiary: Space = {
            id: uid('space'),
            parentSpaceId: null,
            name: 'Diário',
            icon: '📅',
            color: '#D97706',
            createdAt: now,
          };
          nextSpaces = [...s.spaces, newDiary];
          targetSpaceId = newDiary.id;
        }
      }

      createdDoc = {
        id: uid('doc'),
        spaceId: targetSpaceId,
        title,
        icon: '📅',
        isPrivate: targetSpaceId === null,
        isDailyNote: true,
        dailyDate: targetDate,
        createdAt: now,
        updatedAt: now,
        content: [
          `<h2>🎯 Prioridades do Dia</h2>`,
          `<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p></p></div></li></ul>`,
          `<h2>⚡ Registro Rápido</h2>`,
          `<p></p>`,
          `<h2>🔍 Revisão</h2>`,
          `<p></p>`,
        ].join(''),
      };

      set({
        spaces: nextSpaces,
        documents: [...s.documents, createdDoc],
      });
    });

    if (options?.navigate !== false) {
      useNavigationStore.getState().setRoute({ page: 'document', id: createdDoc.id });
    }
    return createdDoc;
  },

  appendToDailyNote: (htmlBlock, dateStr, preferredSpaceId) => {
    const doc = get().openOrCreateDailyNote(dateStr, {
      navigate: false,
      preferredSpaceId,
    });
    const now = new Date().toISOString();
    let updatedDoc: DocumentItem = doc;
    commitWorkspaceMutation(
      () => {
        set((s) => ({
          documents: s.documents.map((d) => {
            if (d.id !== doc.id) return d;
            const current = d.content || '';
            const nextContent = `${current}${htmlBlock}`;
            updatedDoc = { ...d, content: nextContent, updatedAt: now };
            return updatedDoc;
          }),
        }));
      },
      { recordHistory: false }
    );
    return updatedDoc;
  },

  captureToInboxSpace: (title, htmlContent) => {
    const now = new Date().toISOString();
    let createdDoc!: DocumentItem;
    commitWorkspaceMutation(() => {
      const s = get();
      let inboxSpace = s.spaces.find((sp) => normalizeSpaceName(sp.name) === 'inbox');
      let nextSpaces = s.spaces;
      if (!inboxSpace) {
        inboxSpace = {
          id: uid('space'),
          parentSpaceId: null,
          name: 'Inbox',
          icon: '📥',
          color: '#3B82F6',
          createdAt: now,
        };
        nextSpaces = [...s.spaces, inboxSpace];
      }
      createdDoc = {
        id: uid('doc'),
        spaceId: inboxSpace.id,
        title: title.trim() || `Captura — ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
        icon: '⚡',
        isPrivate: false,
        content: htmlContent || '<p></p>',
        createdAt: now,
        updatedAt: now,
      };
      set({
        spaces: nextSpaces,
        documents: [...s.documents, createdDoc],
      });
    });
    return createdDoc;
  },

  updateDocument: (id, patch) => {
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const isContentEdit =
      patch.title !== undefined ||
      patch.content !== undefined ||
      patch.properties !== undefined;

    // Continuous rich-text content edits rely on TipTap's internal history, not global Undo stack
    const patchKeys = Object.keys(patch);
    const isContinuousTextOnly =
      patchKeys.length > 0 &&
      patchKeys.every((k) => k === 'content' || k === 'mermaidCode');

    commitWorkspaceMutation(
      () => {
        set((s) => ({
          documents: s.documents.map((d) => {
            if (d.id !== id) return d;
            const nextDoc: DocumentItem = { ...d, ...patch, updatedAt: now };

            // Build concise edit log entry
            let editLog = d.editLog;
            if (patch.title !== undefined && patch.title !== d.title) {
              editLog = appendEditLog(
                editLog,
                'renamed',
                `Título alterado para "${patch.title || 'Sem título'}"`,
                now
              );
            } else if (patch.content !== undefined && patch.content !== d.content) {
              const delta = countHtmlWords(patch.content) - countHtmlWords(d.content);
              const deltaLabel =
                delta > 0 ? ` (+${delta} pal.)` : delta < 0 ? ` (${delta} pal.)` : '';
              editLog = appendEditLog(
                editLog,
                'edited',
                `Conteúdo editado${deltaLabel}`,
                now,
                delta
              );
            } else if (patch.properties !== undefined) {
              editLog = appendEditLog(editLog, 'properties', 'Propriedades atualizadas', now);
            } else if (patch.cover !== undefined || patch.coverUrl !== undefined) {
              editLog = appendEditLog(
                editLog,
                'cover',
                patch.cover === undefined && patch.coverUrl === undefined
                  ? 'Capa removida'
                  : 'Capa atualizada',
                now
              );
            }

            if (!isContentEdit) return { ...nextDoc, editLog };

            let versions: DocumentVersion[] = [...(d.versions ?? [])];

            const prevDate = (d.updatedAt || d.createdAt || now).slice(0, 10);
            if (prevDate !== today && !versions.some((v) => v.date === prevDate && !v.manual)) {
              versions.unshift({
                id: uid('ver'),
                date: prevDate,
                savedAt: d.updatedAt || now,
                title: d.title,
                content: d.content,
                properties: d.properties ? d.properties.map((p) => ({ ...p })) : undefined,
              });
            }

            const todayIdx = versions.findIndex((v) => v.date === today && !v.manual);
            const todaySnap: DocumentVersion = {
              id: todayIdx >= 0 ? versions[todayIdx].id : uid('ver'),
              date: today,
              savedAt: now,
              title: nextDoc.title,
              content: nextDoc.content,
              properties: nextDoc.properties ? nextDoc.properties.map((p) => ({ ...p })) : undefined,
            };
            if (todayIdx >= 0) {
              versions[todayIdx] = todaySnap;
            } else {
              versions.unshift(todaySnap);
            }

            versions = versions
              .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
              .slice(0, 15);

            return { ...nextDoc, versions, editLog };
          }),
        }));
      },
      { recordHistory: !isContinuousTextOnly }
    );
  },

  updateDocumentContent: (id, content) => {
    get().updateDocument(id, { content });
  },

  saveDocumentVersion: (docId, label) => {
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const snapLabel = label?.trim() || 'Ponto de restauração';
    commitWorkspaceMutation(() => {
      set((s) => ({
        documents: s.documents.map((d) => {
          if (d.id !== docId) return d;
          const snap: DocumentVersion = {
            id: uid('ver'),
            date: today,
            savedAt: now,
            title: d.title,
            content: d.content,
            properties: d.properties ? d.properties.map((p) => ({ ...p })) : undefined,
            manual: true,
            label: snapLabel,
          };
          const versions = [snap, ...(d.versions ?? [])].slice(0, 15);
          const editLog = appendEditLog(
            d.editLog,
            'snapshot',
            `Versão manual salva: "${snapLabel}"`,
            now
          );
          return { ...d, versions, editLog, updatedAt: now };
        }),
      }));
    });
  },

  restoreDocumentVersion: (docId, versionId) => {
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    commitWorkspaceMutation(() => {
      set((s) => ({
        documents: s.documents.map((d) => {
          if (d.id !== docId) return d;
          const target = (d.versions ?? []).find((v) => v.id === versionId);
          if (!target) return d;
          const backupSnap: DocumentVersion = {
            id: uid('ver'),
            date: today,
            savedAt: now,
            title: d.title,
            content: d.content,
            properties: d.properties ? d.properties.map((p) => ({ ...p })) : undefined,
            manual: true,
            label: 'Backup antes de restaurar',
          };
          const versions = [backupSnap, ...(d.versions ?? [])].slice(0, 15);
          const restoredDate = new Date(target.savedAt).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          });
          const editLog = appendEditLog(
            d.editLog,
            'restored',
            `Restaurada para versão de ${restoredDate}`,
            now
          );
          return {
            ...d,
            title: target.title,
            content: target.content,
            properties: target.properties
              ? target.properties.map((p) => ({ ...p }))
              : d.properties,
            updatedAt: now,
            versions,
            editLog,
          };
        }),
      }));
    });
  },

  deleteDocumentVersion: (docId, versionId) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      set((s) => ({
        documents: s.documents.map((d) => {
          if (d.id !== docId) return d;
          return {
            ...d,
            versions: (d.versions ?? []).filter((v) => v.id !== versionId),
            updatedAt: now,
          };
        }),
      }));
    });
  },

  deleteDocument: (id) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      set((s) => ({
        documents: s.documents.map((d) => (d.id === id ? { ...d, deletedAt: now } : d)),
        favorites: s.favorites.filter((f) => !(f.kind === 'document' && f.id === id)),
      }));
    });
    useNavigationStore.getState().setRoute({ page: 'home' });
  },

  restoreDocument: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        documents: s.documents.map((d) => (d.id === id ? { ...d, deletedAt: undefined } : d)),
      }));
    });
  },

  purgeDocument: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        documents: s.documents.filter((d) => d.id !== id),
      }));
    });
  },

  createWhiteboard: (spaceId, name = 'New Whiteboard') => {
    const now = new Date().toISOString();
    const wb: Whiteboard = {
      id: uid('wb'),
      spaceId,
      name,
      icon: '🎨',
      nodes: [
        {
          id: uid('wn'),
          type: 'sticky',
          x: 120,
          y: 120,
          width: 210,
          height: 120,
          text: '💡 Arraste este bloco ou adicione novos cartões acima!',
          color: '#FEF3C7',
        },
      ],
      edges: [],
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ whiteboards: [...s.whiteboards, wb] }));
    });
    useNavigationStore.getState().setRoute({ page: 'whiteboard', id: wb.id });
    return wb;
  },

  updateWhiteboard: (id, patch) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      set((s) => ({
        whiteboards: s.whiteboards.map((w) =>
          w.id === id ? { ...w, ...patch, updatedAt: now } : w
        ),
      }));
    });
  },

  moveWhiteboardToSpace: (wbId, targetSpaceId) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        whiteboards: s.whiteboards.map((w) =>
          w.id === wbId ? { ...w, spaceId: targetSpaceId } : w
        ),
      }));
    });
  },

  duplicateWhiteboard: (wbId) => {
    const orig = get().whiteboards.find((w) => w.id === wbId);
    if (!orig) return null;
    const now = new Date().toISOString();
    const copy: Whiteboard = {
      ...orig,
      id: uid('wb'),
      name: `${orig.name} (copy)`,
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ whiteboards: [...s.whiteboards, copy] }));
    });
    useNavigationStore.getState().setRoute({ page: 'whiteboard', id: copy.id });
    return copy;
  },

  deleteWhiteboard: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        whiteboards: s.whiteboards.filter((w) => w.id !== id),
        favorites: s.favorites.filter((f) => !(f.kind === 'whiteboard' && f.id === id)),
      }));
    });
    useNavigationStore.getState().setRoute({ page: 'home' });
  },

  isFavorite: (ref) =>
    get().favorites.some((f) => f.kind === ref.kind && f.id === ref.id),

  toggleFavorite: (ref) => {
    commitWorkspaceMutation(() => {
      set((s) => {
        const exists = s.favorites.some((f) => f.kind === ref.kind && f.id === ref.id);
        return {
          favorites: exists
            ? s.favorites.filter((f) => !(f.kind === ref.kind && f.id === ref.id))
            : [...s.favorites, ref],
        };
      });
    });
  },

  markInboxRead: (id) => {
    commitWorkspaceMutation(
      () => {
        set((s) => ({
          inbox: s.inbox.map((item) => (item.id === id ? { ...item, read: true } : item)),
        }));
      },
      { recordHistory: false }
    );
  },

  markAllInboxRead: () => {
    commitWorkspaceMutation(
      () => {
        set((s) => ({
          inbox: s.inbox.map((item) => ({ ...item, read: true })),
        }));
      },
      { recordHistory: false }
    );
  },

  deleteInboxItem: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        inbox: s.inbox.filter((item) => item.id !== id),
      }));
    });
  },

  addCommentThread: (docKey, quote, firstText, authorName = 'Você') => {
    const now = new Date().toISOString();
    const author = authorName || 'Você';
    const initials =
      author
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('') || 'VC';
    const thread: InlineCommentThread = {
      id: uid('cmt'),
      docKey,
      quote: quote.trim().slice(0, 260) || 'Bloco comentado',
      resolved: false,
      replies: [
        {
          id: uid('rep'),
          author,
          initials,
          text: firstText.trim(),
          createdAt: now,
        },
      ],
      createdAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => {
        const existing = s.comments[docKey] ?? [];
        return {
          comments: {
            ...s.comments,
            [docKey]: [thread, ...existing],
          },
        };
      });
    });
    return thread;
  },

  addCommentReply: (docKey, threadId, text, authorName = 'Você') => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const author = authorName || 'Você';
    const initials =
      author
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('') || 'VC';
    commitWorkspaceMutation(() => {
      set((s) => {
        const list = s.comments[docKey] ?? [];
        return {
          comments: {
            ...s.comments,
            [docKey]: list.map((t) =>
              t.id === threadId
                ? {
                    ...t,
                    replies: [
                      ...t.replies,
                      { id: uid('rep'), author, initials, text: trimmed, createdAt: now },
                    ],
                  }
                : t
            ),
          },
        };
      });
    });
  },

  toggleResolveCommentThread: (docKey, threadId) => {
    commitWorkspaceMutation(() => {
      set((s) => {
        const list = s.comments[docKey] ?? [];
        return {
          comments: {
            ...s.comments,
            [docKey]: list.map((t) =>
              t.id === threadId ? { ...t, resolved: !t.resolved } : t
            ),
          },
        };
      });
    });
  },

  deleteCommentThread: (docKey, threadId) => {
    commitWorkspaceMutation(() => {
      set((s) => {
        const list = s.comments[docKey] ?? [];
        return {
          comments: {
            ...s.comments,
            [docKey]: list.filter((t) => t.id !== threadId),
          },
        };
      });
    });
  },

  _pushInboxRaw: (items) => {
    if (items.length === 0) return;
    set((s) => ({ inbox: [...items, ...s.inbox].slice(0, 50) }));
  },

  _removeFavoritesRaw: (predicate) => {
    set((s) => {
      const next = s.favorites.filter((f) => !predicate(f));
      return next.length === s.favorites.length ? s : { favorites: next };
    });
  },

  _cleanupWhiteboardsForEntitiesRaw: (removedEntityIds) => {
    if (removedEntityIds.size === 0) return;
    set((s) => {
      let anyChanged = false;
      const nextWhiteboards = s.whiteboards.map((wb) => {
        const removedNodeIds = new Set(
          wb.nodes
            .filter((n) => n.entityId && removedEntityIds.has(n.entityId))
            .map((n) => n.id)
        );
        if (removedNodeIds.size === 0) return wb;
        anyChanged = true;
        return {
          ...wb,
          nodes: wb.nodes.filter((n) => !removedNodeIds.has(n.id)),
          edges: wb.edges.filter(
            (edge) =>
              !removedNodeIds.has(edge.fromNodeId) && !removedNodeIds.has(edge.toNodeId)
          ),
        };
      });
      return anyChanged ? { whiteboards: nextWhiteboards } : s;
    });
  },

  _purgeDeletedDocumentsRaw: () => {
    set((s) => ({
      documents: s.documents.filter((d) => !d.deletedAt),
    }));
  },
}));
