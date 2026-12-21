import { openDB, IDBPDatabase } from 'idb';

const EMBED_DB_NAME = 'zurea-embeddings-db';
const EMBED_DB_VERSION = 1;
const STORE_CHUNKS = 'chunks';

export interface StoredEmbeddingChunk {
  id: string; // `${documentId}::${chunkIndex}`
  documentId: string;
  chunkIndex: number;
  contentHash: string;
  title: string;
  excerpt: string;
  vector: number[];
  updatedAt: string;
}

let embedDbPromise: Promise<IDBPDatabase> | null = null;

function getEmbeddingsDb(): Promise<IDBPDatabase> {
  if (!embedDbPromise) {
    embedDbPromise = openDB(EMBED_DB_NAME, EMBED_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
          const store = db.createObjectStore(STORE_CHUNKS, { keyPath: 'id' });
          store.createIndex('byDocumentId', 'documentId', { unique: false });
        }
      },
    });
  }
  return embedDbPromise;
}

export async function getAllEmbeddingChunks(): Promise<StoredEmbeddingChunk[]> {
  const db = await getEmbeddingsDb();
  return (await db.getAll(STORE_CHUNKS)) as StoredEmbeddingChunk[];
}

export async function getEmbeddingChunksForDocument(
  documentId: string
): Promise<StoredEmbeddingChunk[]> {
  const db = await getEmbeddingsDb();
  return (await db.getAllFromIndex(STORE_CHUNKS, 'byDocumentId', documentId)) as StoredEmbeddingChunk[];
}

export async function replaceEmbeddingChunksForDocument(
  documentId: string,
  chunks: StoredEmbeddingChunk[]
): Promise<void> {
  const db = await getEmbeddingsDb();
  const tx = db.transaction(STORE_CHUNKS, 'readwrite');
  const idx = tx.store.index('byDocumentId');
  let cursor = await idx.openCursor(documentId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  for (const c of chunks) {
    await tx.store.put(c);
  }
  await tx.done;
}

export async function deleteEmbeddingsForDocument(documentId: string): Promise<void> {
  await replaceEmbeddingChunksForDocument(documentId, []);
}

export async function clearAllEmbeddings(): Promise<void> {
  const db = await getEmbeddingsDb();
  await db.clear(STORE_CHUNKS);
}
