import { describe, expect, it } from 'vitest';
import { DocumentItem, Space } from '../../types/workspace';
import {
  flashcardsToAnkiCsv,
  flashcardsToZureaHtml,
  generateFlashcardsWithAi,
  generateQuizWithAi,
  streamFeynmanExplanation,
  streamMultiNoteSynthesis,
} from './studyAiService';

const makeDoc = (overrides: Partial<DocumentItem> = {}): DocumentItem => ({
  id: 'doc-study-1',
  spaceId: 'sp-1',
  title: 'Direito Constitucional',
  icon: '📘',
  content: '<p>Os direitos fundamentais têm aplicação imediata (art. 5º, §1º).</p>',
  isPrivate: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const spaces: Space[] = [
  { id: 'sp-1', name: 'Concurso', icon: '📚', color: '#6366f1', createdAt: '2026-01-01T00:00:00.000Z' },
  {
    id: 'sp-vault',
    name: 'Cofre',
    icon: '🔒',
    color: '#ef4444',
    isLocked: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('Phase 3 Study AI Service', () => {
  it('exports valid UTF-8 BOM Anki CSV escaping commas and quotes', () => {
    const csv = flashcardsToAnkiCsv([
      {
        front: 'O que diz o art. 5º, §1º?',
        back: 'As normas definidoras dos "direitos fundamentais" têm aplicação imediata.',
        topic: 'Direito Constitucional',
      },
    ]);
    expect(csv.startsWith('\uFEFFFront,Back,Tags\n')).toBe(true);
    expect(csv).toContain('"O que diz o art. 5º, §1º?"');
    expect(csv).toContain('""direitos fundamentais""');
    expect(csv).toContain('direito_constitucional');
  });

  it('formats flashcards into Zurea SM-2 inline syntax', () => {
    const html = flashcardsToZureaHtml([
      { front: 'Pergunta 1', back: 'Resposta 1' },
    ]);
    expect(html).toContain('Pergunta 1 :: Resposta 1');
  });

  it('enforces privacy block across all study AI functions', async () => {
    const locked = makeDoc({ id: 'doc-locked', spaceId: 'sp-vault' });
    await expect(generateFlashcardsWithAi(locked, spaces)).rejects.toMatchObject({
      code: 'PRIVACY_BLOCKED',
    });
    await expect(generateQuizWithAi(locked, spaces)).rejects.toMatchObject({
      code: 'PRIVACY_BLOCKED',
    });
    await expect(
      streamFeynmanExplanation({ doc: locked, spaces, onChunk: () => {} })
    ).rejects.toMatchObject({ code: 'PRIVACY_BLOCKED' });
    await expect(
      streamMultiNoteSynthesis({
        docs: [locked, makeDoc({ id: 'd2', aiDisabled: true })],
        spaces,
        onChunk: () => {},
      })
    ).rejects.toMatchObject({ code: 'PRIVACY_BLOCKED' });
  });
});
