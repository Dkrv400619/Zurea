import { describe, expect, it } from 'vitest';
import {
  computeNextFlashcardSchedule,
  computeStudyStreak,
  extractFlashcardsFromWorkspace,
  previewRatingIntervals,
} from './flashcardsEngine';
import { computeGraphInsights } from '../graph/graphInsights';
import { DocumentItem, Space } from '../../types/workspace';

const SPACES: Space[] = [
  { id: 'sp-estudos', name: 'Estudos', icon: '🎓', color: '#6366F1', createdAt: '2026-09-01T10:00:00.000Z' },
  {
    id: 'sp-cofre',
    name: 'Cofre Secreto',
    icon: '🔒',
    color: '#EF4444',
    isLocked: true,
    createdAt: '2026-09-01T10:00:00.000Z',
  },
];

const DOCS: DocumentItem[] = [
  {
    id: 'doc-1',
    spaceId: 'sp-estudos',
    title: 'Direito Administrativo',
    icon: '📄',
    isPrivate: false,
    content:
      '<p>Quais são os princípios expressos? :: LIMPE (Legalidade, Impessoalidade, Moralidade, Publicidade e Eficiência)</p>' +
      '<p>O prazo de recurso no CPC é de {{15 dias úteis}}.</p>' +
      '<div data-toggle-block="true"><div data-toggle-summary="true">O que é ato vinculado?</div><div data-toggle-content="true"><p>Ato sem margem de discricionariedade.</p></div></div>' +
      '<p>Veja também conceitos de Direito Constitucional e licitação pública administrativa.</p>',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
  },
  {
    id: 'doc-2',
    spaceId: 'sp-estudos',
    title: 'Direito Constitucional',
    icon: '📄',
    isPrivate: false,
    content:
      '<p>Estudo sobre direitos fundamentais, administração pública e licitação pública administrativa.</p>',
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
  },
  {
    id: 'doc-secret',
    spaceId: 'sp-cofre',
    title: 'Senhas Bancárias',
    icon: '🔒',
    isPrivate: true,
    content: '<p>PIN do cofre :: 999999</p>',
    isLocked: true,
    encryptedPayload: { iv: 'abc', ciphertext: 'xyz' },
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-09-01T10:00:00.000Z',
  },
];

describe('Flashcards SM-2 Engine', () => {
  it('extracts inline ::, {{cloze}}, and Toggle flashcards while strictly isolating sealed Vault docs', () => {
    const cards = extractFlashcardsFromWorkspace(DOCS, SPACES, {
      includeAllToggles: true,
      isVaultUnlocked: false,
      todayKey: '2026-12-20',
    });

    expect(cards.length).toBe(3);
    expect(cards.some((c) => c.sourceKind === 'inline' && c.front.includes('princípios'))).toBe(true);
    expect(cards.some((c) => c.sourceKind === 'cloze' && c.front.includes('[...]'))).toBe(true);
    expect(cards.some((c) => c.sourceKind === 'toggle' && c.front === 'O que é ato vinculado?')).toBe(true);
    // Must NEVER leak locked/sealed Vault documents
    expect(cards.some((c) => c.documentId === 'doc-secret')).toBe(false);
  });

  it('computes SM-2 intervals accurately across ratings and tracks study streaks', () => {
    const now = new Date('2026-12-20T12:00:00.000Z');
    const first = computeNextFlashcardSchedule('c1', null, 'good', now);
    expect(first.intervalDays).toBe(1);
    expect(first.repetitions).toBe(1);

    const second = computeNextFlashcardSchedule('c1', first, 'good', now);
    expect(second.intervalDays).toBe(6);
    expect(second.repetitions).toBe(2);

    const lapse = computeNextFlashcardSchedule('c1', second, 'again', now);
    expect(lapse.intervalDays).toBe(0);
    expect(lapse.repetitions).toBe(0);
    expect(lapse.lapses).toBe(1);

    const previews = previewRatingIntervals('c1', first, now);
    expect(previews.again).toBe('Hoje');
    expect(previews.good).toBe('6 dias');

    expect(
      computeStudyStreak(
        { '2026-12-18': 5, '2026-12-19': 10, '2026-12-20': 3 },
        '2026-12-20'
      )
    ).toBe(3);
  });
});

describe('Actionable Graph Insights Engine', () => {
  it('identifies orphan notes, forgotten notes, and unlinked title/keyword suggestions without leaking sealed Vault docs', () => {
    const res = computeGraphInsights(DOCS, SPACES, {
      forgottenDaysThreshold: 30,
      isVaultUnlocked: false,
      now: new Date('2026-12-20T12:00:00.000Z'),
    });

    // Both visible docs have no [[links]], so both are orphans; doc-secret must not appear
    expect(res.orphanDocs.map((d) => d.documentId)).toEqual(['doc-2', 'doc-1']);
    expect(res.orphanDocs.some((d) => d.documentId === 'doc-secret')).toBe(false);

    // Only doc-1 is older than 30 days (doc-secret is sealed)
    expect(res.forgottenDocs.map((d) => d.documentId)).toEqual(['doc-1']);
    expect(res.forgottenDocs[0].daysSinceUpdate).toBeGreaterThanOrEqual(79);

    // doc-1 mentions "Direito Constitucional" in its text without a [[WikiLink]]
    expect(res.suggestedLinks.length).toBeGreaterThanOrEqual(1);
    expect(res.suggestedLinks[0].sourceDocId).toBe('doc-1');
    expect(res.suggestedLinks[0].targetDocId).toBe('doc-2');
  });
});
