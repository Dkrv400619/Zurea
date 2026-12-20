import { describe, expect, it } from 'vitest';
import {
  aiMarkdownToHtml,
  computeLocalAutoOrganize,
  retrieveRelevantNotes,
} from './contextRag';
import { isAiConfigured } from './aiClient';
import { DocumentItem, Space } from '../../types/workspace';

const SPACES: Space[] = [
  { id: 'sp-inbox', name: 'Inbox', icon: '📥', color: '#64748B', createdAt: '2026-10-01T10:00:00.000Z' },
  { id: 'sp-penal', name: 'Direito Penal', icon: '⚖️', color: '#6366F1', createdAt: '2026-10-01T10:00:00.000Z' },
  { id: 'sp-cofre', name: 'Cofre', icon: '🔒', color: '#EF4444', isLocked: true, createdAt: '2026-10-01T10:00:00.000Z' },
];

const DOCS: DocumentItem[] = [
  {
    id: 'doc-inbox',
    spaceId: 'sp-inbox',
    title: 'Anotação rápida sobre inquérito policial',
    icon: '📝',
    isPrivate: false,
    content:
      '<p>O inquérito policial tem natureza administrativa, inquisitorial e sigilosa. O delegado conduz o inquérito policial com prazo definido no código penal.</p>',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'doc-penal-1',
    spaceId: 'sp-penal',
    title: 'Inquérito Policial',
    icon: '📄',
    isPrivate: false,
    content:
      '<p>Resumo completo sobre inquérito policial, características inquisitorial e prazo do delegado no processo penal.</p>',
    createdAt: '2026-12-10T09:00:00.000Z',
    updatedAt: '2026-12-10T09:00:00.000Z',
  },
  {
    id: 'doc-cofre',
    spaceId: 'sp-cofre',
    title: 'Inquérito Policial Sigiloso',
    icon: '🔒',
    isPrivate: true,
    isLocked: true,
    encryptedPayload: { iv: 'iv', ciphertext: 'cipher' },
    content: '<p>Dados secretos sobre inquérito policial.</p>',
    createdAt: '2026-12-15T09:00:00.000Z',
    updatedAt: '2026-12-15T09:00:00.000Z',
  },
];

describe('AI Context RAG & Auto-Organize', () => {
  it('retrieves relevant notes ranked by match while strictly excluding sealed Vault docs', () => {
    const hits = retrieveRelevantNotes('inquérito policial delegado', DOCS, SPACES, {
      isVaultUnlocked: false,
      limit: 5,
    });

    expect(hits.length).toBe(2);
    expect(hits.some((h) => h.documentId === 'doc-cofre')).toBe(false);
    expect(hits[0].documentId).toBe('doc-penal-1');
  });

  it('suggests related [[WikiLinks]], #tags, and target Space offline for an Inbox note', () => {
    const result = computeLocalAutoOrganize(DOCS[0], DOCS, SPACES, false);

    expect(result.suggestedLinks.some((l) => l.targetDocId === 'doc-penal-1')).toBe(true);
    expect(result.suggestedTags).toContain('inquerito');
    expect(result.suggestedSpace?.spaceId).toBe('sp-penal');
  });

  it('converts AI markdown (headings, lists, checklists) to TipTap HTML and validates Ollama config without key', () => {
    const html = aiMarkdownToHtml('## Resumo\n- Item **importante**\n- [ ] Revisar prazo');
    expect(html).toContain('<h2>Resumo</h2>');
    expect(html).toContain('<strong>importante</strong>');
    expect(html).toContain('data-type="taskList"');

    expect(
      isAiConfigured({
        provider: 'ollama',
        apiKey: '',
        model: 'llama3.2',
        baseUrl: 'http://localhost:11434',
      })
    ).toBe(true);
    expect(
      isAiConfigured({
        provider: 'gemini',
        apiKey: '',
        model: 'gemini-2.5-flash',
      })
    ).toBe(false);
  });
});
