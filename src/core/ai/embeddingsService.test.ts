import 'fake-indexeddb/auto';
import { describe, expect, it, beforeEach } from 'vitest';
import { DocumentItem, Space } from '../../types/workspace';
import { clearAllEmbeddings, getAllEmbeddingChunks } from '../../store/embeddingsDb';
import {
  chunkNoteText,
  cosineSimilarity,
  semanticSearchNotes,
  syncEmbeddingsIndex,
} from './embeddingsService';

const makeDoc = (overrides: Partial<DocumentItem> = {}): DocumentItem => ({
  id: 'doc-1',
  spaceId: 'sp-1',
  title: 'Nota de Direito',
  icon: '📄',
  content: '<p>Prescrição e decadência no Código Civil.</p>',
  isPrivate: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const spaces: Space[] = [
  { id: 'sp-1', name: 'Estudos', icon: '📚', color: '#6366f1', createdAt: '2026-01-01T00:00:00.000Z' },
  {
    id: 'sp-vault',
    name: 'Cofre',
    icon: '🔒',
    color: '#ef4444',
    isLocked: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

// Deterministic tiny 3D mock embedder based on keywords
const mockEmbed = async (text: string): Promise<number[]> => {
  const low = text.toLowerCase();
  return [
    low.includes('prescri') || low.includes('civil') ? 1 : 0.1,
    low.includes('receita') || low.includes('bolo') ? 1 : 0.1,
    low.includes('docker') || low.includes('servidor') ? 1 : 0.1,
  ];
};

describe('Phase 4 Embeddings & Semantic Search', () => {
  beforeEach(async () => {
    await clearAllEmbeddings();
  });

  it('chunks long notes with overlap and keeps short notes intact', () => {
    expect(chunkNoteText('Curta', 'Texto breve').length).toBe(1);
    const longText = Array.from({ length: 220 }, (_, i) => `palavra${i}`).join(' ');
    const chunks = chunkNoteText('Longa', longText, 400, 80);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].startsWith('Longa\n\n')).toBe(true);
  });

  it('computes accurate cosine similarity', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([1, 0, 0], [-1, 0, 0])).toBeCloseTo(-1, 5);
  });

  it('indexes incrementally, skips vault/aiDisabled notes, purges revoked notes, and ranks semantic hits', async () => {
    const docs: DocumentItem[] = [
      makeDoc({ id: 'd-civil', title: 'Direito Civil', content: '<p>Regras de prescrição civil.</p>' }),
      makeDoc({ id: 'd-bolo', title: 'Receita de Bolo', content: '<p>Receita fácil de bolo de cenoura.</p>' }),
      makeDoc({ id: 'd-vault', spaceId: 'sp-vault', title: 'Segredo', content: '<p>Prescrição secreta.</p>' }),
      makeDoc({ id: 'd-noai', aiDisabled: true, title: 'Privado', content: '<p>Prescrição bloqueada.</p>' }),
    ];

    const first = await syncEmbeddingsIndex(docs, spaces, { embedFn: mockEmbed });
    expect(first.indexedNow).toBe(2);
    expect(first.upToDate).toBe(0);

    // Second run with unchanged docs should skip API calls (0 indexedNow, 2 upToDate)
    const second = await syncEmbeddingsIndex(docs, spaces, { embedFn: mockEmbed });
    expect(second.indexedNow).toBe(0);
    expect(second.upToDate).toBe(2);

    // Semantic search must rank d-civil first and never include d-vault or d-noai
    const hits = await semanticSearchNotes('prescrição civil', docs, spaces, {
      embedFn: mockEmbed,
      minSimilarity: 0.5,
    });
    expect(hits[0]?.documentId).toBe('d-civil');
    expect(hits.some((h) => h.documentId === 'd-vault' || h.documentId === 'd-noai')).toBe(false);

    // Marking d-civil as aiDisabled must purge its stored vectors immediately
    const updatedDocs = docs.map((d) => (d.id === 'd-civil' ? { ...d, aiDisabled: true } : d));
    const third = await syncEmbeddingsIndex(updatedDocs, spaces, { embedFn: mockEmbed });
    expect(third.purged).toBe(1);
    const remaining = await getAllEmbeddingChunks();
    expect(remaining.some((c) => c.documentId === 'd-civil')).toBe(false);
  });
});
