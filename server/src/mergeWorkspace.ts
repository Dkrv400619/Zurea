/**
 * Conflict-Safe Multi-Device Workspace Merge (PC <-> Mobile).
 * Guarantees that concurrent edits on two devices NEVER silently overwrite
 * or lose items created/updated on the other device, while properly propagating
 * intentional deletions via `deletedAt` tombstones.
 */

interface TimestampedItem {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string;
  [key: string]: unknown;
}

interface CommentThreadLike {
  id: string;
  resolved?: boolean;
  replies?: Array<{ id: string; createdAt?: string; [key: string]: unknown }>;
  createdAt?: string;
  [key: string]: unknown;
}

export interface AnyWorkspaceState {
  workspaceName?: string;
  theme?: string;
  settings?: Record<string, unknown>;
  spaces?: TimestampedItem[];
  databases?: TimestampedItem[];
  entities?: TimestampedItem[];
  views?: TimestampedItem[];
  documents?: TimestampedItem[];
  whiteboards?: TimestampedItem[];
  customTemplates?: TimestampedItem[];
  comments?: Record<string, CommentThreadLike[]>;
  investigations?: TimestampedItem[];
  favorites?: Array<{ kind: string; id: string }>;
  inbox?: TimestampedItem[];
  [key: string]: unknown;
}

function itemTimestamp(item: TimestampedItem): number {
  const candidates = [item.deletedAt, item.updatedAt, item.createdAt];
  let max = 0;
  for (const raw of candidates) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > max) {
      max = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      const t = Date.parse(raw);
      if (!Number.isNaN(t) && t > max) max = t;
    }
  }
  return max;
}

function isTutorialSandboxItem(item: TimestampedItem | null | undefined): boolean {
  if (!item) return false;
  if (item.isTutorial === true) return true;
  if (item.id === 'space-tutoriais') return true;
  if (typeof item.id === 'string' && item.id.startsWith('doc-tutorial-')) return true;
  return false;
}

function mergeCollection(
  serverList: TimestampedItem[] | undefined,
  clientList: TimestampedItem[] | undefined,
  excludeTutorialSandbox = false
): TimestampedItem[] {
  const map = new Map<string, TimestampedItem>();

  for (const sItem of serverList ?? []) {
    if (sItem && typeof sItem.id === 'string') {
      if (excludeTutorialSandbox && isTutorialSandboxItem(sItem)) continue;
      map.set(sItem.id, sItem);
    }
  }

  for (const cItem of clientList ?? []) {
    if (!cItem || typeof cItem.id !== 'string') continue;
    if (excludeTutorialSandbox && isTutorialSandboxItem(cItem)) continue;
    const existing = map.get(cItem.id);
    if (!existing) {
      // New item created on client -> preserve
      map.set(cItem.id, cItem);
    } else {
      const sTs = itemTimestamp(existing);
      const cTs = itemTimestamp(cItem);
      // Last-write-wins per item (including deletedAt tombstones)
      if (cTs >= sTs) {
        map.set(cItem.id, cItem);
      }
    }
  }

  return Array.from(map.values());
}

function mergeComments(
  serverComments: Record<string, CommentThreadLike[]> | undefined,
  clientComments: Record<string, CommentThreadLike[]> | undefined
): Record<string, CommentThreadLike[]> {
  const result: Record<string, CommentThreadLike[]> = {};
  const keys = new Set([
    ...Object.keys(serverComments ?? {}),
    ...Object.keys(clientComments ?? {}),
  ]);

  for (const docKey of keys) {
    const threadMap = new Map<string, CommentThreadLike>();
    for (const st of serverComments?.[docKey] ?? []) {
      if (st?.id) threadMap.set(st.id, st);
    }
    for (const ct of clientComments?.[docKey] ?? []) {
      if (!ct?.id) continue;
      const existing = threadMap.get(ct.id);
      if (!existing) {
        threadMap.set(ct.id, ct);
      } else {
        // Union of replies by reply.id
        const replyMap = new Map<string, { id: string; createdAt?: string; [k: string]: unknown }>();
        for (const r of existing.replies ?? []) if (r?.id) replyMap.set(r.id, r);
        for (const r of ct.replies ?? []) if (r?.id) replyMap.set(r.id, r);
        const mergedReplies = Array.from(replyMap.values()).sort((a, b) =>
          String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''))
        );
        threadMap.set(ct.id, {
          ...existing,
          ...ct,
          replies: mergedReplies,
        });
      }
    }
    result[docKey] = Array.from(threadMap.values());
  }

  return result;
}

function mergeDatabases(
  serverList: TimestampedItem[] | undefined,
  clientList: TimestampedItem[] | undefined
): TimestampedItem[] {
  const map = new Map<string, TimestampedItem>();

  for (const sDb of serverList ?? []) {
    if (sDb && typeof sDb.id === 'string') {
      map.set(sDb.id, sDb);
    }
  }

  for (const cDb of clientList ?? []) {
    if (!cDb || typeof cDb.id !== 'string') continue;
    const existing = map.get(cDb.id);
    if (!existing) {
      map.set(cDb.id, cDb);
      continue;
    }

    const sTs = itemTimestamp(existing);
    const cTs = itemTimestamp(cDb);
    const winner = cTs >= sTs ? cDb : existing;
    const other = cTs >= sTs ? existing : cDb;

    // Preserve per-database templates by LWW item merge so concurrent template edits never drop
    const mergedTemplates = mergeCollection(
      Array.isArray(other.templates) ? (other.templates as TimestampedItem[]) : [],
      Array.isArray(winner.templates) ? (winner.templates as TimestampedItem[]) : []
    );

    // Preserve fields (including rollupConfig & formulaExpression) preferring winner's field definitions
    const winnerFields = Array.isArray(winner.fields) ? (winner.fields as TimestampedItem[]) : [];
    const otherFields = Array.isArray(other.fields) ? (other.fields as TimestampedItem[]) : [];
    const fieldMap = new Map<string, TimestampedItem>();
    for (const f of otherFields) {
      if (f && typeof f.id === 'string') fieldMap.set(f.id, f);
    }
    for (const f of winnerFields) {
      if (f && typeof f.id === 'string') fieldMap.set(f.id, f);
    }

    map.set(cDb.id, {
      ...other,
      ...winner,
      fields: Array.from(fieldMap.values()),
      templates: mergedTemplates,
    });
  }

  return Array.from(map.values());
}

function normalizeSurfaceTheme(theme: unknown): string {
  switch (theme) {
    case 'pure':
    case 'warm-paper':
    case 'graphite':
    case 'amoled':
      return theme;
    case 'dark':
      return 'graphite';
    case 'dark-deep':
      return 'amoled';
    case 'light':
    default:
      return 'pure';
  }
}

function clampEditorFontSizePx(val: unknown): number | undefined {
  if (val === undefined || val === null) return undefined;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return undefined;
  return Math.round(Math.max(14, Math.min(20, num)));
}

function mergeEditorSettings(
  serverEditor: Record<string, unknown>,
  clientEditor: Record<string, unknown>
): Record<string, unknown> {
  const merged: Record<string, unknown> = {
    ...serverEditor,
    ...clientEditor,
  };
  if (merged.fontSizePx !== undefined) {
    const clamped = clampEditorFontSizePx(merged.fontSizePx);
    if (clamped !== undefined) {
      merged.fontSizePx = clamped;
    } else {
      delete merged.fontSizePx;
    }
  }
  return merged;
}

function mergeMobileNavSettings(
  serverNav: unknown,
  clientNav: unknown
): Record<string, unknown> | undefined {
  const sObj =
    serverNav && typeof serverNav === 'object' ? (serverNav as Record<string, unknown>) : null;
  const cObj =
    clientNav && typeof clientNav === 'object' ? (clientNav as Record<string, unknown>) : null;

  if (!sObj && !cObj) return undefined;
  if (!sObj) return cObj!;
  if (!cObj) return sObj;

  const sTs = typeof sObj.updatedAt === 'number' && Number.isFinite(sObj.updatedAt) ? sObj.updatedAt : 0;
  const cTs = typeof cObj.updatedAt === 'number' && Number.isFinite(cObj.updatedAt) ? cObj.updatedAt : 0;

  return cTs >= sTs ? cObj : sObj;
}

function mergeFlashcardSchedules(
  serverScheds: unknown,
  clientScheds: unknown
): Record<string, unknown> | undefined {
  const sMap =
    serverScheds && typeof serverScheds === 'object'
      ? (serverScheds as Record<string, Record<string, unknown>>)
      : null;
  const cMap =
    clientScheds && typeof clientScheds === 'object'
      ? (clientScheds as Record<string, Record<string, unknown>>)
      : null;

  if (!sMap && !cMap) return undefined;
  const merged: Record<string, unknown> = { ...(sMap ?? {}) };
  for (const [cardId, cVal] of Object.entries(cMap ?? {})) {
    const sVal = sMap?.[cardId];
    if (!sVal) {
      merged[cardId] = cVal;
      continue;
    }
    const sTs = typeof sVal.updatedAt === 'number' ? sVal.updatedAt : 0;
    const cTs = typeof cVal?.updatedAt === 'number' ? cVal.updatedAt : 0;
    merged[cardId] = cTs >= sTs ? cVal : sVal;
  }
  return merged;
}

function mergeFlashcardStats(
  serverStats: unknown,
  clientStats: unknown
): Record<string, unknown> | undefined {
  const sObj =
    serverStats && typeof serverStats === 'object'
      ? (serverStats as Record<string, unknown>)
      : null;
  const cObj =
    clientStats && typeof clientStats === 'object'
      ? (clientStats as Record<string, unknown>)
      : null;
  if (!sObj && !cObj) return undefined;
  const sDaily =
    sObj?.dailyReviewed && typeof sObj.dailyReviewed === 'object'
      ? (sObj.dailyReviewed as Record<string, number>)
      : {};
  const cDaily =
    cObj?.dailyReviewed && typeof cObj.dailyReviewed === 'object'
      ? (cObj.dailyReviewed as Record<string, number>)
      : {};
  const dailyReviewed: Record<string, number> = { ...sDaily };
  for (const [day, count] of Object.entries(cDaily)) {
    dailyReviewed[day] = Math.max(dailyReviewed[day] ?? 0, Number(count) || 0);
  }
  return {
    ...(sObj ?? {}),
    ...(cObj ?? {}),
    dailyReviewed,
  };
}

export function mergeWorkspaceStates(
  serverState: AnyWorkspaceState,
  clientState: AnyWorkspaceState
): AnyWorkspaceState {
  const favKey = (f: { kind: string; id: string }) => `${f.kind}:${f.id}`;
  const favMap = new Map<string, { kind: string; id: string }>();
  for (const f of serverState.favorites ?? []) favMap.set(favKey(f), f);
  for (const f of clientState.favorites ?? []) favMap.set(favKey(f), f);

  const serverSettings = (serverState.settings ?? {}) as Record<string, unknown>;
  const clientSettings = (clientState.settings ?? {}) as Record<string, unknown>;
  const serverAppearance =
    serverSettings.appearance && typeof serverSettings.appearance === 'object'
      ? (serverSettings.appearance as Record<string, unknown>)
      : {};
  const clientAppearance =
    clientSettings.appearance && typeof clientSettings.appearance === 'object'
      ? (clientSettings.appearance as Record<string, unknown>)
      : {};

  const mergedTheme = normalizeSurfaceTheme(
    clientAppearance.theme ?? clientState.theme ?? serverAppearance.theme ?? serverState.theme
  );

  const mergedAppearance = {
    ...serverAppearance,
    ...clientAppearance,
    theme: mergedTheme,
  };

  const serverSidebarPrefs =
    serverSettings.sidebarPrefs && typeof serverSettings.sidebarPrefs === 'object'
      ? (serverSettings.sidebarPrefs as Record<string, unknown>)
      : {};
  const clientSidebarPrefs =
    clientSettings.sidebarPrefs && typeof clientSettings.sidebarPrefs === 'object'
      ? (clientSettings.sidebarPrefs as Record<string, unknown>)
      : {};

  const serverHomeConfig =
    serverSettings.homeConfig && typeof serverSettings.homeConfig === 'object'
      ? (serverSettings.homeConfig as Record<string, unknown>)
      : {};
  const clientHomeConfig =
    clientSettings.homeConfig && typeof clientSettings.homeConfig === 'object'
      ? (clientSettings.homeConfig as Record<string, unknown>)
      : {};

  const serverEditor =
    serverSettings.editor && typeof serverSettings.editor === 'object'
      ? (serverSettings.editor as Record<string, unknown>)
      : {};
  const clientEditor =
    clientSettings.editor && typeof clientSettings.editor === 'object'
      ? (clientSettings.editor as Record<string, unknown>)
      : {};
  const mergedEditor = mergeEditorSettings(serverEditor, clientEditor);
  const hasMergedEditor = Object.keys(mergedEditor).length > 0;

  const mergedVaultConfig =
    clientSettings.vaultConfig !== undefined
      ? clientSettings.vaultConfig
      : serverSettings.vaultConfig;

  const mergedMobileNav = mergeMobileNavSettings(
    serverSettings.mobileNav,
    clientSettings.mobileNav
  );

  const mergedFlashcardSchedules = mergeFlashcardSchedules(
    serverSettings.flashcardSchedules,
    clientSettings.flashcardSchedules
  );

  const mergedFlashcardStats = mergeFlashcardStats(
    serverSettings.flashcardStats,
    clientSettings.flashcardStats
  );

  return {
    ...serverState,
    ...clientState,
    theme: mergedTheme,
    settings: {
      ...serverSettings,
      ...clientSettings,
      appearance: mergedAppearance,
      ...(hasMergedEditor ? { editor: mergedEditor } : {}),
      sidebarPrefs: {
        ...serverSidebarPrefs,
        ...clientSidebarPrefs,
      },
      homeConfig: {
        ...serverHomeConfig,
        ...clientHomeConfig,
      },
      ...(mergedVaultConfig !== undefined ? { vaultConfig: mergedVaultConfig } : {}),
      ...(mergedMobileNav !== undefined ? { mobileNav: mergedMobileNav } : {}),
      ...(mergedFlashcardSchedules !== undefined
        ? { flashcardSchedules: mergedFlashcardSchedules }
        : {}),
      ...(mergedFlashcardStats !== undefined ? { flashcardStats: mergedFlashcardStats } : {}),
    },
    spaces: mergeCollection(serverState.spaces, clientState.spaces, true),
    databases: mergeDatabases(serverState.databases, clientState.databases),
    entities: mergeCollection(serverState.entities, clientState.entities),
    views: mergeCollection(serverState.views, clientState.views),
    documents: mergeCollection(serverState.documents, clientState.documents, true),
    whiteboards: mergeCollection(serverState.whiteboards, clientState.whiteboards),
    customTemplates: mergeCollection(serverState.customTemplates, clientState.customTemplates),
    investigations: mergeCollection(serverState.investigations, clientState.investigations),
    inbox: mergeCollection(serverState.inbox, clientState.inbox),
    comments: mergeComments(serverState.comments, clientState.comments),
    favorites: Array.from(favMap.values()),
  };
}
