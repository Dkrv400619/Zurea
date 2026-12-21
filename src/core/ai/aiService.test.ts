import { describe, expect, it } from 'vitest';
import {
  classifyHttpAiError,
  isAiBlockedForDocument,
  isAiBlockedForEntity,
  resolveModelForTier,
  richAiMarkdownToHtml,
  streamAiText,
} from './aiService';
import { DEFAULT_AI_CONFIG } from './aiClient';

describe('Phase 1 aiService', () => {
  it('routes fast and pro tiers to the expected Gemini models', () => {
    const cfg = {
      ...DEFAULT_AI_CONFIG,
      provider: 'gemini' as const,
      model: 'gemini-2.5-flash',
      proModel: 'gemini-2.5-pro',
    };
    expect(resolveModelForTier(cfg, 'fast')).toBe('gemini-2.5-flash');
    expect(resolveModelForTier(cfg, 'pro')).toBe('gemini-2.5-pro');
  });

  it('blocks AI on aiDisabled notes, vault-locked notes, and locked/aiDisabled spaces', () => {
    const spaces = [
      { id: 'sp-open', isLocked: false, aiDisabled: false },
      { id: 'sp-vault', isLocked: true, aiDisabled: false },
      { id: 'sp-noai', isLocked: false, aiDisabled: true },
    ];
    expect(
      isAiBlockedForDocument({ spaceId: 'sp-open', aiDisabled: false, isLocked: false }, spaces)
    ).toBe(false);
    expect(
      isAiBlockedForDocument({ spaceId: 'sp-open', aiDisabled: true, isLocked: false }, spaces)
    ).toBe(true);
    expect(
      isAiBlockedForDocument({ spaceId: 'sp-open', aiDisabled: false, isLocked: true }, spaces)
    ).toBe(true);
    expect(
      isAiBlockedForDocument({ spaceId: 'sp-vault', aiDisabled: false, isLocked: false }, spaces)
    ).toBe(true);
    expect(
      isAiBlockedForDocument({ spaceId: 'sp-noai', aiDisabled: false, isLocked: false }, spaces)
    ).toBe(true);
    expect(
      isAiBlockedForEntity(
        { databaseId: 'db-1', aiDisabled: false },
        [{ id: 'db-1', spaceId: 'sp-vault' }],
        spaces
      )
    ).toBe(true);
  });

  it('immediately rejects streamAiText when privacyBlocked is true', async () => {
    await expect(
      streamAiText({
        messages: [{ role: 'user', content: 'Oi' }],
        privacyBlocked: true,
        onChunk: () => {},
      })
    ).rejects.toMatchObject({ code: 'PRIVACY_BLOCKED' });
  });

  it('classifies HTTP 429 and 401/403 with clear user-friendly errors', () => {
    const err429 = classifyHttpAiError(429, 'Google Gemini', 'RESOURCE_EXHAUSTED');
    expect(err429.code).toBe('RATE_LIMIT_429');
    expect(err429.message).toContain('429');

    const err401 = classifyHttpAiError(401, 'Google Gemini');
    expect(err401.code).toBe('AUTH_ERROR');
  });

  it('converts AI Markdown tables, checklists, numbered steps and headings to TipTap HTML', () => {
    const md = [
      '## Plano',
      '| Etapa | Prazo |',
      '| --- | --- |',
      '| Revisão | Hoje |',
      '',
      '- [ ] Revisar contrato',
      '- [x] Enviar resumo',
      '',
      '1. Abrir nota',
      '2. Validar dados',
    ].join('\n');

    const html = richAiMarkdownToHtml(md);
    expect(html).toContain('<h2>Plano</h2>');
    expect(html).toContain('<table><tbody><tr><th><p>Etapa</p></th><th><p>Prazo</p></th></tr>');
    expect(html).toContain('<td><p>Revisão</p></td>');
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('<ol><li><p>Abrir nota</p></li><li><p>Validar dados</p></li></ol>');
  });
});
