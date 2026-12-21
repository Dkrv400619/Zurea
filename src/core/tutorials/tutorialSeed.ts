import { DocumentItem, Space, WorkspaceState } from '../../types/workspace';

export const TUTORIAL_SPACE_ID = 'space-tutoriais';
export const TUTORIAL_DOC_ID_PREFIX = 'doc-tutorial-';
export const TUTORIAL_SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function wiki(targetId: string, label: string, alias?: string): string {
  const safeId = esc(targetId);
  const safeLabel = esc(label);
  const aliasAttr = alias ? ` data-alias="${esc(alias)}"` : '';
  const visible = alias ? `[[${safeLabel}|${esc(alias)}]]` : `[[${safeLabel}]]`;
  return `<span data-wiki-link="" data-target-id="${safeId}" data-target-type="document" data-label="${safeLabel}" data-fallback-label="${safeLabel}"${aliasAttr} class="zurea-wiki-link">${visible}</span>`;
}

function pageCard(
  targetId: string,
  title: string,
  cardStyle: 'compact' | 'detailed' | 'accent' = 'compact'
): string {
  const safeId = esc(targetId);
  const safeTitle = esc(title);
  return `<div data-page-card="true" data-target-id="${safeId}" data-target-type="document" data-fallback-title="${safeTitle}" data-card-style="${cardStyle}" class="zurea-page-card-static">${safeTitle}</div>`;
}

function callout(
  variant: 'info' | 'tip' | 'warning' | 'danger' | 'note' | 'law',
  bodyHtml: string,
  title?: string
): string {
  const titleAttr = title ? ` data-title="${esc(title)}"` : '';
  return `<div data-callout="true" data-variant="${variant}" data-icon="${variant}"${titleAttr} class="zurea-callout zurea-callout-${variant}">${bodyHtml}</div>`;
}

function toggle(summary: string, contentHtml: string, open = false): string {
  return `<div data-toggle-block="true" data-open="${open ? 'true' : 'false'}" class="zurea-toggle-block"><div data-toggle-summary="true" class="zurea-toggle-summary">${summary}</div><div data-toggle-content="true" class="zurea-toggle-content">${contentHtml}</div></div>`;
}

function hl(text: string, cssVar: string): string {
  return `<mark data-color="${cssVar}" style="background-color: ${cssVar}; color: inherit">${text}</mark>`;
}

function taskList(items: Array<{ text: string; checked?: boolean }>): string {
  const lis = items
    .map(
      (item) =>
        `<li data-type="taskItem" data-checked="${item.checked ? 'true' : 'false'}"><label><input type="checkbox"${item.checked ? ' checked="checked"' : ''}><span></span></label><div><p>${item.text}</p></div></li>`
    )
    .join('');
  return `<ul data-type="taskList">${lis}</ul>`;
}

function databaseChart(attrs: {
  title?: string;
  chartType?: 'bar' | 'line' | 'donut' | 'progress';
  metric?: 'count' | 'sum' | 'avg' | 'percent_checked';
}): string {
  const titleAttr = attrs.title ? ` data-title="${esc(attrs.title)}"` : '';
  const typeAttr = ` data-chart-type="${attrs.chartType || 'bar'}"`;
  const metricAttr = ` data-metric="${attrs.metric || 'count'}"`;
  return `<div data-database-chart="true" data-database-id="" data-group-by="none"${typeAttr}${metricAttr}${titleAttr} class="zurea-database-chart"></div>`;
}

export function isTutorialSpace(space: Pick<Space, 'id' | 'isTutorial'> | null | undefined): boolean {
  if (!space) return false;
  return Boolean(space.isTutorial || space.id === TUTORIAL_SPACE_ID);
}

export function isTutorialDocument(
  doc: Pick<DocumentItem, 'id' | 'isTutorial'> | null | undefined
): boolean {
  if (!doc) return false;
  return Boolean(doc.isTutorial || doc.id.startsWith(TUTORIAL_DOC_ID_PREFIX));
}

const TITLES = {
  t01: '01. Bem-vindo ao Zurea — Visão Geral e Mapa dos Tutoriais',
  t02: '02. Editor Rico, Blocos Editoriais e Formatação',
  t03: '03. Links [[...]], Backlinks, Cartões e Grafo de Conhecimento',
  t04: '04. Bases de Dados, Relações, Rollups, Fórmulas e Templates',
  t05: '05. Personalização Visual, Temas, Tipografia e Modo Foco',
  t06: '06. Home Modular, 3 Colunas, Outline, Breadcrumbs e Abas',
  t07: '07. Notas Diárias, Captura Rápida e Experiência Mobile (PWA)',
  t08: '08. Anexos Binários, Whiteboards e Modo Investigação',
  t09: '09. Sincronização Local-First, Backups e Google Drive Criptografado',
  t10: '10. Guia Completo de Atalhos e Laboratório de Testes',
  t11: '11. Calendário, Linha do Tempo, Gráficos de Bases e Histórico Diário',
  t12: '12. Cofre Privado, Criptografia AES-256-GCM e Biometria',
  t13: '13. Flashcards (SM-2), Grafo Acionável, Assistente IA e Captura Inteligente',
  t14: '14. Suíte Completa de IA com Gemini — Editor, PKM, Estudo e Busca Semântica',
} as const;

export function buildTutorialSeed(): { space: Space; documents: DocumentItem[] } {
  const space: Space = {
    id: TUTORIAL_SPACE_ID,
    name: 'Tutoriais',
    icon: '🎓',
    color: '#4F46E5',
    defaultViewMode: 'gallery',
    cardPreview: 'cover',
    cardSize: 'medium',
    showPageIcon: true,
    isTutorial: true,
    createdAt: TUTORIAL_SEED_TIMESTAMP,
  };

  const baseDoc = (
    id: string,
    title: string,
    icon: string,
    content: string,
    extra?: Partial<DocumentItem>
  ): DocumentItem => ({
    id,
    spaceId: TUTORIAL_SPACE_ID,
    parentId: null,
    title,
    icon,
    content,
    isPrivate: false,
    isTutorial: true,
    createdAt: TUTORIAL_SEED_TIMESTAMP,
    updatedAt: TUTORIAL_SEED_TIMESTAMP,
    ...extra,
  });

  const documents: DocumentItem[] = [
    // 01
    baseDoc(
      'doc-tutorial-01',
      TITLES.t01,
      '🧭',
      [
        callout(
          'tip',
          '<p>Este espaço <strong>Tutoriais</strong> funciona como um <strong>laboratório interativo seguro</strong>: você pode editar textos, testar blocos, marcar tarefas ou até excluir qualquer uma das 10 notas. Ao recarregar o aplicativo (<code>F5</code>) ou clicar em <strong>Restaurar agora</strong> no topo da página, todas voltam ao estado original sem gerar conflitos na sincronização.</p>',
          'Laboratório Interativo — Restaura ao Recarregar'
        ),
        '<h2>O que é o Zurea?</h2>',
        '<p>O <strong>Zurea</strong> combina em um único workspace a escrita fluida em blocos (estilo Notion/Craft), a conexão em rede por links bidirecionais e grafo (estilo Obsidian) e bancos de dados relacionais com fórmulas e rollups (estilo Fibery).</p>',
        '<h2>Arquitetura Local-First</h2>',
        '<ul><li><p><strong>IndexedDB no dispositivo:</strong> todas as alterações são gravadas localmente em ~250 ms com <em>dirty tracking</em> incremental — você nunca perde uma digitação, mesmo sem internet.</p></li><li><p><strong>PWA Instalável:</strong> funciona offline no computador e no celular com carregamento instantâneo.</p></li><li><p><strong>Sync Express + SQLite:</strong> quando autenticado, o Zurea sincroniza alterações em segundo plano (900 ms) com resolução de conflitos item a item (LWW por <code>updatedAt</code>) e anexos binários deduplicados por SHA-256.</p></li></ul>',
        '<h2>Mapa Interativo dos Tutoriais</h2>',
        '<p>Clique em qualquer cartão abaixo para abrir o guia correspondente (ou use <code>Ctrl+Clique</code> para abrir em uma nova aba):</p>',
        pageCard('doc-tutorial-02', TITLES.t02, 'compact'),
        pageCard('doc-tutorial-03', TITLES.t03, 'compact'),
        pageCard('doc-tutorial-04', TITLES.t04, 'compact'),
        pageCard('doc-tutorial-05', TITLES.t05, 'compact'),
        pageCard('doc-tutorial-06', TITLES.t06, 'compact'),
        pageCard('doc-tutorial-07', TITLES.t07, 'compact'),
        pageCard('doc-tutorial-08', TITLES.t08, 'compact'),
        pageCard('doc-tutorial-09', TITLES.t09, 'compact'),
        pageCard('doc-tutorial-10', TITLES.t10, 'compact'),
        pageCard('doc-tutorial-11', TITLES.t11, 'compact'),
        pageCard('doc-tutorial-12', TITLES.t12, 'compact'),
        pageCard('doc-tutorial-13', TITLES.t13, 'compact'),
        pageCard('doc-tutorial-14', TITLES.t14, 'compact'),
      ].join(''),
      {
        cover: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #111827 0%, #312e81 55%, #4c1d95 100%)',
          positionY: 50,
        },
      }
    ),

    // 02
    baseDoc(
      'doc-tutorial-02',
      TITLES.t02,
      '✍️',
      [
        '<p>O editor do Zurea é baseado em <strong>TipTap / ProseMirror</strong> com blocos editoriais desenhados para estudo, escrita técnica e organização diária. Experimente editar qualquer trecho desta nota!</p>',
        '<h2>Formatação Rica e Marca-Texto Calibrado</h2>',
        `<p>Você pode combinar <strong>negrito</strong>, <em>itálico</em>, <u>sublinhado</u>, <s>tachado</s> e <code>código inline</code>. O marca-texto usa tokens CSS que se adaptam automaticamente aos temas claros e escuros: ${hl('amarelo para pontos-chave', 'var(--hl-yellow)')}, ${hl('verde para conclusões', 'var(--hl-green)')}, ${hl('azul para referências', 'var(--hl-blue)')}, ${hl('rosa para alertas', 'var(--hl-pink)')}, ${hl('roxo para conceitos', 'var(--hl-purple)')} e ${hl('laranja para revisões', 'var(--hl-orange)')}. Pressione <code>Ctrl+Shift+H</code> para aplicar rapidamente a última cor usada.</p>`,
        '<h2>As 6 Variantes de Callout</h2>',
        '<p>Digite <code>/callout</code>, <code>/dica</code>, <code>/atencao</code>, <code>/alerta</code>, <code>/resumo</code> ou <code>/norma</code> — ou use os atalhos de digitação <code>:::info </code>, <code>:::tip </code>, <code>:::warning </code>, <code>:::danger </code>, <code>:::note </code>, <code>:::law </code> e <code>&gt;! </code>. Clique no ícone à esquerda de qualquer Callout para trocar a variante ou escolher um emoji:</p>',
        callout('info', '<p><strong>Informação (info):</strong> ideal para contextualizar um tópico, explicar um conceito ou destacar um resumo introdutório.</p>', 'Informação'),
        callout('tip', '<p><strong>Dica / Insight (tip):</strong> ótimo para boas práticas, macetes de estudo e atalhos úteis.</p>', 'Dica Prática'),
        callout('warning', '<p><strong>Atenção (warning):</strong> sinaliza exceções importantes, pegadinhas de prova ou cuidados operacionais.</p>', 'Ponto de Atenção'),
        callout('danger', '<p><strong>Crítico / Alerta (danger):</strong> reservado para riscos reais, prazos fatais ou regras que não podem ser quebradas.</p>', 'Alerta Crítico'),
        callout('note', '<p><strong>Resumo / Nota (note):</strong> tom neutro e editorial para citações longas, notas de rodapé ou sínteses.</p>', 'Resumo'),
        callout('law', '<p><strong>Norma / Artigo (law):</strong> borda lateral destacada para artigos de lei, súmulas, normas técnicas e dispositivos oficiais.</p>', 'Art. 5º, CF/88'),
        '<h2>Seções Recolhíveis (Toggle)</h2>',
        '<p>Use <code>/toggle</code> ou digite <code>&gt;&gt; </code> no início da linha para criar seções recolhíveis (mantendo <code>&gt; </code> para citações). Pressione <code>Enter</code> no título do Toggle para abrir e pular direto para o conteúdo:</p>',
        toggle(
          'Clique na seta para expandir a resposta (começa fechado)',
          '<p>Excelente! Toggles fechados são perfeitos para <strong>revisão ativa (flashcards na própria nota)</strong> e para manter documentos longos limpos.</p>',
          false
        ),
        toggle(
          'Toggle aberto com outro Toggle aninhado dentro',
          [
            '<p>Um <code>ToggleContent</code> aceita parágrafos, listas, imagens, blocos de código e até outros Toggles:</p>',
            toggle(
              'Subseção aninhada dentro do Toggle',
              '<p>Repare na linha guia vertical à esquerda mostrando claramente a hierarquia visual.</p>',
              true
            ),
          ].join(''),
          true
        ),
        '<h2>Bubble Menu Translúcido e Slash Menu (/)</h2>',
        '<p><strong>Selecione qualquer frase</strong> acima no desktop para abrir o <strong>Bubble Menu translúcido</strong>: nele você pode transformar o bloco atual (Parágrafo, H1–H3, Lista, Tarefas, Citação, Callout, Toggle, Código), aplicar cores/marca-texto, adicionar link externo ou <strong>transformar a seleção em uma Subpágina vinculada por <code>[[...]]</code></strong>. Digite <code>/</code> em uma linha nova para abrir o Slash Menu completo.</p>',
        `<p>Próximo passo: explore ${wiki('doc-tutorial-03', TITLES.t03)}.</p>`,
      ].join('')
    ),

    // 03
    baseDoc(
      'doc-tutorial-03',
      TITLES.t03,
      '🕸️',
      [
        '<p>No Zurea, suas notas não ficam isoladas em pastas rígidas — elas formam uma <strong>rede viva de conhecimento</strong> conectada por IDs imutáveis.</p>',
        '<h2>WikiLinks Resilientes por ID ([[...]])</h2>',
        `<p>Quando você digita <code>[[</code>, um menu de autocomplete busca em tempo real todos os documentos e entidades do workspace (ignorando acentos e maiúsculas) e ainda permite criar uma página nova sem sair do editor. O nó <code>WikiLinkNode</code> grava o <code>targetId</code> — assim, se você renomear ${wiki('doc-tutorial-01', TITLES.t01, 'o Mapa Inicial')}, este link se atualiza sozinho!</p>`,
        `<p>Experimente clicar (ou usar <code>Ctrl+Clique</code> para abrir em nova aba / <code>Shift+Clique</code> para abrir no painel lateral) nos links abaixo: ${wiki('doc-tutorial-04', TITLES.t04)}, ${wiki('doc-tutorial-05', TITLES.t05)} e ${wiki('doc-tutorial-06', TITLES.t06)}.</p>`,
        '<h2>Cartões de Subpágina estilo Craft (PageCardNode)</h2>',
        '<p>Use <code>/subpagina</code> para criar uma nota filha e inseri-la como cartão, ou <code>/vincular-cartao</code> para apontar para uma nota ou entidade existente. Passe o mouse sobre cada cartão abaixo para alternar entre os <strong>3 estilos visuais</strong>:</p>',
        '<h3>1. Estilo Compacto (compact)</h3>',
        pageCard('doc-tutorial-02', TITLES.t02, 'compact'),
        '<h3>2. Estilo Detalhado (detailed)</h3>',
        pageCard('doc-tutorial-05', TITLES.t05, 'detailed'),
        '<h3>3. Estilo Destaque (accent)</h3>',
        pageCard('doc-tutorial-10', TITLES.t10, 'accent'),
        '<h2>Backlinks e Grafo de Conhecimento</h2>',
        callout(
          'info',
          '<p>Tanto <strong>WikiLinks</strong> quanto <strong>Cartões de Subpágina</strong> são indexados automaticamente. Role até o rodapé desta página para ver o painel de <strong>Backlinks</strong> (quem aponta para cá) ou abra o <strong>Grafo de Conhecimento</strong> na barra lateral para visualizar todas as conexões entre os 10 tutoriais.</p>',
          'Conexões Bidirecionais Automáticas'
        ),
      ].join('')
    ),

    // 04
    baseDoc(
      'doc-tutorial-04',
      TITLES.t04,
      '🗃️',
      [
        '<p>Use <strong>Documentos</strong> para textos livres, resumos e narrativas; use <strong>Bases de Dados</strong> quando precisar organizar coleções estruturadas (como Projetos, Matérias, Questões, Contatos ou Processos) com propriedades tipadas e múltiplas visualizações.</p>',
        '<h2>Visualizações: Tabela, Kanban, Lista e Mais</h2>',
        '<p>Uma mesma Base de Dados pode ter diversas <strong>Views</strong> simultâneas — <strong>Tabela</strong> para visão densa em colunas, <strong>Kanban (Board)</strong> agrupado por status, <strong>Lista</strong> limpa, <strong>Calendário</strong>, <strong>Galeria</strong> e <strong>Timeline</strong> — cada uma com seus próprios filtros, ordenação e colunas visíveis.</p>',
        '<h2>Relações e Propriedades Rollup</h2>',
        '<p>Conecte duas bases com um campo do tipo <code>relation</code> (ex.: <em>Projetos</em> ↔ <em>Tarefas</em>) e adicione uma propriedade do tipo <strong><code>rollup</code></strong> para calcular automaticamente métricas agregadas sem fórmulas manuais:</p>',
        '<ul><li><p><code>count</code> e <code>count_values</code>: conta quantos itens relacionados existem ou possuem valor preenchido.</p></li><li><p><code>sum</code>, <code>avg</code>, <code>min</code> e <code>max</code>: soma, média, mínimo e máximo de colunas numéricas (ex.: horas estudadas ou orçamento).</p></li><li><p><code>percent_checked</code> e <code>percent_unchecked</code>: exibe barra/badge de progresso com o percentual de checkboxes marcados (ex.: <em>Projeto → Tarefas concluídas</em>).</p></li><li><p><code>show_original</code>: lista os valores originais dos itens relacionados.</p></li></ul>',
        '<h2>Motor de Fórmulas Seguro</h2>',
        '<p>Propriedades do tipo <code>formula</code> avaliam expressões determinísticas (sem <code>eval</code>) referenciando colunas numéricas, texto, checkboxes, datas e até resultados de <code>rollup</code> via <code>prop("Nome da Propriedade")</code>:</p>',
        '<pre><code>// Exemplo 1: Status automático com base em Rollup de progresso\nif(prop("Progresso") == 100, "Concluído", "Em andamento")\n\n// Exemplo 2: Dias restantes até o prazo\ndaysBetween(prop("Hoje"), prop("Prazo"))\n\n// Exemplo 3: Arredondamento e concatenação\nconcat("Média: ", round(prop("Nota Final"), 2))\n\n// Outras funções: abs(n), min(a, b), max(a, b), empty(v)</code></pre>',
        '<h2>Templates de Entidade por Base</h2>',
        callout(
          'tip',
          '<p>No cabeçalho de qualquer Base de Dados (ao lado do botão <strong>+ Novo</strong>), você pode criar <strong>Templates de Entidade</strong> com propriedades padrão e corpo rico no TipTap. Marque um template como <strong>Padrão</strong> para que todo clique em <strong>+ Novo</strong> já crie a entidade pré-preenchida automaticamente.</p>',
          'Padronize registros em 1 clique'
        ),
      ].join('')
    ),

    // 05
    baseDoc(
      'doc-tutorial-05',
      TITLES.t05,
      '🎨',
      [
        callout(
          'note',
          '<p>Repare no visual desta nota: ela está usando uma <strong>sobrescrita por página</strong> (<code>displayPrefs</code>) com tipografia <strong>Serif</strong> e largura <strong>Estreita (680px)</strong> para leitura editorial. Clique no botão <strong>Aa</strong> no topo da página para testar outros estilos sem alterar o padrão global!</p>',
          'Sobrescrita por Página Ativa'
        ),
        '<h2>4 Presets de Superfície e 7 Cores de Acento</h2>',
        '<p>Em <strong>Configurações → Aparência</strong> você escolhe com prévia instantânea ao vivo entre 4 superfícies calibradas (com proteção Anti-FOUC e cor dinâmica da barra de status no PWA):</p>',
        '<ul><li><p><strong>Puro:</strong> claro nítido (<code>#FFFFFF</code>) para máxima clareza em ambientes iluminados.</p></li><li><p><strong>Papel Quente:</strong> tom creme suave (<code>#FAF7F2</code>) pensado para longas sessões de leitura e estudo.</p></li><li><p><strong>Grafite:</strong> escuro moderno estilo Linear (<code>#16171A</code>) com contraste confortável.</p></li><li><p><strong>AMOLED:</strong> preto absoluto (<code>#000000</code>) para telas OLED e economia de bateria no celular.</p></li></ul>',
        '<p>Combine com qualquer uma das <strong>7 cores de acento</strong> (<code>Índigo</code>, <code>Esmeralda</code>, <code>Âmbar</code>, <code>Terracota</code>, <code>Ciano</code>, <code>Violeta</code> e <code>Ardósia</code>), que ajustam automaticamente contraste e tom entre claro e escuro.</p>',
        '<h2>Tipografia, Largura, Densidade e Capas</h2>',
        '<ul><li><p><strong>Tipografia:</strong> <code>Sans</code> (moderna), <code>Serif</code> (editorial) ou <code>Mono</code> (técnica), sempre com fallbacks 100% funcionais offline.</p></li><li><p><strong>Tamanhos e Larguras:</strong> fonte <code>P / M / G</code> e largura <code>Estreita (680px)</code>, <code>Padrão (820px)</code> ou <code>Total (100%)</code>.</p></li><li><p><strong>Densidade da UI:</strong> <code>Confortável</code> (mais respiro) ou <code>Compacta</code> (mais informação visível).</p></li><li><p><strong>Capas &amp; Propriedades:</strong> passe o mouse sobre a capa acima para <strong>Trocar capa</strong> (8 gradientes/sólidos offline + galeria/imagem), <strong>Reposicionar verticalmente</strong> ou remover. As propriedades extras ficam recolhidas por padrão em <em>Mostrar detalhes</em>.</p></li></ul>',
        '<h2>Modo Foco (Zen Mode)</h2>',
        '<p>Pressione <code>Ctrl+\\</code> (ou clique no ícone de expandir no topo da nota) para ocultar sidebar, cabeçalho e barra de abas, centralizando apenas o texto com um rodapé discreto de <strong>contagem de palavras e tempo estimado de leitura</strong>. Pressione <code>Esc</code> para sair.</p>',
      ].join(''),
      {
        cover: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #f5e6d3 0%, #e7c2a3 50%, #c98365 100%)',
          positionY: 50,
        },
        displayPrefs: {
          fontFamily: 'serif',
          pageWidth: 'narrow',
          fontSize: 'md',
        },
      }
    ),

    // 06
    baseDoc(
      'doc-tutorial-06',
      TITLES.t06,
      '🗂️',
      [
        '<p>Esta nota está estruturada com múltiplos subtítulos para que você teste a navegação rápida por <strong>Sumário (TOC)</strong>, <strong>Breadcrumbs</strong>, <strong>Voltar/Avançar</strong> e <strong>Barra de Abas</strong>.</p>',
        '<h2>Tela Início (Home) e Organização</h2>',
        '<p>A tela <strong>Início</strong> reúne seus itens favoritos, documentos recentes, atalhos de criação rápida e acesso imediato à sua Nota de Hoje e Espaços principais.</p>',
        '<h3>Favoritos e Acesso Rápido</h3>',
        '<p>Clique na estrela no topo de qualquer documento, visualização ou base para fixá-lo nos <strong>Favoritos</strong> da barra lateral e acessá-lo em 1 clique.</p>',
        '<h3>Painel Lateral Dividido (Multi-Panel)</h3>',
        '<p>Use <code>Shift+Clique</code> em um WikiLink ou o botão de dividir tela no topo da nota para abrir dois documentos lado a lado no desktop.</p>',
        '<h2>Sumário da Página (Table of Contents)</h2>',
        '<p>Clique no ícone de <strong>Sumário</strong> no topo desta nota para exibir a lista automática de todos os <code>H1</code>, <code>H2</code> e <code>H3</code> na lateral direita — ideal para revisar documentos longos de estudo ou documentação técnica.</p>',
        '<h2>Navegação Estilo Navegador (← / → e Breadcrumbs)</h2>',
        '<h3>Voltar e Avançar com Histórico Real</h3>',
        '<p>No topo da área principal existem os botões <code>←</code> e <code>→</code> (atalhos <code>Alt+←</code> e <code>Alt+→</code>, além dos botões laterais do mouse). Passe o mouse para ver o título do destino ou clique com o <strong>botão direito</strong> (toque longo no celular) para abrir os últimos 8 itens do histórico.</p>',
        '<h3>Breadcrumbs Clicáveis</h3>',
        '<p>Ao lado das setas, a trilha hierárquica (<code>Espaço &gt; Página Pai &gt; Nota</code>) permite subir de nível instantaneamente — e no celular se condensa automaticamente para nunca quebrar o layout.</p>',
        '<h2>Barra Opcional de Abas (Estilo Obsidian)</h2>',
        '<p>Ative o botão <strong>Abas</strong> no canto superior direito do cabeçalho (ou em <strong>Configurações → Aparência</strong> / Command Palette <code>Ctrl+K</code> → <em>Alternar barra de abas</em>):</p>',
        '<ul><li><p><code>Ctrl+Clique</code> (ou botão do meio do mouse) em links da Sidebar, Breadcrumbs, WikiLinks ou Cartões abre em uma <strong>nova aba</strong>.</p></li><li><p>Clique direito em uma aba permite <strong>Fixar aba (Pin)</strong>, <strong>Duplicar</strong>, <strong>Fechar outras</strong>, <strong>Fechar à direita</strong> ou <strong>Reabrir aba fechada</strong>.</p></li><li><p>Atalhos: <code>Alt+W</code> fecha a aba ativa, <code>Alt+Shift+T</code> reabre a última fechada e <code>Alt+1..9</code> alterna diretamente para a aba.</p></li></ul>',
      ].join('')
    ),

    // 07
    baseDoc(
      'doc-tutorial-07',
      TITLES.t07,
      '📱',
      [
        '<p>O Zurea foi desenhado para ser igualmente rápido no computador e no celular, funcionando 100% offline como um <strong>Progressive Web App (PWA)</strong>.</p>',
        '<h2>Notas Diárias (Daily Notes)</h2>',
        '<p>Pressione <code>Alt+D</code> no desktop ou toque em <strong>Hoje</strong> na barra inferior do celular. O Zurea abre automaticamente a nota da data atual (<code>YYYY-MM-DD — Dia da Semana</code>) dentro do espaço <strong>Diário</strong> (criando o espaço se ainda não existir) já estruturada com Prioridades, Registro Rápido e Revisão.</p>',
        '<p>No cabeçalho de qualquer nota diária, use os botões <strong>Anterior / Hoje / Próximo</strong> para navegar pelos seus dias sem sair do fluxo.</p>',
        '<h2>Captura Rápida (Quick Capture)</h2>',
        '<p>Teve uma ideia no meio de outra tarefa? Pressione <code>Alt+Shift+N</code> no desktop ou toque no botão flutuante <strong>+</strong> no canto inferior direito no celular:</p>',
        '<ul><li><p><strong>Anexar à Nota de Hoje:</strong> insere o texto, tarefa ou link como um novo bloco no final da nota do dia.</p></li><li><p><strong>Nova nota na Inbox:</strong> cria um documento imediato no espaço <code>Inbox</code> para triagem posterior.</p></li></ul>',
        '<p>Ao salvar, o modal fecha instantaneamente sem tirar você da página atual e sincroniza em segundo plano assim que houver conexão.</p>',
        '<h2>Instalação como PWA e Barra Mobile</h2>',
        callout(
          'tip',
          '<p>No Chrome/Edge (Android ou Desktop), abra <strong>Configurações → Aplicativo &amp; Offline (PWA)</strong> e clique em <strong>Instalar Zurea neste dispositivo</strong>. No iOS Safari, use <em>Compartilhar → Adicionar à Tela de Início</em>. O Zurea solicita <em>Persistent Storage</em> ao navegador para proteger seu IndexedDB contra limpeza automática.</p>',
          'Instale como Aplicativo Nativo'
        ),
        '<p>Ao editar no celular (<code>&lt; 768px</code>), a <strong><code>MobileEditorToolbar</code></strong> posiciona-se automaticamente logo acima do teclado virtual usando a API <code>visualViewport</code>, oferecendo botões confortáveis (mínimo 40×40px) para H1–H3, Negrito, Itálico, Marca-texto, Callout, Toggle, Listas, <code>[[</code>, Imagem, Anexo e Desfazer/Refazer.</p>',
      ].join('')
    ),

    // 08
    baseDoc(
      'doc-tutorial-08',
      TITLES.t08,
      '📎',
      [
        '<p>Além de texto e tabelas, o Zurea gerencia arquivos binários, diagramas visuais livres e investigações estruturadas com total integração offline.</p>',
        '<h2>Anexos Binários com Deduplicação SHA-256</h2>',
        '<p>Arraste imagens, PDFs, áudios ou documentos diretamente para o editor (ou cole com <code>Ctrl+V</code> / use os botões <strong>+ Imagem</strong> e <strong>+ PDF / Arquivo</strong>):</p>',
        '<ul><li><p><strong>Cache local imediato:</strong> o arquivo é salvo na store <code>zurea-attachments-db</code> do IndexedDB e renderizado na hora via <code>URL.createObjectURL</code>.</p></li><li><p><strong>Sync em segundo plano:</strong> quando online e autenticado, o arquivo é enviado ao servidor e deduplicado em disco pelo hash <strong>SHA-256</strong>.</p></li><li><p><strong>Download sob demanda:</strong> ao abrir a mesma nota em outro dispositivo, o Zurea baixa o anexo automaticamente e o mantém em cache local.</p></li></ul>',
        '<h2>Whiteboards e Diagramas Mermaid</h2>',
        '<p>Crie <strong>Whiteboards</strong> dentro de qualquer Espaço para organizar ideias espacialmente com notas adesivas, cartões livres e cartões vinculados a entidades de Bases de Dados. Dentro de documentos, use <code>/mermaid</code> ou o ícone de fluxograma no topo para gerar diagramas técnicos renderizados ao vivo.</p>',
        '<h2>Módulo de Investigação</h2>',
        callout(
          'law',
          '<p>A aba <strong>Investigação</strong> na barra lateral oferece um hub dedicado para casos complexos, permitindo estruturar alvos, evidências, linha do tempo, vínculos e referências cruzadas — salvo em sua própria object store do IndexedDB e mesclado de forma segura entre dispositivos.</p>',
          'Hub Operacional de Investigação'
        ),
      ].join('')
    ),

    // 09
    baseDoc(
      'doc-tutorial-09',
      TITLES.t09,
      '🔐',
      [
        '<p>Seus dados pertencem a você. O Zurea combina escrita instantânea local, sincronização segura entre dispositivos e backups completos portáteis.</p>',
        '<h2>Ciclo de Persistência e Sincronização</h2>',
        '<ol><li><p><strong>Escrita local (250 ms):</strong> apenas os registros modificados (<em>dirty tracking</em>) são gravados no <code>IndexedDB</code> em uma única transação, mantendo o editor rápido mesmo com milhares de notas.</p></li><li><p><strong>Envio ao servidor (900 ms):</strong> alterações são enviadas via <code>PUT /api/workspace/sync</code>.</p></li><li><p><strong>Merge sem perdas (LWW):</strong> no servidor, cada coleção (espaços, notas, bases, entidades, views, whiteboards e investigações) é mesclada item a item comparando <code>updatedAt</code> e <code>deletedAt</code> — edições simultâneas no PC e no celular nunca apagam o trabalho um do outro.</p></li><li><p><strong>Polling leve + eventos:</strong> o app verifica novas versões a cada 15 s, ao voltar à aba (<code>visibilitychange</code>) e ao reconectar à internet (<code>online</code>).</p></li></ol>',
        '<h2>Backups Completos e Exportação</h2>',
        '<ul><li><p><strong>Backup Completo (<code>.zip</code>):</strong> em <strong>Configurações → Backup</strong> (ou <code>Ctrl+K</code> → <em>Baixar Backup Completo</em>), exporta todo o workspace + todos os anexos binários em um único arquivo restaurável.</p></li><li><p><strong>Vault Obsidian (<code>.zip</code>):</strong> exporta e importa pastas de arquivos <code>.md</code> com frontmatter YAML, <code>[[WikiLinks]]</code> e <code>.canvas</code>.</p></li><li><p><strong>Snapshots no Servidor:</strong> crie e restaure backups versionados diretamente no SQLite do servidor.</p></li></ul>',
        '<h2>Backup Criptografado (Zero-Knowledge) &amp; Segurança</h2>',
        callout(
          'warning',
          '<p>Ao exportar backups criptografados ou utilizar criptografia local com Web Crypto (<code>PBKDF2-SHA256</code> + <code>AES-256-GCM</code>), a chave é derivada exclusivamente no seu dispositivo. Guarde sua senha em um gerenciador confiável — ninguém (nem o servidor nem o Google Drive) consegue descriptografar seus dados sem ela.</p>',
          'Guarde sua senha com segurança'
        ),
      ].join('')
    ),

    // 10
    baseDoc(
      'doc-tutorial-10',
      TITLES.t10,
      '⌨️',
      [
        '<h2>Guia Completo de Atalhos de Teclado</h2>',
        '<table><tbody><tr><th><p>Atalho</p></th><th><p>Ação</p></th><th><p>Categoria</p></th></tr><tr><td><p><code>Ctrl + K</code></p></td><td><p>Abrir Busca Global / Command Palette</p></td><td><p>Navegação</p></td></tr><tr><td><p><code>Alt + ←</code> / <code>Alt + →</code></p></td><td><p>Voltar / Avançar no histórico (ou botões laterais do mouse)</p></td><td><p>Navegação</p></td></tr><tr><td><p><code>Ctrl + Clique</code></p></td><td><p>Abrir link da Sidebar, Breadcrumb, WikiLink ou Cartão em nova aba</p></td><td><p>Abas</p></td></tr><tr><td><p><code>Alt + W</code></p></td><td><p>Fechar aba ativa (se não estiver fixada)</p></td><td><p>Abas</p></td></tr><tr><td><p><code>Alt + Shift + T</code></p></td><td><p>Reabrir última aba fechada</p></td><td><p>Abas</p></td></tr><tr><td><p><code>Alt + 1</code> .. <code>Alt + 9</code></p></td><td><p>Alternar diretamente para a aba correspondente</p></td><td><p>Abas</p></td></tr><tr><td><p><code>Ctrl + \\</code> / <code>Esc</code></p></td><td><p>Alternar / Sair do Modo Foco (Zen Mode)</p></td><td><p>Foco</p></td></tr><tr><td><p><code>Alt + D</code></p></td><td><p>Abrir ou criar Nota de Hoje (Daily Note)</p></td><td><p>Produtividade</p></td></tr><tr><td><p><code>Alt + Shift + N</code></p></td><td><p>Abrir Captura Rápida (Nota de Hoje / Inbox)</p></td><td><p>Produtividade</p></td></tr><tr><td><p><code>/</code></p></td><td><p>Abrir Slash Menu de blocos no editor</p></td><td><p>Editor</p></td></tr><tr><td><p><code>[[</code></p></td><td><p>Inserir WikiLink ou criar nova página inline</p></td><td><p>Editor</p></td></tr><tr><td><p><code>Ctrl + Shift + H</code></p></td><td><p>Aplicar/alternar a última cor de marca-texto</p></td><td><p>Editor</p></td></tr><tr><td><p><code>:::info </code> / <code>&gt;&gt; </code></p></td><td><p>Criar Callout / Criar Toggle (seção recolhível)</p></td><td><p>Blocos</p></td></tr><tr><td><p><code>Alt + ↑</code> / <code>Alt + ↓</code></p></td><td><p>Mover bloco atual para cima ou para baixo</p></td><td><p>Blocos</p></td></tr><tr><td><p><code>Ctrl + Z</code> / <code>Ctrl + Y</code></p></td><td><p>Desfazer / Refazer (texto no editor ou ações estruturais)</p></td><td><p>Geral</p></td></tr></tbody></table>',
        '<h2>Teste Livre (Restaura ao Recarregar)</h2>',
        callout(
          'tip',
          '<p>Esta área é toda sua! Faça o experimento completo abaixo e depois pressione <code>F5</code> (ou clique em <strong>Restaurar agora</strong> no topo desta nota) para comprovar que o espaço <strong>Tutoriais</strong> volta ao estado original automaticamente.</p>',
          'Sandbox Interativo'
        ),
        taskList([
          { text: 'Edite este texto livremente ou adicione um Callout digitando <code>:::warning </code>' },
          { text: 'Marque estas caixas de tarefa para testar o checklist interativo' },
          { text: 'Digite <code>[[</code> logo abaixo para testar o autocomplete de WikiLinks' },
          { text: 'Experimente excluir esta nota na lixeira (ícone de lixeira no topo)' },
          { text: 'Pressione <strong>F5</strong> para recarregar o Zurea e confirmar que tudo voltou intacto!' },
        ]),
        `<p>Voltar ao início do guia: ${wiki('doc-tutorial-01', TITLES.t01)}.</p>`,
      ].join('')
    ),

    // 11
    baseDoc(
      'doc-tutorial-11',
      TITLES.t11,
      '📊',
      [
        callout(
          'info',
          '<p>Este guia detalha as novas ferramentas visuais e de segurança do Zurea: <strong>Visão de Calendário</strong>, <strong>Visão de Linha do Tempo (Timeline)</strong>, <strong>Blocos de Gráfico alimentados por Bases</strong> (no Editor e na Home) e o <strong>Histórico de Versões Diárias + Log de Edições de Hoje</strong>.</p>',
          'Visão Geral dos Recursos Avançados'
        ),

        '<h2>1. Visão de Calendário nas Bases de Dados</h2>',
        '<p>Qualquer Base de Dados pode ser visualizada em formato de <strong>Calendário</strong>. Basta criar ou alternar uma visão para o tipo <code>Calendário</code> no cabeçalho da base.</p>',
        '<ul>' +
          '<li><p><strong>Propriedade de Data automática:</strong> o Zurea seleciona automaticamente o primeiro campo do tipo <code>Data</code>. Se a base ainda não tiver um, clique no botão <strong>Criar propriedade Data</strong> com 1 clique.</p></li>' +
          '<li><p><strong>Modos Mês e Semana:</strong> alterne livremente entre visão mensal e semanal no canto superior direito, com botões <strong>Anterior / Hoje / Próximo</strong> e destaque em cor de acento no dia atual.</p></li>' +
          '<li><p><strong>Cores por Status/Select:</strong> escolha um campo <code>Select</code> para colorir a borda e o fundo suave dos cartões em cada dia.</p></li>' +
          '<li><p><strong>Criar direto no dia:</strong> passe o mouse em qualquer dia e clique no <code>+</code> para criar um registro já com a data daquela célula (aplicando o <em>template padrão</em> da base, se configurado).</p></li>' +
          '<li><p><strong>Arrastar e soltar (Drag &amp; Drop):</strong> arraste um cartão de um dia para outro para reagendar automaticamente a data do registro e sincronizar com o servidor.</p></li>' +
          '<li><p><strong>Experiência Mobile:</strong> no celular, o calendário se adapta para uma grade compacta com pontinhos coloridos nos dias ocupados e exibe a lista interativa do dia tocado logo abaixo.</p></li>' +
        '</ul>',

        '<h2>2. Visão de Linha do Tempo (Timeline / Gantt)</h2>',
        '<p>Ideal para projetos, cronogramas de estudo, investigações ou entregas com período definido. Alterne a visão da base para <code>Timeline</code>:</p>',
        '<ul>' +
          '<li><p><strong>Início e Término:</strong> configure o campo de <strong>Início</strong> e, opcionalmente, o de <strong>Término</strong> (se não houver término, o item aparece como barra de 1 dia). Se a base não tiver datas, clique em <strong>Criar campos Início &amp; Término</strong>.</p></li>' +
          '<li><p><strong>Zoom Dinâmico:</strong> alterne entre <code>Dia</code>, <code>Semana</code> e <code>Mês</code>. A linha vertical em destaque marca <strong>Hoje</strong>, e o botão <strong>Ir para Hoje</strong> centraliza a régua instantaneamente.</p></li>' +
          '<li><p><strong>Rolagem Sincronizada:</strong> a coluna fixa à esquerda mostra os nomes dos registros (clicáveis para abrir o detalhe) sincronizada com a grade horizontal à direita.</p></li>' +
          '<li><p><strong>Progresso na Barra:</strong> se a base possuir um campo <code>Rollup</code> de percentual (<code>% Marcados</code>) ou um campo numérico de progresso, a barra exibe automaticamente o preenchimento e a porcentagem.</p></li>' +
          '<li><p><strong>Arrastar e Redimensionar:</strong> arraste o corpo da barra para deslocar início e fim mantendo a duração; arraste a <strong>alça direita</strong> da barra para aumentar ou diminuir a data de término.</p></li>' +
          '<li><p><strong>Sem data agendada:</strong> registros sem data aparecem na gaveta recolhível no rodapé com botão rápido <strong>Hoje</strong> para agendá-los em 1 clique.</p></li>' +
        '</ul>',

        '<h2>3. Blocos de Gráfico Alimentados por Bases</h2>',
        '<p>Você pode incorporar gráficos 100% reativos (SVG puro, leves, compatíveis com todos os temas e impressão em PDF) alimentados ao vivo pelas suas Bases de Dados:</p>',
        '<ul>' +
          '<li><p><strong>4 tipos de gráfico:</strong> <code>Barras</code>, <code>Linha</code> (com área suave — ótimo para séries por data), <code>Rosca (Donut)</code> (com total central e legenda interativa) e <code>Progresso / KPI</code> (cartão de meta e percentual).</p></li>' +
          '<li><p><strong>4 métricas suportadas:</strong> <code>Contagem de itens</code>, <code>Soma</code>, <code>Média</code> e <code>% Concluídos</code> — lendo inclusive campos de <strong>Rollup</strong> e <strong>Fórmula</strong>.</p></li>' +
          '<li><p><strong>No Editor de Notas:</strong> digite <code>/grafico</code> ou <code>/chart</code> em qualquer nota. Passe o mouse sobre o bloco e clique na engrenagem para escolher a Base, Tipo, Agrupamento, Métrica e Meta.</p></li>' +
          '<li><p><strong>Na Tela Início (Home):</strong> acesse o <strong>Início</strong> e use a seção <strong>Gráficos de Bases → Adicionar gráfico</strong> para fixar vários mini gráficos ao vivo no seu painel inicial.</p></li>' +
        '</ul>',
        '<p>Abaixo está um <strong>bloco de gráfico interativo real</strong> — clique na engrenagem no canto superior direito dele para apontar para uma de suas bases e testar ao vivo:</p>',
        databaseChart({ title: 'Exemplo de Gráfico ao Vivo (clique na engrenagem)', chartType: 'bar', metric: 'count' }),

        '<h2>4. Histórico de Versões Diárias (15 dias) &amp; Log de Edições (Hoje)</h2>',
        '<p>Clique no botão <strong>Histórico</strong> no cabeçalho de qualquer nota (ou abra a busca <code>Ctrl+K</code> e execute <code>Histórico da nota</code>) para abrir o painel lateral com duas abas independentes:</p>',
        toggle(
          '📅 Aba 1 — Versões Diárias (Retenção de 15 dias)',
          '<ul>' +
            '<li><p><strong>Estado Inicial do Dia (Antes de Editar):</strong> na primeira edição que você faz em uma nota no dia, o Zurea salva o estado <em>exatamente como a nota estava antes de começar a editar hoje</em>. Mesmo que você faça 20 alterações ao longo do dia, a versão diária de <code>Hoje</code> continua preservando o ponto de partida seguro para voltar atrás.</p></li>' +
            '<li><p><strong>Comparar (Diff Visual) vs Visualizar texto:</strong> compare qualquer dia salvo com o conteúdo atual vendo adições em verde e remoções em vermelho tachado.</p></li>' +
            '<li><p><strong>Restaurar ou Excluir:</strong> restaure a nota com 1 confirmação (sincronizando automaticamente) ou exclua versões antigas tanto do dispositivo quanto do servidor. Versões com mais de 15 dias são limpas automaticamente.</p></li>' +
          '</ul>',
          true
        ),
        toggle(
          '⚡ Aba 2 — Log de Edições (Hoje) com Restauração de Blocos',
          '<ul>' +
            '<li><p><strong>Captura inteligente (5s):</strong> cada bloco de edição feito hoje é registrado automaticamente após 5 segundos de pausa na digitação (ou imediatamente ao trocar de nota), mostrando o horário exato, a contagem <code>+X / -Y</code> e os <strong>trechos removidos e adicionados</strong>.</p></li>' +
            '<li><p><strong>Restaurar pelo Log:</strong> cada cartão do log oferece até 3 ações diretas: <strong>Restaurar antes</strong> (desfaz aquela edição voltando ao estado anterior), <strong>Restaurar após</strong> (vai para o estado logo após aquela edição) e <strong>Reinserir trecho</strong> (reinsere um texto removido sem perder o que você escreveu depois).</p></li>' +
            '<li><p><strong>Limpeza automática na virada do dia:</strong> o log detalhado fica salvo apenas localmente no dispositivo e é apagado automaticamente à meia-noite (ou manualmente pelo botão <strong>Limpar hoje</strong>).</p></li>' +
          '</ul>',
          true
        ),

        callout(
          'tip',
          `<p>Dica prática: combine ${wiki('doc-tutorial-04', 'Bases de Dados, Rollups e Fórmulas')} com <strong>Timeline</strong> e <strong>Gráficos na Home</strong> para acompanhar estudos, projetos ou metas em tempo real no PC e no celular.</p>`,
          'Fluxo Recomendado'
        ),

        '<h2>Checklist Rápido para Testar Agora</h2>',
        taskList([
          { text: 'Abra uma Base de Dados e alterne para a visão <strong>Calendário</strong> — arraste um card para outro dia' },
          { text: 'Alterne para a visão <strong>Timeline</strong> e teste arrastar uma barra e redimensionar sua alça direita' },
          { text: 'Clique na engrenagem do gráfico acima (ou digite <code>/grafico</code>) e teste os 4 tipos visuais' },
          { text: 'Vá até <strong>Início</strong> e fixe um mini gráfico em <strong>Gráficos de Bases</strong>' },
          { text: 'Edite uma nota sua e abra o botão <strong>Histórico</strong> para testar o Diff e o <strong>Restaurar antes</strong> no Log de Hoje' },
        ]),
        `<p>Voltar ao mapa geral: ${wiki('doc-tutorial-01', TITLES.t01)}.</p>`,
      ].join(''),
      {
        cover: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #0f172a 0%, #0369a1 52%, #059669 100%)',
          positionY: 50,
        },
      }
    ),

    // 12
    baseDoc(
      'doc-tutorial-12',
      TITLES.t12,
      '🔐',
      [
        callout(
          'info',
          '<p>O <strong>Cofre Privado do Zurea</strong> protege espaços e notas sensíveis com criptografia autenticada <strong>AES-256-GCM</strong> diretamente no navegador, garantindo isolamento total enquanto o cofre estiver trancado.</p>',
          'Privacidade de Ponta a Ponta no Seu Workspace'
        ),

        '<h2>1. Como funciona a segurança real</h2>',
        '<p>Diferente de simples &quot;senhas visuais&quot; que apenas escondem a tela, o Cofre do Zurea cifra de fato o conteúdo antes de gravá-lo:</p>',
        '<ul>' +
          `<li><p><strong>Derivação de chave forte:</strong> seu PIN ou senha passa por ${hl('PBKDF2-SHA256 com 310.000 iterações', 'var(--hl-blue)')} e salt aleatório de 16 bytes via Web Crypto API nativa.</p></li>` +
          '<li><p><strong>Chave somente em memória RAM:</strong> enquanto o cofre está desbloqueado, a <code>CryptoKey</code> existe apenas na memória RAM da aba atual — nunca é gravada em <code>localStorage</code>, <code>IndexedDB</code> ou servidor.</p></li>' +
          '<li><p><strong>Envelope cifrado (<code>encryptedPayload</code>):</strong> antes de salvar no <code>IndexedDB</code> e antes de enviar no <code>PUT /api/workspace/sync</code>, campos sensíveis (<code>title</code>, <code>content</code>, <code>cover</code>, <code>properties</code>) são cifrados em <code>{ iv, ciphertext }</code>. Apenas metadados estruturais (<code>id</code>, <code>spaceId</code>, <code>isLocked</code>, <code>updatedAt</code>) ficam fora do envelope para que o merge LWW multi-dispositivo continue funcionando sem expor o texto.</p></li>' +
        '</ul>',

        '<h2>2. Ativação e Gestão do PIN</h2>',
        '<p>Acesse <strong>Configurações → Segurança &amp; Backups → Cofre Privado</strong>:</p>',
        '<ul>' +
          '<li><p><strong>Ativar Cofre:</strong> clique em <em>Ativar Cofre Privado</em> e defina um PIN ou senha com no mínimo <strong>6 caracteres</strong>.</p></li>' +
          '<li><p><strong>Alterar PIN/Senha:</strong> valida o PIN atual, recriptografa atomicamente o <code>verifier</code> e todas as notas protegidas com a nova chave, e limpa cadastros biométricos antigos.</p></li>' +
          '<li><p><strong>Desativar Cofre:</strong> exige o PIN atual e descriptografa todas as notas protegidas antes de remover a trava.</p></li>' +
        '</ul>',
        callout(
          'danger',
          '<p><strong>Atenção — Sem recuperação de PIN:</strong> o Zurea nunca armazena seu PIN em texto claro. Se você esquecer o PIN do cofre, <strong>não existe recuperação</strong> para as notas cifradas. Mantenha também sua rotina de backups descrita em ' +
            wiki('doc-tutorial-09', TITLES.t09) +
            '.</p>',
          'Guarde seu PIN com Segurança'
        ),

        '<h2>3. Biometria por Dispositivo (WebAuthn PRF)</h2>',
        toggle(
          '👆 Como ativar digital no Android PWA ou Windows Hello',
          '<ul>' +
            '<li><p>Com o cofre desbloqueado, clique em <strong>Ativar Biometria neste dispositivo</strong> em <em>Configurações → Segurança &amp; Backups</em>.</p></li>' +
            '<li><p>O Zurea usa <code>WebAuthn</code> com <code>userVerification: required</code> e a extensão <strong>PRF</strong> para derivar uma chave de embrulho (<em>wrapping key</em>) local que protege a chave do cofre apenas no <code>localStorage</code> daquele aparelho — nunca sincronizada.</p></li>' +
            '<li><p>Caso o navegador ainda não suporte a extensão WebAuthn PRF, o app avisa de forma transparente e mantém o desbloqueio completo por PIN/senha como fallback permanente.</p></li>' +
          '</ul>',
          true
        ),

        '<h2>4. Proteger Espaços e Notas + Isolamento Zero-Leak</h2>',
        '<p>Clique com o botão direito (ou no ícone <code>⋯</code>) sobre qualquer <strong>Espaço</strong> ou <strong>Nota</strong> na Sidebar e escolha <strong>Proteger no Cofre</strong> (ou <strong>Remover do Cofre</strong>).</p>',
        toggle(
          '🛡️ O que fica 100% oculto enquanto o Cofre está trancado?',
          '<ul>' +
            '<li><p><strong>Sidebar &amp; Espaço:</strong> espaços bloqueados mostram cadeado fechado e não expandem; clicar abre o modal de desbloqueio.</p></li>' +
            '<li><p><strong>Nota Aberta &amp; Abas/Breadcrumbs:</strong> ao trancar (manualmente pelo cadeado na Sidebar, por inatividade de 5/15/30 min ou ao sair da aba), o editor some instantaneamente do DOM e abas/breadcrumbs passam a exibir <code>Nota bloqueada 🔒</code>.</p></li>' +
            '<li><p><strong>Busca Rápida (Ctrl+K) &amp; Início (Home):</strong> nenhum título, trecho ou contador de item selado aparece nos resultados.</p></li>' +
            '<li><p><strong>Grafo, Backlinks, WikiLinks &amp; PageCards:</strong> referências para notas seladas exibem <code>Conteúdo bloqueado 🔒</code> sem revelar título ou prévia.</p></li>' +
            '<li><p><strong>Histórico Diário &amp; Exportação Markdown:</strong> notas protegidas não gravam logs em texto claro e ficam excluídas da exportação <code>.zip</code> enquanto trancadas.</p></li>' +
          '</ul>',
          true
        ),

        '<h2>5. Checklist Prático de Verificação</h2>',
        taskList([
          { text: 'Vá em <strong>Configurações → Segurança &amp; Backups</strong> e ative o <strong>Cofre Privado</strong>' },
          { text: 'Proteja um espaço ou nota de teste pelo menu <code>⋯</code> na Sidebar' },
          { text: 'Abra a nota protegida e clique no cadeado verde na Sidebar para <strong>Trancar Cofre</strong> — confirme que o conteúdo some imediatamente da tela' },
          { text: 'Pressione <code>Ctrl+K</code> com o cofre trancado e confirme que o texto da nota protegida não aparece na busca' },
          { text: 'Desbloqueie com seu PIN (ou biometria) e verifique que o conteúdo e o título da aba voltam instantaneamente' },
        ]),
        `<p>Veja também: ${wiki('doc-tutorial-09', TITLES.t09)} · Voltar ao mapa: ${wiki('doc-tutorial-01', TITLES.t01)}.</p>`,
      ].join(''),
      {
        cover: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #18181b 0%, #312e81 48%, #0f766e 100%)',
          positionY: 50,
        },
      }
    ),

    // 13
    baseDoc(
      'doc-tutorial-13',
      TITLES.t13,
      '🧠',
      [
        callout(
          'tip',
          '<p>Este guia reúne os <strong>3 grandes diferenciais de inteligência e estudo do Zurea</strong>: <strong>Revisão Espaçada (Flashcards SM-2)</strong>, <strong>Grafo Acionável</strong>, <strong>Assistente IA Contextual (BYOK &amp; Ollama)</strong> e <strong>Captura Inteligente (Voz, Foto/OCR, Compartilhar e Telegram)</strong>.</p>',
          'Estudo Ativo, IA Privada e Captura Sem Atrito'
        ),

        '<h2>1. Revisão Espaçada (Flashcards SM-2 direto das notas)</h2>',
        '<p>Qualquer nota sua pode gerar cartões de revisão automaticamente — sem precisar copiar nada para outro aplicativo:</p>',
        '<ul>' +
          '<li><p><strong>Em linha (<code>::</code>):</strong> escreva pergunta e resposta separadas por espaço + dois pontos duplos. Exemplo testável:</p></li>' +
        '</ul>',
        '<p>Qual algoritmo o Zurea usa para agendar revisões de flashcards? :: Algoritmo SM-2 com 4 níveis (Errei, Difícil, Bom e Fácil) e sincronização por cartão.</p>',
        '<ul>' +
          '<li><p><strong>Lacuna (<code>{{...}}</code>):</strong> envolva o termo-chave com chaves duplas. Exemplo testável:</p></li>' +
        '</ul>',
        '<p>O atalho global para abrir o Assistente IA do Zurea em qualquer tela é {{Alt+I}}.</p>',
        toggle(
          'Blocos Toggle também viram Flashcards?',
          '<p>Sim! O título do bloco Toggle vira a <strong>Frente (Pergunta)</strong> e o conteúdo interno vira o <strong>Verso (Resposta)</strong>. Abra <strong>Revisão (Flashcards)</strong> na barra lateral e use <code>Espaço</code> para revelar e teclas <code>1–4</code> para avaliar.</p>',
          false
        ),

        '<h2>2. Grafo Acionável (Órfãs, Esquecidas e Sugestões)</h2>',
        '<p>Abra o <strong>Grafo</strong> na barra lateral e clique no botão <strong>Insights</strong> no topo direito para agir sobre sua base de conhecimento:</p>',
        '<ul>' +
          '<li><p><strong>Órfãs:</strong> lista notas sem nenhum link <code>[[...]]</code> de entrada ou saída, com botões para <em>Focar</em> no grafo ou <em>Abrir</em>.</p></li>' +
          '<li><p><strong>Antigas:</strong> destaca notas paradas há <code>15d</code>, <code>30d</code> ou <code>60d</code> para revisão periódica.</p></li>' +
          '<li><p><strong>Links sugeridos:</strong> encontra notas que mencionam o título de outra ou compartilham termos-chave e permite clicar em <strong>Conectar em 1 clique</strong> para inserir o <code>[[WikiLink]]</code> automaticamente.</p></li>' +
        '</ul>',

        '<h2>3. Assistente IA Nativo (Gemini, OpenAI, Groq e Ollama)</h2>',
        '<p>Configure em <strong>Configurações → IA &amp; Integrações</strong>. Suas chaves de API ficam salvas <strong>apenas no dispositivo</strong> (nunca vão para o servidor) e notas trancadas no Cofre Privado nunca são lidas pela IA.</p>',
        toggle(
          '✨ O que você pode fazer pressionando Alt+I',
          '<ul>' +
            '<li><p><strong>Chat com suas Notas (RAG):</strong> pergunte sobre qualquer tema anotado no seu workspace e receba respostas em português com links clicáveis para as notas-fonte.</p></li>' +
            '<li><p><strong>Ações na Nota Atual:</strong> <em>Resumir nota</em>, <em>Reorganizar</em>, <em>Gerar Flashcards (::)</em> prontos para a Revisão Espaçada e <em>Extrair Tarefas</em> em checklist.</p></li>' +
            '<li><p><strong>Organizar (funciona até offline):</strong> sugere <em>Espaço recomendado</em>, <em>Links [[...]]</em> e <em>Tags #...</em> em 1 clique.</p></li>' +
          '</ul>',
          true
        ),

        '<h2>4. Captura Inteligente (Voz, Foto/OCR, Android Share e Telegram)</h2>',
        '<ul>' +
          '<li><p><strong>Ditado por Voz &amp; Foto/OCR:</strong> pressione <code>Alt+Shift+N</code> (ou o botão flutuante no celular) e use <strong>Ditar (Voz)</strong> em <code>pt-BR</code>, <strong>Foto / OCR</strong> para extrair texto de cadernos/quadros/prints e <strong>Estruturar IA</strong> para limpar o texto.</p></li>' +
          '<li><p><strong>Compartilhar com Zurea (Android / PWA):</strong> ao compartilhar um link do YouTube, Chrome ou WhatsApp e escolher <em>Zurea</em>, a Captura Rápida abre já preenchida pronta para salvar na Inbox.</p></li>' +
          '<li><p><strong>Bot do Telegram → Inbox:</strong> em <strong>Configurações → IA &amp; Integrações</strong> (como Admin do servidor), cole o Token do <code>@BotFather</code> e clique em <strong>Ativar Webhook automaticamente</strong> — sem editar arquivos <code>.env</code>.</p></li>' +
        '</ul>',

        '<h2>5. Checklist para experimentar agora</h2>',
        taskList([
          { text: 'Abra <strong>Revisão (Flashcards)</strong> na barra lateral e ative <em>Incluir Tutoriais</em> para testar os cartões desta nota' },
          { text: 'Abra o <strong>Grafo → Insights</strong> e veja suas notas órfãs, antigas e sugestões de conexão' },
          { text: 'Pressione <code>Alt+I</code> para abrir o <strong>Assistente IA</strong> e testar a aba <em>Organizar</em> (funciona mesmo sem chave de IA)' },
          { text: 'Pressione <code>Alt+Shift+N</code> e experimente <strong>Ditar (Voz)</strong> ou <strong>Foto / OCR</strong>' },
        ]),
        `<p>Voltar ao mapa completo: ${wiki('doc-tutorial-01', TITLES.t01)} · Ver privacidade do Cofre: ${wiki('doc-tutorial-12', TITLES.t12)}.</p>`,
      ].join(''),
      {
        cover: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #0F172A 0%, #3730A3 50%, #0EA5E9 100%)',
          positionY: 50,
        },
      }
    ),

    // 14
    baseDoc(
      'doc-tutorial-14',
      TITLES.t14,
      '✨',
      [
        callout(
          'tip',
          '<p>O Zurea integra uma <strong>suíte completa de IA com Google Gemini</strong> (também compatível com OpenAI, Groq e Ollama local). Suas chaves ficam salvas <strong>apenas no seu dispositivo</strong>, com roteamento inteligente entre modelo <strong>Flash</strong> (rápido) e <strong>Pro</strong> (análises profundas), streaming em tempo real e proteção automática de privacidade.</p>',
          'Como funciona a IA no Zurea'
        ),

        '<h2>1. Configuração Inicial (Roteamento Flash vs. Pro)</h2>',
        '<ol>' +
          '<li><p>Abra <strong>Configurações → IA &amp; Integrações</strong>.</p></li>' +
          '<li><p>Selecione <strong>Google Gemini</strong> (chave gratuita no Google AI Studio) e cole sua API Key.</p></li>' +
          '<li><p>Confirme o <strong>Modelo rápido</strong> (ex.: <code>gemini-2.5-flash</code> — usado no editor, tags, títulos e quizzes) e o <strong>Modelo avançado / Pro</strong> (ex.: <code>gemini-2.5-pro</code> — usado em Chat RAG, Revisão Periódica e Nota-Mestre).</p></li>' +
          '<li><p>Clique em <strong>Testar conexão</strong> e <strong>Salvar</strong>.</p></li>' +
        '</ol>',

        '<h2>2. Ações Diretas no Editor (/ia e Menu de Seleção)</h2>',
        '<p>Você pode acionar a IA sem sair do texto de duas formas: <strong>selecionando qualquer trecho</strong> e clicando em <strong>✨ IA</strong> no menu flutuante, ou digitando <code>/ia</code> em uma linha vazia.</p>',
        toggle(
          'Ver todas as ações disponíveis no editor',
          '<ul>' +
            '<li><p><strong>Organizar rascunho:</strong> transforma anotações soltas em estrutura limpa com títulos e tópicos.</p></li>' +
            '<li><p><strong>Resumo em níveis:</strong> gera <em>TL;DR (1 frase)</em>, <em>tópicos (bullet points)</em> ou <em>Resumo Executivo</em> com botão <strong>Inserir no topo</strong>.</p></li>' +
            '<li><p><strong>Reescrita contextual:</strong> ajusta o tom (<em>formal</em>, <em>direto</em>, <em>técnico</em>, <em>didático</em>), corrige gramática/clareza ou expande um conceito.</p></li>' +
            '<li><p><strong>Converter formato:</strong> transforma parágrafos em <strong>tabela Markdown</strong>, <strong>checklist de tarefas</strong> ou <strong>passo a passo numerado</strong>.</p></li>' +
            '<li><p><strong>Continuar escrevendo:</strong> completa seu raciocínio usando o contexto anterior da nota.</p></li>' +
          '</ul>',
          true
        ),
        callout(
          'info',
          '<p><strong>Regra de segurança editorial:</strong> a IA <em>nunca</em> sobrescreve seu texto automaticamente. Ela exibe um cartão de <strong>Preview em streaming</strong> com botão <strong>Comparar (Original vs. Sugestão)</strong>, <strong>Parar</strong>, <strong>Substituir</strong>, <strong>Inserir no topo</strong>, <strong>Inserir abaixo</strong>, <strong>Tentar novamente</strong> e <strong>Descartar</strong>.</p>',
          'Preview e Diff Não-Destrutivo'
        ),

        '<h2>3. Organização e PKM (Aba "PKM" no Assistente IA)</h2>',
        '<p>Pressione <code>Alt+I</code> (ou clique em <strong>✨ IA</strong> no topo da nota) e abra a aba <strong>PKM</strong> para usar <em>Structured Outputs</em> (JSON Schema):</p>',
        '<ul>' +
          '<li><p><strong>Título &amp; Resumo (Card):</strong> sugere um título objetivo e uma descrição curta que fica salva nos <strong>cards da visualização do Espaço</strong>.</p></li>' +
          '<li><p><strong>Auto-tagging:</strong> identifica tags que você <em>já usa no app</em> (destacadas como <code>existente</code>) e sugere novas apenas quando necessário, com aceite em 1 clique.</p></li>' +
          '<li><p><strong>Links Semânticos:</strong> encontra outras notas relacionadas ao assunto atual e insere <code>[[WikiLinks]]</code> com justificativa.</p></li>' +
          '<li><p><strong>Ações, Prazos e Responsáveis:</strong> extrai tarefas e datas do texto permitindo enviar para o <strong>checklist da nota</strong> ou direto para a <strong>Nota Diária da data extraída</strong>.</p></li>' +
        '</ul>',

        '<h2>4. Estudar com IA (Aba "Estudar")</h2>',
        '<p>Na aba <strong>Estudar</strong> do Assistente IA (<code>Alt+I</code>), você tem 4 ferramentas de aprendizagem ativa:</p>',
        '<ul>' +
          '<li><p><strong>Flashcards:</strong> gera cartões estruturados (<em>Frente / Verso</em>) com prévia interativa de virar cartão, botão <strong>Salvar na nota (SM-2)</strong> e download em <strong>CSV compatível com Anki</strong>.</p></li>' +
          '<li><p><strong>Quiz Comentado:</strong> gera questões de múltipla escolha e Verdadeiro/Falso baseadas estritamente na nota, com correção imediata, explicação do gabarito e placar final.</p></li>' +
          '<li><p><strong>Técnica Feynman:</strong> explica a nota (ou um trecho colado) com analogias simples do dia a dia e aponta <strong>lacunas</strong> que ainda faltam aprofundar.</p></li>' +
          '<li><p><strong>Nota-Mestre (Síntese de Múltiplas Notas):</strong> selecione 2 ou mais notas para consolidá-las em uma única nota-mestre sem redundâncias usando o modelo <code>Pro</code>.</p></li>' +
        '</ul>',

        '<h2>5. Busca Semântica, Chat RAG e Revisão Periódica</h2>',
        '<ul>' +
          '<li><p><strong>Busca Semântica (<code>Ctrl+K</code>):</strong> clique no botão <strong>✨ Semântica</strong> na barra de pesquisa e em <strong>Indexar agora</strong>. Suas notas são vetorizadas localmente com <code>text-embedding-004</code> no <code>IndexedDB</code> (atualização incremental apenas para notas alteradas) e ranqueadas por significado.</p></li>' +
          '<li><p><strong>Chat RAG com Citações:</strong> na aba <strong>Chat</strong> (<code>Alt+I</code>), faça perguntas sobre todo o seu acervo — a IA busca por embeddings + palavras-chave, responde em streaming com o modelo <code>Pro</code> e exibe chips clicáveis das notas consultadas.</p></li>' +
          '<li><p><strong>Revisão Semanal (7d) e Mensal (30d):</strong> clique nos botões de revisão no topo do Chat para gerar um panorama dos temas recentes, pendências abertas e ideias esquecidas, podendo salvar o resultado como nota.</p></li>' +
        '</ul>',

        '<h2>6. Multimodalidade Nativa do Gemini (Áudio, Foto/OCR e PDF)</h2>',
        '<ul>' +
          '<li><p><strong>Áudio → Nota estruturada:</strong> na <strong>Captura Rápida</strong> (<code>Alt+Shift+N</code>), clique em <strong>Áudio → IA</strong> para gravar pelo microfone ou em <strong>Arquivo áudio</strong> (<code>.mp3</code>, <code>.m4a</code>, <code>.wav</code>). O Gemini retorna uma nota limpa organizada em tópicos com tarefas extraídas.</p></li>' +
          '<li><p><strong>Foto / OCR Inteligente:</strong> clique em <strong>Foto / OCR</strong> na Captura Rápida e envie foto de caderno, quadro branco ou livro — o Gemini transcreve e <strong>reconstrói tabelas em Markdown real</strong>.</p></li>' +
          '<li><p><strong>Fichamento de PDF:</strong> ao anexar qualquer PDF em uma nota, clique no botão <strong>✨ Fichar PDF</strong> no próprio card do anexo para inserir automaticamente um fichamento estruturado logo abaixo do arquivo.</p></li>' +
        '</ul>',

        '<h2>7. Trava de Privacidade (aiDisabled &amp; Cofre)</h2>',
        callout(
          'warning',
          '<p>Qualquer nota dentro do <strong>Cofre</strong> ou marcada com <strong>Desativar IA nesta nota</strong> (no botão <code>T</code> → <em>Personalizar página</em>) é <strong>100% bloqueada</strong>: os botões de IA são desabilitados na interface, nenhum conteúdo sai do dispositivo e eventuais vetores de embeddings são removidos automaticamente.</p>',
          'Privacidade Garantida'
        ),

        '<h2>7. Dicas extras no Celular &amp; PDF</h2>',
        '<ul>' +
          '<li><p><strong>Títulos interativos no celular:</strong> um <strong>toque rápido</strong> no título expande ou recolhe a seção sem abrir o teclado; <strong>segurar por meio segundo</strong> abre o editor para alterar o texto do título.</p></li>' +
          '<li><p><strong>Exportar PDF A4:</strong> no navegador/desktop abre a impressão editorial multipágina; no <strong>Android APK</strong> gera diretamente um arquivo <code>.pdf</code> A4 multipágina pronto para salvar ou compartilhar.</p></li>' +
        '</ul>',

        '<h2>8. Checklist prático — experimente agora</h2>',
        taskList([
          { text: 'Selecione um parágrafo desta nota, clique em <strong>✨ IA → Reescrever: tom direto</strong> e teste o botão <strong>Comparar</strong>' },
          { text: 'Digite <code>/ia</code> em uma nova linha para ver todos os comandos rápidos no editor' },
          { text: 'Pressione <code>Alt+I</code> → aba <strong>PKM</strong> → clique em <strong>Analisar tudo</strong>' },
          { text: 'Pressione <code>Alt+I</code> → aba <strong>Estudar</strong> → gere um <strong>Quiz Comentado</strong> ou <strong>Flashcards (Anki CSV)</strong>' },
          { text: 'Pressione <code>Ctrl+K</code> → ative <strong>✨ Semântica</strong> → clique em <strong>Indexar agora</strong>' },
        ]),
        `<p>Voltar ao mapa completo: ${wiki('doc-tutorial-01', TITLES.t01)} · Ver Cofre e Criptografia: ${wiki('doc-tutorial-12', TITLES.t12)}.</p>`,
      ].join(''),
      {
        cover: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #1E1B4B 0%, #4F46E5 50%, #06B6D4 100%)',
          positionY: 50,
        },
      }
    ),
  ];

  return { space, documents };
}

const TUTORIALS_DISMISSED_KEY = 'zurea_tutorials_dismissed_v1';

export function getTutorialsDismissedLocal(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(TUTORIALS_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setTutorialsDismissedLocal(dismissed: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (dismissed) localStorage.setItem(TUTORIALS_DISMISSED_KEY, 'true');
    else localStorage.removeItem(TUTORIALS_DISMISSED_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isTutorialsDismissed(ws?: WorkspaceState | null): boolean {
  if (typeof ws?.settings?.tutorialsDismissed === 'boolean') {
    return ws.settings.tutorialsDismissed;
  }
  return getTutorialsDismissedLocal();
}

/**
 * Restores the canonical `Tutoriais` space and its 12 tutorial documents (`doc-tutorial-01`..`12`)
 * while preserving all user spaces and any user-created documents.
 * If the user explicitly deleted/dismissed tutorials (`tutorialsDismissed: true`),
 * they are NOT re-injected on reload unless `options.forceRestore` is true.
 */
export function applyTutorialSeedToWorkspace(
  ws: WorkspaceState,
  options?: { forceRestore?: boolean }
): WorkspaceState {
  if (!options?.forceRestore && isTutorialsDismissed(ws)) {
    return {
      ...ws,
      spaces: (ws.spaces ?? []).filter((s) => !isTutorialSpace(s)),
      documents: (ws.documents ?? []).filter((d) => !isTutorialDocument(d)),
    };
  }

  if (options?.forceRestore) {
    setTutorialsDismissedLocal(false);
  }

  const { space: tutorialSpace, documents: tutorialDocs } = buildTutorialSeed();
  const tutorialDocIds = new Set(tutorialDocs.map((d) => d.id));

  const existingTutorialSpace = (ws.spaces ?? []).find((s) => s.id === TUTORIAL_SPACE_ID);
  const hiddenIds = ws.settings?.sidebarPrefs?.hiddenSpaceIds ?? [];
  const preserveHidden = options?.forceRestore
    ? false
    : Boolean(existingTutorialSpace?.isHidden || hiddenIds.includes(TUTORIAL_SPACE_ID));

  const otherSpaces = (ws.spaces ?? []).filter((s) => s.id !== TUTORIAL_SPACE_ID);
  const nextSpaces = [
    ...otherSpaces,
    {
      ...tutorialSpace,
      isHidden: preserveHidden,
      order: existingTutorialSpace?.order,
    },
  ];

  const otherDocs = (ws.documents ?? []).filter((d) => !tutorialDocIds.has(d.id));
  const nextDocs = [...otherDocs, ...tutorialDocs];

  return {
    ...ws,
    settings: ws.settings
      ? { ...ws.settings, tutorialsDismissed: false }
      : ws.settings,
    spaces: nextSpaces,
    documents: nextDocs,
  };
}

export function removeTutorialItemsFromWorkspace(ws: WorkspaceState): WorkspaceState {
  setTutorialsDismissedLocal(true);
  return {
    ...ws,
    settings: ws.settings
      ? { ...ws.settings, tutorialsDismissed: true }
      : {
          accentColor: 'indigo',
          editorFontSize: 'md',
          defaultWideDocs: false,
          tutorialsDismissed: true,
        },
    spaces: (ws.spaces ?? []).filter((s) => !isTutorialSpace(s)),
    documents: (ws.documents ?? []).filter((d) => !isTutorialDocument(d)),
  };
}

/**
 * Strips ephemeral sandbox tutorial items (`space-tutoriais` and `doc-tutorial-*`)
 * from remote sync payloads so local experiments never cause version conflicts or sync loops.
 */
export function stripTutorialItemsForSync(ws: WorkspaceState): WorkspaceState {
  return {
    ...ws,
    spaces: (ws.spaces ?? []).filter((s) => !isTutorialSpace(s)),
    documents: (ws.documents ?? []).filter((d) => !isTutorialDocument(d)),
  };
}
