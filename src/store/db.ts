import { openDB, IDBPDatabase } from 'idb';
import {
  Database,
  DatabaseView,
  DocumentItem,
  Entity,
  InvestigationCase,
  Space,
  Whiteboard,
  WorkspaceState,
} from '../types/workspace';
import { StorageFailure } from '../core/errors/AppFailure';
import { reportFailure } from '../core/errors/globalErrorHandler';
import {
  decryptJson,
  encryptJson,
  EncryptedEnvelope,
  generateSaltBase64,
  hasActiveEncryptionKey,
  isEncryptedEnvelope,
} from '../core/security/crypto';

const DB_NAME = 'zurea-workspace-db';
const DB_VERSION = 3;

const LEGACY_STORE = 'state';
const LEGACY_KEY = 'workspace-v1';

const STORES = {
  meta: 'meta',
  spaces: 'spaces',
  databases: 'databases',
  entities: 'entities',
  views: 'views',
  documents: 'documents',
  whiteboards: 'whiteboards',
  investigations: 'investigations',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

export interface SaveWorkspaceOptions {
  prevState?: WorkspaceState | null;
  forceFullRewrite?: boolean;
}

type StoredRecord<T> = T | (EncryptedEnvelope & { id: string });

interface WorkspaceMetaRecord {
  key: 'workspace_meta';
  workspaceName: string;
  theme: WorkspaceState['theme'];
  settings: WorkspaceState['settings'];
  customTemplates: WorkspaceState['customTemplates'];
  comments: WorkspaceState['comments'];
  investigations?: WorkspaceState['investigations'];
  favorites: WorkspaceState['favorites'];
  inbox: WorkspaceState['inbox'];
  syncVersion?: number;
  lastSyncedAt?: string;
}

let dbPromise: Promise<IDBPDatabase> | null = null;
let persistenceRequested = false;

export type PersistentStorageStatus = 'granted' | 'denied' | 'unsupported';

export async function ensurePersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getPersistentStorageStatus(): Promise<PersistentStorageStatus> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persisted !== 'function'
  ) {
    return 'unsupported';
  }
  try {
    const persisted = await navigator.storage.persisted();
    return persisted ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

function getDb(): Promise<IDBPDatabase> {
  if (!persistenceRequested) {
    persistenceRequested = true;
    ensurePersistentStorage().catch(() => {});
  }
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(LEGACY_STORE)) {
          db.createObjectStore(LEGACY_STORE);
        }
        if (!db.objectStoreNames.contains(STORES.meta)) {
          db.createObjectStore(STORES.meta);
        }
        if (!db.objectStoreNames.contains(STORES.spaces)) {
          db.createObjectStore(STORES.spaces, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.databases)) {
          const s = db.createObjectStore(STORES.databases, { keyPath: 'id' });
          s.createIndex('by_space', 'spaceId');
        }
        if (!db.objectStoreNames.contains(STORES.entities)) {
          const s = db.createObjectStore(STORES.entities, { keyPath: 'id' });
          s.createIndex('by_database', 'databaseId');
          s.createIndex('by_updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains(STORES.views)) {
          const s = db.createObjectStore(STORES.views, { keyPath: 'id' });
          s.createIndex('by_space', 'spaceId');
          s.createIndex('by_database', 'databaseId');
        }
        if (!db.objectStoreNames.contains(STORES.documents)) {
          const s = db.createObjectStore(STORES.documents, { keyPath: 'id' });
          s.createIndex('by_space', 'spaceId');
          s.createIndex('by_updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains(STORES.whiteboards)) {
          const s = db.createObjectStore(STORES.whiteboards, { keyPath: 'id' });
          s.createIndex('by_space', 'spaceId');
        }
        if (!db.objectStoreNames.contains(STORES.investigations)) {
          db.createObjectStore(STORES.investigations, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getOrCreateCryptoSalt(accountKey: string): Promise<string> {
  const db = await getDb();
  const saltKey = `crypto_salt:${accountKey}`;
  const existing = (await db.get(STORES.meta, saltKey)) as string | undefined;
  if (existing) return existing;
  const fresh = generateSaltBase64();
  await db.put(STORES.meta, fresh, saltKey);
  return fresh;
}

async function maybeEncryptRecord<T extends { id: string }>(item: T): Promise<StoredRecord<T>> {
  if (!hasActiveEncryptionKey()) return item;
  const env = await encryptJson(item);
  return { id: item.id, ...env };
}

async function maybeDecryptRecord<T>(raw: unknown): Promise<T | null> {
  if (!raw) return null;
  if (isEncryptedEnvelope(raw)) {
    if (!hasActiveEncryptionKey()) return null;
    return decryptJson<T>(raw);
  }
  return raw as T;
}

async function maybeEncryptMeta(meta: WorkspaceMetaRecord): Promise<WorkspaceMetaRecord | EncryptedEnvelope> {
  if (!hasActiveEncryptionKey()) return meta;
  return encryptJson(meta);
}

async function maybeDecryptMeta(raw: unknown): Promise<WorkspaceMetaRecord | null> {
  if (!raw) return null;
  if (isEncryptedEnvelope(raw)) {
    if (!hasActiveEncryptionKey()) return null;
    return decryptJson<WorkspaceMetaRecord>(raw);
  }
  return raw as WorkspaceMetaRecord;
}

async function loadSeedModule(): Promise<typeof import('./seedData')> {
  return import('./seedData');
}

async function migrateState(stored: WorkspaceState): Promise<WorkspaceState> {
  const whiteboards = Array.isArray(stored.whiteboards)
    ? stored.whiteboards
    : (await loadSeedModule()).createSeedData().whiteboards;
  return {
    ...stored,
    whiteboards,
    databases: (stored.databases || []).map((db) => ({
      ...db,
      templates: Array.isArray(db.templates) ? db.templates : [],
      automations: Array.isArray(db.automations) ? db.automations : [],
      buttons: Array.isArray(db.buttons) ? db.buttons : [],
    })),
  };
}

interface CollectionDiff<T extends { id: string }> {
  changed: T[];
  deletedIds: string[];
}

function diffCollection<T extends { id: string }>(
  prevList: T[] | undefined,
  nextList: T[] | undefined
): CollectionDiff<T> {
  if (prevList === nextList) {
    return { changed: [], deletedIds: [] };
  }
  const prevArr = prevList ?? [];
  const nextArr = nextList ?? [];
  const prevMap = new Map<string, T>();
  for (const item of prevArr) {
    prevMap.set(item.id, item);
  }

  const changed: T[] = [];
  const nextIds = new Set<string>();
  for (const item of nextArr) {
    nextIds.add(item.id);
    if (prevMap.get(item.id) !== item) {
      changed.push(item);
    }
  }

  const deletedIds: string[] = [];
  for (const id of prevMap.keys()) {
    if (!nextIds.has(id)) {
      deletedIds.push(id);
    }
  }

  return { changed, deletedIds };
}

export async function saveWorkspaceState(
  state: WorkspaceState,
  options?: SaveWorkspaceOptions
): Promise<void> {
  try {
    const db = await getDb();
    const prev = options?.prevState ?? null;
    const fullRewrite = Boolean(options?.forceFullRewrite) || !prev;

    const metaRecord: WorkspaceMetaRecord = {
      key: 'workspace_meta',
      workspaceName: state.workspaceName,
      theme: state.theme,
      settings: state.settings,
      customTemplates: state.customTemplates,
      comments: state.comments,
      favorites: state.favorites,
      inbox: state.inbox,
    };

    if (fullRewrite) {
      // Prepare payloads BEFORE starting IDB transaction (IDB transactions auto-commit across awaits)
      const [encMeta, encSpaces, encDbs, encEntities, encViews, encDocs, encWbs, encInvestigations] =
        await Promise.all([
          maybeEncryptMeta(metaRecord),
          Promise.all(state.spaces.map((x) => maybeEncryptRecord(x))),
          Promise.all(state.databases.map((x) => maybeEncryptRecord(x))),
          Promise.all(state.entities.map((x) => maybeEncryptRecord(x))),
          Promise.all(state.views.map((x) => maybeEncryptRecord(x))),
          Promise.all(state.documents.map((x) => maybeEncryptRecord(x))),
          Promise.all(state.whiteboards.map((x) => maybeEncryptRecord(x))),
          Promise.all((state.investigations ?? []).map((x) => maybeEncryptRecord(x))),
        ]);

      const tx = db.transaction(
        [
          STORES.meta,
          STORES.spaces,
          STORES.databases,
          STORES.entities,
          STORES.views,
          STORES.documents,
          STORES.whiteboards,
          STORES.investigations,
        ],
        'readwrite'
      );

      const replaceStore = async (storeName: StoreName, items: unknown[]) => {
        const store = tx.objectStore(storeName);
        await store.clear();
        for (const item of items) {
          await store.put(item);
        }
      };

      await Promise.all([
        tx.objectStore(STORES.meta).put(encMeta, 'workspace_meta'),
        replaceStore(STORES.spaces, encSpaces),
        replaceStore(STORES.databases, encDbs),
        replaceStore(STORES.entities, encEntities),
        replaceStore(STORES.views, encViews),
        replaceStore(STORES.documents, encDocs),
        replaceStore(STORES.whiteboards, encWbs),
        replaceStore(STORES.investigations, encInvestigations),
      ]);
      await tx.done;
      return;
    }

    // Incremental (dirty-tracking) save
    const metaChanged =
      prev.workspaceName !== state.workspaceName ||
      prev.theme !== state.theme ||
      prev.settings !== state.settings ||
      prev.comments !== state.comments ||
      prev.customTemplates !== state.customTemplates ||
      prev.favorites !== state.favorites ||
      prev.inbox !== state.inbox;

    const spacesDiff = diffCollection(prev.spaces, state.spaces);
    const dbsDiff = diffCollection(prev.databases, state.databases);
    const entitiesDiff = diffCollection(prev.entities, state.entities);
    const viewsDiff = diffCollection(prev.views, state.views);
    const docsDiff = diffCollection(prev.documents, state.documents);
    const wbsDiff = diffCollection(prev.whiteboards, state.whiteboards);
    const invDiff = diffCollection(prev.investigations, state.investigations);

    const dirtyStores: StoreName[] = [];
    if (metaChanged) dirtyStores.push(STORES.meta);
    if (spacesDiff.changed.length || spacesDiff.deletedIds.length) dirtyStores.push(STORES.spaces);
    if (dbsDiff.changed.length || dbsDiff.deletedIds.length) dirtyStores.push(STORES.databases);
    if (entitiesDiff.changed.length || entitiesDiff.deletedIds.length) dirtyStores.push(STORES.entities);
    if (viewsDiff.changed.length || viewsDiff.deletedIds.length) dirtyStores.push(STORES.views);
    if (docsDiff.changed.length || docsDiff.deletedIds.length) dirtyStores.push(STORES.documents);
    if (wbsDiff.changed.length || wbsDiff.deletedIds.length) dirtyStores.push(STORES.whiteboards);
    if (invDiff.changed.length || invDiff.deletedIds.length) dirtyStores.push(STORES.investigations);

    if (dirtyStores.length === 0) return;

    // Encrypt ONLY dirty records before opening the IDB transaction
    const [encMeta, encSpaces, encDbs, encEntities, encViews, encDocs, encWbs, encInv] =
      await Promise.all([
        metaChanged ? maybeEncryptMeta(metaRecord) : Promise.resolve(null),
        Promise.all(spacesDiff.changed.map((x) => maybeEncryptRecord(x))),
        Promise.all(dbsDiff.changed.map((x) => maybeEncryptRecord(x))),
        Promise.all(entitiesDiff.changed.map((x) => maybeEncryptRecord(x))),
        Promise.all(viewsDiff.changed.map((x) => maybeEncryptRecord(x))),
        Promise.all(docsDiff.changed.map((x) => maybeEncryptRecord(x))),
        Promise.all(wbsDiff.changed.map((x) => maybeEncryptRecord(x))),
        Promise.all(invDiff.changed.map((x) => maybeEncryptRecord(x))),
      ]);

    const tx = db.transaction(dirtyStores, 'readwrite');
    const ops: Promise<unknown>[] = [];

    if (metaChanged && encMeta) {
      ops.push(tx.objectStore(STORES.meta).put(encMeta, 'workspace_meta'));
    }

    const applyDiff = async (
      storeName: StoreName,
      items: unknown[],
      deletedIds: string[]
    ) => {
      if (items.length === 0 && deletedIds.length === 0) return;
      const store = tx.objectStore(storeName);
      for (const id of deletedIds) {
        await store.delete(id);
      }
      for (const item of items) {
        await store.put(item);
      }
    };

    ops.push(
      applyDiff(STORES.spaces, encSpaces, spacesDiff.deletedIds),
      applyDiff(STORES.databases, encDbs, dbsDiff.deletedIds),
      applyDiff(STORES.entities, encEntities, entitiesDiff.deletedIds),
      applyDiff(STORES.views, encViews, viewsDiff.deletedIds),
      applyDiff(STORES.documents, encDocs, docsDiff.deletedIds),
      applyDiff(STORES.whiteboards, encWbs, wbsDiff.deletedIds),
      applyDiff(STORES.investigations, encInv, invDiff.deletedIds)
    );

    await Promise.all(ops);
    await tx.done;
  } catch (err) {
    const failure = new StorageFailure(
      `IndexedDB save failed: ${err instanceof Error ? err.message : String(err)}`,
      'Não foi possível salvar suas alterações localmente. Verifique o espaço disponível.',
      err
    );
    reportFailure(failure, 'db.saveWorkspaceState', true);
    throw failure;
  }
}

export async function loadWorkspaceState(): Promise<WorkspaceState> {
  try {
    const db = await getDb();

    // 1. Try reading v2/v3 multi-store first
    const rawMeta = await db.get(STORES.meta, 'workspace_meta');
    if (rawMeta) {
      const meta = await maybeDecryptMeta(rawMeta);
      if (meta) {
        const [rawSpaces, rawDbs, rawEntities, rawViews, rawDocs, rawWbs, rawInv] =
          await Promise.all([
            db.getAll(STORES.spaces),
            db.getAll(STORES.databases),
            db.getAll(STORES.entities),
            db.getAll(STORES.views),
            db.getAll(STORES.documents),
            db.getAll(STORES.whiteboards),
            db.getAll(STORES.investigations),
          ]);

        const [spaces, databases, entities, views, documents, whiteboards, storeInvestigations] =
          await Promise.all([
            Promise.all(rawSpaces.map((r) => maybeDecryptRecord<Space>(r))),
            Promise.all(rawDbs.map((r) => maybeDecryptRecord<Database>(r))),
            Promise.all(rawEntities.map((r) => maybeDecryptRecord<Entity>(r))),
            Promise.all(rawViews.map((r) => maybeDecryptRecord<DatabaseView>(r))),
            Promise.all(rawDocs.map((r) => maybeDecryptRecord<DocumentItem>(r))),
            Promise.all(rawWbs.map((r) => maybeDecryptRecord<Whiteboard>(r))),
            Promise.all(rawInv.map((r) => maybeDecryptRecord<InvestigationCase>(r))),
          ]);

        const validStoreInv = storeInvestigations.filter((x): x is InvestigationCase => Boolean(x));
        const hasLegacyMetaInv =
          validStoreInv.length === 0 &&
          Array.isArray(meta.investigations) &&
          meta.investigations.length > 0;
        const investigations = hasLegacyMetaInv ? meta.investigations : validStoreInv;

        const loaded = await migrateState({
          workspaceName: meta.workspaceName,
          theme: meta.theme,
          settings: meta.settings,
          customTemplates: meta.customTemplates,
          comments: meta.comments,
          investigations,
          favorites: meta.favorites ?? [],
          inbox: meta.inbox ?? [],
          spaces: spaces.filter((x): x is Space => Boolean(x)),
          databases: databases.filter((x): x is Database => Boolean(x)),
          entities: entities.filter((x): x is Entity => Boolean(x)),
          views: views.filter((x): x is DatabaseView => Boolean(x)),
          documents: documents.filter((x): x is DocumentItem => Boolean(x)),
          whiteboards: whiteboards.filter((x): x is Whiteboard => Boolean(x)),
        });

        // Transparently migrate legacy meta.investigations into dedicated object store
        if (hasLegacyMetaInv) {
          saveWorkspaceState(loaded, { forceFullRewrite: true }).catch(() => {});
        }

        return loaded;
      }
    }

    // 2. Fallback & auto-migrate from v1 legacy single-key blob
    const legacy = (await db.get(LEGACY_STORE, LEGACY_KEY)) as WorkspaceState | undefined;
    if (legacy && Array.isArray(legacy.spaces) && Array.isArray(legacy.databases)) {
      const migrated = await migrateState(legacy);
      await saveWorkspaceState(migrated, { forceFullRewrite: true });
      return migrated;
    }

    // 3. Fresh install -> start with clean empty workspace so:
    // - Logging into an existing server account downloads server data immediately without false conflict;
    // - New local/register users choose Demo vs Empty in OnboardingWorkspaceChoiceModal.
    const empty = (await loadSeedModule()).createEmptyWorkspaceState();
    await saveWorkspaceState(empty, { forceFullRewrite: true });
    return empty;
  } catch (err) {
    reportFailure(
      new StorageFailure(
        `IndexedDB load failed: ${err instanceof Error ? err.message : String(err)}`,
        'Falha ao carregar o banco local. Carregando dados iniciais.',
        err
      ),
      'db.loadWorkspaceState',
      false
    );
    return (await loadSeedModule()).createSeedData();
  }
}

export async function resetWorkspaceState(): Promise<WorkspaceState> {
  const seed = (await loadSeedModule()).createSeedData();
  await saveWorkspaceState(seed, { forceFullRewrite: true });
  return seed;
}

export async function clearWorkspaceState(): Promise<WorkspaceState> {
  const empty = (await loadSeedModule()).createEmptyWorkspaceState();
  await saveWorkspaceState(empty, { forceFullRewrite: true });
  return empty;
}

export async function clearLocalEncryptedCache(): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction(
      [
        STORES.meta,
        STORES.spaces,
        STORES.databases,
        STORES.entities,
        STORES.views,
        STORES.documents,
        STORES.whiteboards,
        STORES.investigations,
        LEGACY_STORE,
      ],
      'readwrite'
    );
    await Promise.all([
      tx.objectStore(STORES.meta).delete('workspace_meta'),
      tx.objectStore(STORES.spaces).clear(),
      tx.objectStore(STORES.databases).clear(),
      tx.objectStore(STORES.entities).clear(),
      tx.objectStore(STORES.views).clear(),
      tx.objectStore(STORES.documents).clear(),
      tx.objectStore(STORES.whiteboards).clear(),
      tx.objectStore(STORES.investigations).clear(),
      tx.objectStore(LEGACY_STORE).clear(),
    ]);
    await tx.done;
  } catch (err) {
    reportFailure(err, 'db.clearLocalEncryptedCache', false);
  }
}
