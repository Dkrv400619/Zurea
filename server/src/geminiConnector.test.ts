import { describe, expect, it } from 'vitest';
import {
  buildGeminiChatDocumentHtml,
  isDatabaseRestrictedForAi,
  isDocumentRestrictedForAi,
  isEntityRestrictedForAi,
  isSpaceRestrictedForAi,
  markdownToZureaHtml,
  stripHtmlToPlainText,
  WorkspaceDatabaseLike,
  WorkspaceSpaceLike,
} from './utils/chatToZureaHtml.js';
import { resolveEntityFieldValues } from './utils/geminiWorkspaceOps.js';

describe('Gemini Connector — Privacy Filtering & Native HTML Conversion', () => {
  it('blocks locked, vault-sealed, encrypted, deleted, and aiBlocked documents/spaces', () => {
    const spaces = new Map<string, WorkspaceSpaceLike>([
      ['sp-open', { id: 'sp-open', name: 'Trabalho' }],
      ['sp-vault', { id: 'sp-vault', name: 'Cofre', isPrivateVault: true }],
      ['sp-no-ai', { id: 'sp-no-ai', name: 'Confidencial', aiBlocked: true }],
    ]);

    expect(isSpaceRestrictedForAi(spaces.get('sp-open'))).toBe(false);
    expect(isSpaceRestrictedForAi(spaces.get('sp-vault'))).toBe(true);
    expect(isSpaceRestrictedForAi(spaces.get('sp-no-ai'))).toBe(true);

    expect(
      isDocumentRestrictedForAi({ id: 'd1', spaceId: 'sp-open', content: '<p>Nota normal</p>' }, spaces)
    ).toBe(false);
    expect(
      isDocumentRestrictedForAi({ id: 'd2', spaceId: 'sp-vault', content: '<p>Segredo</p>' }, spaces)
    ).toBe(true);
    expect(
      isDocumentRestrictedForAi({ id: 'd3', spaceId: 'sp-no-ai', content: '<p>Bloqueada</p>' }, spaces)
    ).toBe(true);
    expect(
      isDocumentRestrictedForAi({ id: 'd4', spaceId: 'sp-open', aiBlocked: true, content: '<p>Privada</p>' }, spaces)
    ).toBe(true);
    expect(
      isDocumentRestrictedForAi({ id: 'd5', spaceId: 'sp-open', deletedAt: '2026-01-01', content: '<p>Lixo</p>' }, spaces)
    ).toBe(true);
    expect(
      isDocumentRestrictedForAi(
        { id: 'd6', spaceId: 'sp-open', content: 'ZUREA_ENC:{"alg":"AES-GCM","ct":"abc"}' },
        spaces
      )
    ).toBe(true);
  });

  it('converts Gemini Markdown + chat turns into Zurea native TipTap HTML and escapes XSS', () => {
    const md = [
      '## Plano de Estudos',
      '- [ ] Revisar **LGPD**',
      '- [x] Configurar `MCP`',
      '<script>alert(1)</script>',
      '```ts',
      'const x = 42;',
      '```',
    ].join('\n');

    const html = markdownToZureaHtml(md);
    expect(html).toContain('<h2>Plano de Estudos</h2>');
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-checked="false"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('<strong>LGPD</strong>');
    expect(html).toContain('<pre><code class="language-ts">const x = 42;</code></pre>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    const chatHtml = buildGeminiChatDocumentHtml({
      messages: [
        { role: 'user', content: 'Resuma minha semana' },
        { role: 'model', content: '### Resumo\n- Tudo em dia!' },
      ],
    });
    expect(chatHtml).toContain('data-type="callout"');
    expect(chatHtml).toContain('Pergunta 1');
    expect(chatHtml).toContain('Resposta do Gemini');
    expect(chatHtml).toContain('<h3>Resumo</h3>');

    const plain = stripHtmlToPlainText(html);
    expect(plain).toContain('Plano de Estudos');
    expect(plain).toContain('- [ ] Revisar LGPD');
    expect(plain).toContain('- [x] Configurar MCP');
  });

  it('converts Markdown tables, typed callouts, toggles, and Mermaid blocks to native Zurea HTML', () => {
    const richMd = [
      '| Tarefa | Status |',
      '| --- | --- |',
      '| Deploy | Concluído |',
      '',
      '> [!TIP] Dica de Ouro',
      '> Use `tailscale funnel` para HTTPS automático.',
      '',
      ':::toggle Detalhes técnicos',
      '- Passo 1',
      '- Passo 2',
      ':::',
      '',
      '```mermaid',
      'graph TD',
      '  A --> B',
      '```',
    ].join('\n');

    const html = markdownToZureaHtml(richMd);
    expect(html).toContain('<table><tbody><tr><th><p>Tarefa</p></th><th><p>Status</p></th></tr>');
    expect(html).toContain('<td><p>Deploy</p></td><td><p>Concluído</p></td>');
    expect(html).toContain('data-type="callout" data-variant="tip"');
    expect(html).toContain('data-title="Dica de Ouro"');
    expect(html).toContain('data-type="toggleBlock"');
    expect(html).toContain('data-type="toggleSummary">Detalhes técnicos</div>');
    expect(html).toContain('<pre><code class="language-mermaid">graph TD');
  });

  it('resolves Kanban/Database field names & option labels and blocks restricted databases/entities', () => {
    const fields = [
      {
        id: 'f_status',
        name: 'Status',
        type: 'select',
        options: [
          { id: 'opt_todo', label: 'A fazer' },
          { id: 'opt_doing', label: 'Em andamento' },
        ],
      },
      {
        id: 'f_tags',
        name: 'Tags',
        type: 'multiSelect',
        options: [
          { id: 't1', label: 'Urgente' },
          { id: 't2', label: 'Backend' },
        ],
      },
    ];

    const resolved = resolveEntityFieldValues(fields, {
      Status: 'Em andamento',
      Tags: ['Urgente', 'Backend'],
    });
    expect(resolved).toEqual({ f_status: 'opt_doing', f_tags: ['t1', 't2'] });

    const spaces = new Map<string, WorkspaceSpaceLike>([
      ['sp-open', { id: 'sp-open', name: 'Projetos' }],
      ['sp-vault', { id: 'sp-vault', name: 'Cofre', isPrivateVault: true }],
    ]);
    const dbs = new Map<string, WorkspaceDatabaseLike>([
      ['db-open', { id: 'db-open', spaceId: 'sp-open', name: 'Kanban' }],
      ['db-vault', { id: 'db-vault', spaceId: 'sp-vault', name: 'Senhas' }],
    ]);

    expect(isDatabaseRestrictedForAi(dbs.get('db-open'), spaces)).toBe(false);
    expect(isDatabaseRestrictedForAi(dbs.get('db-vault'), spaces)).toBe(true);
    expect(
      isEntityRestrictedForAi({ id: 'e1', databaseId: 'db-open', name: 'Card 1' }, dbs, spaces)
    ).toBe(false);
    expect(
      isEntityRestrictedForAi(
        { id: 'e2', databaseId: 'db-open', name: 'Card privado', aiDisabled: true },
        dbs,
        spaces
      )
    ).toBe(true);
    expect(
      isEntityRestrictedForAi({ id: 'e3', databaseId: 'db-vault', name: 'Segredo' }, dbs, spaces)
    ).toBe(true);
  });
});
