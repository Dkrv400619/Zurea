// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { DocumentItem, Space } from '../../types/workspace';
import { serializeDocumentToMarkdown } from './markdownSerializer';
import { convertMarkdownBodyToTipTapHtml } from './markdownImporter';

describe('Markdown round-trip (TipTap -> Markdown -> TipTap)', () => {
  it('serializes frontmatter, WikiLinks, Callout, Toggle, Highlight and TaskList cleanly', () => {
    const spaces: Space[] = [
      { id: 'sp-1', name: 'Estudos', icon: '📚', color: '#4f46e5', createdAt: '2026-01-01T00:00:00.000Z' },
    ];
    const targetDoc: DocumentItem = {
      id: 'doc-target',
      spaceId: 'sp-1',
      title: 'Direito Penal',
      icon: '⚖️',
      content: '<p>Conteúdo alvo</p>',
      isPrivate: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const sourceDoc: DocumentItem = {
      id: 'doc-src',
      spaceId: 'sp-1',
      title: 'Resumo: Parte Geral',
      icon: '📝',
      isPrivate: false,
      createdAt: '2026-01-02T10:00:00.000Z',
      updatedAt: '2026-01-03T10:00:00.000Z',
      content: [
        '<p>Veja <span data-wiki-link="" data-target-id="doc-target" data-target-type="document" data-label="Antigo">[[Antigo]]</span> e <mark style="background-color: var(--hl-yellow)">texto destacado</mark>.</p>',
        '<div data-callout="true" data-variant="tip" data-title="Dica"><p>Revise todo dia.</p></div>',
        '<div data-toggle-block="true" data-open="true"><div data-toggle-summary="true">Detalhes</div><div data-toggle-content="true"><p>Corpo recolhível</p></div></div>',
        '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><div><p>Ler capítulo 1</p></div></li><li data-type="taskItem" data-checked="false"><div><p>Fazer questões</p></div></li></ul>',
      ].join(''),
    };

    const md = serializeDocumentToMarkdown(
      sourceDoc,
      { spaces, documents: [targetDoc, sourceDoc], entities: [], favorites: [] },
      { includeFrontmatter: true }
    );

    expect(md).toContain('---');
    expect(md).toContain('title: "Resumo: Parte Geral"');
    expect(md).toContain('[[Direito Penal]]');
    expect(md).toContain('==texto destacado==');
    expect(md).toContain('> [!tip] Dica');
    expect(md).toContain('<details>');
    expect(md).toContain('<summary>Detalhes</summary>');
    expect(md).toContain('- [x] Ler capítulo 1');
    expect(md).toContain('- [ ] Fazer questões');
  });

  it('reconstructs WikiLinkNode with resolved targetId, Callout, Toggle, Highlight and TaskList on import', () => {
    const mdBody = [
      'Consulte [[Direito Penal]] com ==destaque importante==.',
      '',
      '> [!warning] Atenção',
      '> Prazo improrrogável.',
      '',
      '<details>',
      '<summary>Ver resposta</summary>',
      '',
      'Art. 1º do Código.',
      '</details>',
      '',
      '- [x] Revisado',
      '- [ ] Pendente',
    ].join('\n');

    const titleToId = new Map<string, { id: string; title: string }>([
      ['direito penal', { id: 'doc-target', title: 'Direito Penal' }],
    ]);

    const html = convertMarkdownBodyToTipTapHtml(mdBody, titleToId, new Map());

    expect(html).toContain('data-wiki-link=""');
    expect(html).toContain('data-target-id="doc-target"');
    expect(html).toContain('data-callout="true"');
    expect(html).toContain('data-variant="warning"');
    expect(html).toContain('data-toggle-block="true"');
    expect(html).toContain('<mark');
    expect(html).toContain('data-type="taskList"');
  });
});
