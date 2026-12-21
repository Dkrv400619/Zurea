import { describe, expect, it } from 'vitest';
import { DocumentItem, Space } from '../../types/workspace';
import {
  collectWorkspaceTags,
  extractActionsAndDatesWithAi,
  formatExtractedActionsHtml,
  generateTitleAndSummaryWithAi,
  suggestSemanticLinksWithAi,
  suggestTagsWithAi,
} from './pkmService';

const makeDoc = (overrides: Partial<DocumentItem> = {}): DocumentItem => ({
  id: 'doc-1',
  spaceId: 'sp-1',
  title: 'Nota de Teste',
  icon: '📄',
  content: '<p>Conteúdo sobre #concurso e #direito</p>',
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

describe('Phase 2 PKM Service', () => {
  it('collects unique workspace tags from inline #tags and skips vault/aiDisabled notes', () => {
    const docs: DocumentItem[] = [
      makeDoc({ id: 'd1', content: '<p>Estudando #concurso e #direito-penal</p>' }),
      makeDoc({ id: 'd2', content: '<p>Revisão de #concurso e #resumo</p>' }),
      makeDoc({ id: 'd3', spaceId: 'sp-vault', content: '<p>Segredo #confidencial</p>' }),
      makeDoc({ id: 'd4', aiDisabled: true, content: '<p>Privado #bloqueado</p>' }),
    ];

    const tags = collectWorkspaceTags(docs, spaces);
    expect(tags[0]).toBe('concurso');
    expect(tags).toContain('direito-penal');
    expect(tags).toContain('resumo');
    expect(tags).not.toContain('confidencial');
    expect(tags).not.toContain('bloqueado');
  });

  it('formats extracted actions with dates, assignees and priority into TipTap taskList HTML', () => {
    const html = formatExtractedActionsHtml([
      {
        task: 'Enviar relatório mensal',
        dueDate: '2026-12-28',
        assignee: 'Daniel',
        priority: 'alta',
      },
    ]);
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('Enviar relatório mensal');
    expect(html).toContain('2026-12-28');
    expect(html).toContain('Daniel');
    expect(html).toContain('alta');
  });

  it('strictly blocks all 4 PKM AI functions on aiDisabled or vault-locked documents', async () => {
    const blockedDoc = makeDoc({ id: 'd-secret', aiDisabled: true });
    await expect(suggestTagsWithAi(blockedDoc, [blockedDoc], spaces)).rejects.toMatchObject({
      code: 'PRIVACY_BLOCKED',
    });
    await expect(
      suggestSemanticLinksWithAi(blockedDoc, [blockedDoc, makeDoc({ id: 'd-other' })], spaces)
    ).rejects.toMatchObject({ code: 'PRIVACY_BLOCKED' });
    await expect(extractActionsAndDatesWithAi(blockedDoc, spaces)).rejects.toMatchObject({
      code: 'PRIVACY_BLOCKED',
    });
    await expect(generateTitleAndSummaryWithAi(blockedDoc, spaces)).rejects.toMatchObject({
      code: 'PRIVACY_BLOCKED',
    });
  });
});
