import { DocumentItem, Space } from '../../types/workspace';
import {
  deleteEmbeddingsForDocument,
  getAllEmbeddingChunks,
  replaceEmbeddingChunksForDocument,
  StoredEmbeddingChunk,
} from '../../store/embeddingsDb';
import { AI_PROVIDER_PRESETS, AiConfig, loadAiConfig } from './aiClient';
import {
  AiServiceError,
  classifyHttpAiError,
  isAiBlockedForDocument,
} from './aiService';
import { RetrievedNoteContext, stripHtmlToPlainText } from './contextRag';

export const GEMINI_EMBEDDING_MODEL = 'text-embedding-004';

export interface SemanticSearchHit extends RetrievedNoteContext {
  similarity: number; // 0..1 cosine similarity
}

export interface EmbeddingsSyncStats {
  totalEligible: number;
  indexedNow: number;
  upToDate: number;
  purged: number;
}

/** Fast deterministic FNV-1a hash to detect real content/title changes before calling the API. */
export function hashDocumentForEmbedding(title: string, plainText: string): string {
  const input = `${title.trim()}\n${plainText.trim()}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Splits a document into overlapping ~900-char chunks prefixed with the document title. */
export function chunkNoteText(
  title: string,
  plainText: string,
  chunkSize = 900,
  overlap = 140
): string[] {
  const cleanTitle = (title || 'Sem título').trim();
  const body = plainText.trim();
  if (!body) return [`${cleanTitle}`];
  if (body.length <= chunkSize) {
    return [`${cleanTitle}\n\n${body}`];
  }

  const chunks: string[] = [];
  let start = 0;
  while (start < body.length && chunks.length < 12) {
    let end = Math.min(body.length, start + chunkSize);
    if (end < body.length) {
      const breakAt = body.lastIndexOf('\n', end);
      const spaceAt = body.lastIndexOf(' ', end);
      const best = breakAt > start + 250 ? breakAt : spaceAt > start + 250 ? spaceAt : end;
      end = best;
    }
    const slice = body.slice(start, end).trim();
    if (slice) {
      chunks.push(`${cleanTitle}\n\n${slice}`);
    }
    if (end >= body.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Generates an embedding vector using Google Gemini (`text-embedding-004`, with automatic fallback
 * to `gemini-embedding-001` if a key/region deprecates 004).
 */
export async function embedTextWithGemini(
  text: string,
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
  configOverride?: AiConfig
): Promise<number[]> {
  const cfg = configOverride ?? loadAiConfig();
  if (cfg.provider !== 'gemini') {
    throw new AiServiceError(
      'PROVIDER_ERROR',
      'A busca semântica por embeddings utiliza a API do Google Gemini (text-embedding-004). Selecione Google Gemini em Configurações → IA & Integrações.'
    );
  }
  if (!cfg.apiKey.trim()) {
    throw new AiServiceError(
      'MISSING_KEY',
      'Configure sua chave da API Gemini em Configurações → IA & Integrações para ativar Embeddings.'
    );
  }

  const baseUrl = (cfg.baseUrl || AI_PROVIDER_PRESETS.gemini.defaultBaseUrl)
    .trim()
    .replace(/\/+$/, '');

  const callEmbed = async (modelName: string) => {
    const url = `${baseUrl}/models/${encodeURIComponent(modelName)}:embedContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: `models/${modelName}`,
        content: { parts: [{ text: text.slice(0, 6000) }] },
        taskType,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      embedding?: { values?: number[] };
      error?: { message?: string };
    };
    return { res, data };
  };

  let attempt = await callEmbed(GEMINI_EMBEDDING_MODEL);
  if (attempt.res.status === 404) {
    attempt = await callEmbed('gemini-embedding-001');
  }
  if (!attempt.res.ok) {
    throw classifyHttpAiError(attempt.res.status, 'Google Gemini', attempt.data.error?.message);
  }
  const values = attempt.data.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new AiServiceError('PROVIDER_ERROR', 'A API de embeddings retornou um vetor vazio.');
  }
  return values;
}

/**
 * Incrementally indexes unlocked, non-`aiDisabled` notes into `zurea-embeddings-db`.
 * - Skips unchanged notes (matching FNV-1a hash).
 * - Actively purges vectors for deleted, `aiDisabled`, or Vault-locked notes.
 */
export async function syncEmbeddingsIndex(
  documents: DocumentItem[],
  spaces: Space[],
  options?: {
    onProgress?: (done: number, total: number) => void;
    embedFn?: (text: string, taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY') => Promise<number[]>;
    maxDocsPerRun?: number;
  }
): Promise<EmbeddingsSyncStats> {
  const embedFn = options?.embedFn ?? ((t, tt) => embedTextWithGemini(t, tt));
  const maxDocsPerRun = options?.maxDocsPerRun ?? 60;

  const eligible = documents.filter(
    (d) => d && !d.deletedAt && !d.isTutorial && !isAiBlockedForDocument(d, spaces)
  );
  const eligibleIds = new Set(eligible.map((d) => d.id));

  const existingChunks = await getAllEmbeddingChunks();
  const existingHashByDoc = new Map<string, string>();
  const staleDocIds = new Set<string>();

  for (const chunk of existingChunks) {
    if (!eligibleIds.has(chunk.documentId)) {
      staleDocIds.add(chunk.documentId);
    } else if (!existingHashByDoc.has(chunk.documentId)) {
      existingHashByDoc.set(chunk.documentId, chunk.contentHash);
    }
  }

  let purged = 0;
  for (const docId of staleDocIds) {
    await deleteEmbeddingsForDocument(docId);
    purged++;
  }

  const toIndex: Array<{ doc: DocumentItem; plain: string; hash: string }> = [];
  let upToDate = 0;

  for (const doc of eligible) {
    const plain = stripHtmlToPlainText(doc.content || '');
    if (!plain && !(doc.title || '').trim()) continue;
    const hash = hashDocumentForEmbedding(doc.title || '', plain);
    if (existingHashByDoc.get(doc.id) === hash) {
      upToDate++;
    } else {
      toIndex.push({ doc, plain, hash });
    }
  }

  const batch = toIndex.slice(0, maxDocsPerRun);
  let indexedNow = 0;

  for (let i = 0; i < batch.length; i++) {
    const { doc, plain, hash } = batch[i];
    const pieces = chunkNoteText(doc.title || 'Sem título', plain);
    const stored: StoredEmbeddingChunk[] = [];
    const now = new Date().toISOString();

    for (let cIdx = 0; cIdx < pieces.length; cIdx++) {
      const vec = await embedFn(pieces[cIdx], 'RETRIEVAL_DOCUMENT');
      stored.push({
        id: `${doc.id}::${cIdx}`,
        documentId: doc.id,
        chunkIndex: cIdx,
        contentHash: hash,
        title: doc.title || 'Sem título',
        excerpt: pieces[cIdx].slice(0, 420),
        vector: vec,
        updatedAt: now,
      });
    }

    await replaceEmbeddingChunksForDocument(doc.id, stored);
    indexedNow++;
    options?.onProgress?.(indexedNow, batch.length);
  }

  return {
    totalEligible: eligible.length,
    indexedNow,
    upToDate,
    purged,
  };
}

/**
 * Performs semantic vector search over locally cached embeddings in IndexedDB.
 * Always double-checks `isAiBlockedForDocument` before returning any hit.
 */
export async function semanticSearchNotes(
  query: string,
  documents: DocumentItem[],
  spaces: Space[],
  options?: {
    limit?: number;
    minSimilarity?: number;
    embedFn?: (text: string, taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY') => Promise<number[]>;
  }
): Promise<SemanticSearchHit[]> {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) return [];

  const chunks = await getAllEmbeddingChunks();
  if (chunks.length === 0) return [];

  const embedFn = options?.embedFn ?? ((t, tt) => embedTextWithGemini(t, tt));
  const queryVec = await embedFn(cleanQuery, 'RETRIEVAL_QUERY');

  const docMap = new Map(documents.map((d) => [d.id, d]));
  const spaceMap = new Map(spaces.map((s) => [s.id, s.name]));
  const bestByDoc = new Map<string, SemanticSearchHit>();
  const minSim = options?.minSimilarity ?? 0.32;

  for (const chunk of chunks) {
    const doc = docMap.get(chunk.documentId);
    if (!doc || doc.deletedAt || isAiBlockedForDocument(doc, spaces)) continue;

    const sim = cosineSimilarity(queryVec, chunk.vector);
    if (sim < minSim) continue;

    const prev = bestByDoc.get(doc.id);
    if (!prev || sim > prev.similarity) {
      bestByDoc.set(doc.id, {
        documentId: doc.id,
        title: doc.title || 'Sem título',
        spaceName: doc.spaceId ? spaceMap.get(doc.spaceId) || 'Espaço' : 'Sem espaço',
        excerpt: chunk.excerpt,
        score: Math.round(sim * 100),
        similarity: sim,
      });
    }
  }

  return Array.from(bestByDoc.values())
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, options?.limit ?? 6);
}

export async function getIndexedDocumentCount(
  documents: DocumentItem[],
  spaces: Space[]
): Promise<{ indexedDocs: number; totalEligible: number }> {
  const eligible = documents.filter(
    (d) => d && !d.deletedAt && !d.isTutorial && !isAiBlockedForDocument(d, spaces)
  );
  const eligibleIds = new Set(eligible.map((d) => d.id));
  const chunks = await getAllEmbeddingChunks();
  const indexedIds = new Set<string>();
  for (const c of chunks) {
    if (eligibleIds.has(c.documentId)) indexedIds.add(c.documentId);
  }
  return { indexedDocs: indexedIds.size, totalEligible: eligible.length };
}
