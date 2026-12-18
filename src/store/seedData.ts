import {
  Database,
  DatabaseView,
  DEFAULT_FONT_SIZES,
  DEFAULT_HIGHLIGHT_COLORS,
  DEFAULT_TEXT_COLORS,
  Entity,
  WorkspaceState,
} from '../types/workspace';

function offsetDateIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createEmptyWorkspaceState(options?: {
  tutorialsDismissed?: boolean;
}): WorkspaceState {
  return {
    workspaceName: 'Meu Workspace',
    theme: 'graphite',
    settings: {
      accentColor: 'indigo',
      editorFontSize: 'md',
      defaultWideDocs: false,
      language: 'pt',
      highlightColors: [...DEFAULT_HIGHLIGHT_COLORS],
      textColors: [...DEFAULT_TEXT_COLORS],
      fontSizes: [...DEFAULT_FONT_SIZES],
      tableFontSize: '13px',
      tutorialsDismissed: options?.tutorialsDismissed ?? false,
    },
    spaces: [],
    databases: [],
    entities: [],
    views: [],
    documents: [],
    whiteboards: [],
    comments: {},
    customTemplates: [],
    favorites: [],
    inbox: [],
  };
}

export function createSeedData(): WorkspaceState {
  const now = new Date().toISOString();

  const spaces = [
    {
      id: 'space-projetos',
      name: 'Projetos & Tarefas',
      icon: '🚀',
      color: '#4F46E5',
      defaultViewMode: 'gallery' as const,
      cardPreview: 'cover' as const,
      cardSize: 'medium' as const,
      showPageIcon: true,
      createdAt: now,
    },
    {
      id: 'space-conhecimento',
      name: 'Base de Conhecimento',
      icon: '📚',
      color: '#059669',
      defaultViewMode: 'list' as const,
      showPageIcon: true,
      createdAt: now,
    },
    {
      id: 'space-pessoal',
      name: 'Rotina & Hábitos',
      icon: '🌱',
      color: '#D97706',
      defaultViewMode: 'list' as const,
      showPageIcon: true,
      createdAt: now,
    },
  ];

  const databases: Database[] = [
    {
      id: 'db-projetos',
      spaceId: 'space-projetos',
      name: 'Projetos',
      icon: '🎯',
      color: '#4F46E5',
      fields: [
        {
          id: 'f-proj-status',
          name: 'Status',
          type: 'select',
          options: [
            { id: 'opt-p-plan', label: 'Planejamento', color: '#94A3B8' },
            { id: 'opt-p-prog', label: 'Em Andamento', color: '#3B82F6' },
            { id: 'opt-p-done', label: 'Concluído', color: '#10B981' },
          ],
        },
        {
          id: 'f-proj-prio',
          name: 'Prioridade',
          type: 'select',
          options: [
            { id: 'opt-pp-high', label: 'Alta', color: '#EF4444' },
            { id: 'opt-pp-med', label: 'Média', color: '#F59E0B' },
            { id: 'opt-pp-low', label: 'Baixa', color: '#10B981' },
          ],
        },
        { id: 'f-proj-start', name: 'Início', type: 'date' },
        { id: 'f-proj-due', name: 'Prazo', type: 'date' },
        {
          id: 'f-proj-tasks',
          name: 'Tarefas',
          type: 'relation',
          targetDatabaseId: 'db-tarefas',
          reverseFieldId: 'f-task-proj',
        },
        {
          id: 'f-proj-progress',
          name: 'Progresso',
          type: 'rollup',
          rollupConfig: {
            relationPropertyId: 'f-proj-tasks',
            targetPropertyId: 'f-task-done',
            aggregation: 'percent_checked',
          },
        },
      ],
      automations: [],
      buttons: [],
      createdAt: now,
    },
    {
      id: 'db-tarefas',
      spaceId: 'space-projetos',
      name: 'Tarefas',
      icon: '✅',
      color: '#0284C7',
      fields: [
        {
          id: 'f-task-status',
          name: 'Status',
          type: 'select',
          options: [
            { id: 'opt-t-todo', label: 'A Fazer', color: '#94A3B8' },
            { id: 'opt-t-doing', label: 'Fazendo', color: '#3B82F6' },
            { id: 'opt-t-rev', label: 'Revisão', color: '#8B5CF6' },
            { id: 'opt-t-done', label: 'Feito', color: '#10B981' },
          ],
        },
        {
          id: 'f-task-prio',
          name: 'Prioridade',
          type: 'select',
          options: [
            { id: 'opt-tp-high', label: 'Alta', color: '#EF4444' },
            { id: 'opt-tp-med', label: 'Média', color: '#F59E0B' },
            { id: 'opt-tp-low', label: 'Baixa', color: '#10B981' },
          ],
        },
        {
          id: 'f-task-proj',
          name: 'Projeto',
          type: 'relation',
          targetDatabaseId: 'db-projetos',
          reverseFieldId: 'f-proj-tasks',
        },
        { id: 'f-task-due', name: 'Entrega', type: 'date' },
        { id: 'f-task-done', name: 'Concluída', type: 'checkbox' },
      ],
      automations: [],
      buttons: [],
      createdAt: now,
    },
    {
      id: 'db-leituras',
      spaceId: 'space-conhecimento',
      name: 'Livros & Artigos',
      icon: '📖',
      color: '#059669',
      fields: [
        {
          id: 'f-lib-type',
          name: 'Tipo',
          type: 'select',
          options: [
            { id: 'opt-l-book', label: 'Livro', color: '#4F46E5' },
            { id: 'opt-l-art', label: 'Artigo', color: '#0891B2' },
            { id: 'opt-l-course', label: 'Curso', color: '#D97706' },
          ],
        },
        {
          id: 'f-lib-status',
          name: 'Status',
          type: 'select',
          options: [
            { id: 'opt-ls-want', label: 'Quero Ler', color: '#94A3B8' },
            { id: 'opt-ls-reading', label: 'Lendo', color: '#3B82F6' },
            { id: 'opt-ls-done', label: 'Concluído', color: '#10B981' },
          ],
        },
        {
          id: 'f-lib-tags',
          name: 'Tema',
          type: 'multi-select',
          options: [
            { id: 'ltag-tech', label: 'Tecnologia', color: '#3B82F6' },
            { id: 'ltag-prod', label: 'Produtividade', color: '#10B981' },
            { id: 'ltag-design', label: 'Design', color: '#8B5CF6' },
            { id: 'ltag-sec', label: 'Privacidade', color: '#F59E0B' },
          ],
        },
        { id: 'f-lib-rating', name: 'Nota (1–5)', type: 'number' },
        { id: 'f-lib-done', name: 'Concluído', type: 'checkbox' },
      ],
      automations: [],
      buttons: [],
      createdAt: now,
    },
    {
      id: 'db-habitos',
      spaceId: 'space-pessoal',
      name: 'Hábitos & Metas',
      icon: '✨',
      color: '#D97706',
      fields: [
        {
          id: 'f-hab-pillar',
          name: 'Pilar',
          type: 'select',
          options: [
            { id: 'opt-h-health', label: 'Saúde', color: '#10B981' },
            { id: 'opt-h-focus', label: 'Foco', color: '#4F46E5' },
            { id: 'opt-h-fin', label: 'Finanças', color: '#F59E0B' },
            { id: 'opt-h-read', label: 'Leitura', color: '#0891B2' },
          ],
        },
        { id: 'f-hab-date', name: 'Data', type: 'date' },
        { id: 'f-hab-done', name: 'Feito', type: 'checkbox' },
      ],
      automations: [],
      buttons: [],
      createdAt: now,
    },
  ];

  const views: DatabaseView[] = [
    {
      id: 'view-proj-table',
      spaceId: 'space-projetos',
      databaseId: 'db-projetos',
      name: 'Tabela de Projetos',
      icon: '🎯',
      type: 'table',
      openPagesIn: 'side-peek',
      createdAt: now,
    },
    {
      id: 'view-proj-timeline',
      spaceId: 'space-projetos',
      databaseId: 'db-projetos',
      name: 'Cronograma de Projetos',
      icon: '📅',
      type: 'timeline',
      timelineConfig: {
        startDatePropertyId: 'f-proj-start',
        endDatePropertyId: 'f-proj-due',
        zoom: 'week',
        colorByPropertyId: 'f-proj-status',
      },
      createdAt: now,
    },
    {
      id: 'view-tasks-kanban',
      spaceId: 'space-projetos',
      databaseId: 'db-tarefas',
      name: 'Kanban de Tarefas',
      icon: '📋',
      type: 'board',
      groupByFieldId: 'f-task-status',
      createdAt: now,
    },
    {
      id: 'view-tasks-calendar',
      spaceId: 'space-projetos',
      databaseId: 'db-tarefas',
      name: 'Calendário de Entregas',
      icon: '🗓️',
      type: 'calendar',
      calendarConfig: {
        datePropertyId: 'f-task-due',
        mode: 'month',
        colorByPropertyId: 'f-task-prio',
      },
      createdAt: now,
    },
    {
      id: 'view-lib-table',
      spaceId: 'space-conhecimento',
      databaseId: 'db-leituras',
      name: 'Biblioteca de Leituras',
      icon: '📖',
      type: 'table',
      openPagesIn: 'side-peek',
      createdAt: now,
    },
    {
      id: 'view-hab-table',
      spaceId: 'space-pessoal',
      databaseId: 'db-habitos',
      name: 'Painel de Hábitos',
      icon: '✨',
      type: 'table',
      createdAt: now,
    },
  ];

  const entities: Entity[] = [
    // Projetos
    {
      id: 'ent-proj-1',
      databaseId: 'db-projetos',
      name: 'Lançamento do Site Pessoal',
      values: {
        'f-proj-status': 'opt-p-prog',
        'f-proj-prio': 'opt-pp-high',
        'f-proj-start': offsetDateIso(-3),
        'f-proj-due': offsetDateIso(7),
        'f-proj-tasks': ['ent-task-1', 'ent-task-2', 'ent-task-3'],
      },
      content: '<p>Estruturar portfólio, blog em Markdown e formulário de contato com foco em desempenho.</p>',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-proj-2',
      databaseId: 'db-projetos',
      name: 'Organizar Home Lab & Backup',
      values: {
        'f-proj-status': 'opt-p-prog',
        'f-proj-prio': 'opt-pp-med',
        'f-proj-start': offsetDateIso(-1),
        'f-proj-due': offsetDateIso(12),
        'f-proj-tasks': ['ent-task-4', 'ent-task-5'],
      },
      content: '<p>Configurar servidor self-hosted com Docker, HTTPS automático e rotina semanal de backup.</p>',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-proj-3',
      databaseId: 'db-projetos',
      name: 'Plano de Estudos Trimestral',
      values: {
        'f-proj-status': 'opt-p-plan',
        'f-proj-prio': 'opt-pp-low',
        'f-proj-start': offsetDateIso(2),
        'f-proj-due': offsetDateIso(20),
        'f-proj-tasks': [],
      },
      content: '<p>Definir leituras principais, revisões semanais e notas conectadas no Grafo.</p>',
      createdAt: now,
      updatedAt: now,
    },

    // Tarefas
    {
      id: 'ent-task-1',
      databaseId: 'db-tarefas',
      name: 'Definir identidade visual e paleta de cores',
      values: {
        'f-task-status': 'opt-t-done',
        'f-task-prio': 'opt-tp-high',
        'f-task-proj': ['ent-proj-1'],
        'f-task-due': offsetDateIso(-1),
        'f-task-done': true,
      },
      content: '<p>Paleta definida e validada nos temas claro e escuro.</p>',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-task-2',
      databaseId: 'db-tarefas',
      name: 'Escrever página Sobre e projetos em destaque',
      values: {
        'f-task-status': 'opt-t-doing',
        'f-task-prio': 'opt-tp-high',
        'f-task-proj': ['ent-proj-1'],
        'f-task-due': offsetDateIso(2),
        'f-task-done': false,
      },
      content: '<p>Incluir capturas de tela e links de demonstração.</p>',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-task-3',
      databaseId: 'db-tarefas',
      name: 'Publicar com domínio personalizado e HTTPS',
      values: {
        'f-task-status': 'opt-t-todo',
        'f-task-prio': 'opt-tp-med',
        'f-task-proj': ['ent-proj-1'],
        'f-task-due': offsetDateIso(6),
        'f-task-done': false,
      },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-task-4',
      databaseId: 'db-tarefas',
      name: 'Subir container Docker do Zurea Sync',
      values: {
        'f-task-status': 'opt-t-done',
        'f-task-prio': 'opt-tp-high',
        'f-task-proj': ['ent-proj-2'],
        'f-task-due': offsetDateIso(0),
        'f-task-done': true,
      },
      content: '<p>Validado via <code>/api/health</code> com resposta 200 OK.</p>',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-task-5',
      databaseId: 'db-tarefas',
      name: 'Agendar backup online do SQLite WAL',
      values: {
        'f-task-status': 'opt-t-rev',
        'f-task-prio': 'opt-tp-med',
        'f-task-proj': ['ent-proj-2'],
        'f-task-due': offsetDateIso(4),
        'f-task-done': false,
      },
      content: '',
      createdAt: now,
      updatedAt: now,
    },

    // Biblioteca
    {
      id: 'ent-lib-1',
      databaseId: 'db-leituras',
      name: 'Designing Data-Intensive Applications',
      values: {
        'f-lib-type': 'opt-l-book',
        'f-lib-status': 'opt-ls-reading',
        'f-lib-tags': ['ltag-tech'],
        'f-lib-rating': 5,
        'f-lib-done': false,
      },
      content: '<p>Referência essencial sobre armazenamento local, replicação e resolução de conflitos.</p>',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-lib-2',
      databaseId: 'db-leituras',
      name: 'Local-First Software: You Own Your Data',
      values: {
        'f-lib-type': 'opt-l-art',
        'f-lib-status': 'opt-ls-done',
        'f-lib-tags': ['ltag-tech', 'ltag-sec'],
        'f-lib-rating': 5,
        'f-lib-done': true,
      },
      content: '<p>Manifesto clássico sobre software offline-first, velocidade instantânea e posse dos dados.</p>',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-lib-3',
      databaseId: 'db-leituras',
      name: 'Building a Second Brain',
      values: {
        'f-lib-type': 'opt-l-book',
        'f-lib-status': 'opt-ls-done',
        'f-lib-tags': ['ltag-prod'],
        'f-lib-rating': 4,
        'f-lib-done': true,
      },
      content: '<p>Método CODE e PARA para organizar notas e projetos com menos atrito.</p>',
      createdAt: now,
      updatedAt: now,
    },

    // Hábitos
    {
      id: 'ent-hab-1',
      databaseId: 'db-habitos',
      name: '30 min de leitura focada',
      values: {
        'f-hab-pillar': 'opt-h-read',
        'f-hab-date': offsetDateIso(0),
        'f-hab-done': true,
      },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-hab-2',
      databaseId: 'db-habitos',
      name: 'Revisão de metas da semana',
      values: {
        'f-hab-pillar': 'opt-h-focus',
        'f-hab-date': offsetDateIso(1),
        'f-hab-done': false,
      },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ent-hab-3',
      databaseId: 'db-habitos',
      name: 'Treino físico / Caminhada',
      values: {
        'f-hab-pillar': 'opt-h-health',
        'f-hab-date': offsetDateIso(0),
        'f-hab-done': true,
      },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const documents = [
    {
      id: 'doc-getting-started',
      spaceId: 'space-projetos',
      title: 'Início Rápido — Workspace de Demonstração',
      icon: '✨',
      isPrivate: false,
      cover: {
        type: 'gradient' as const,
        value: 'linear-gradient(135deg, #4f46e5 0%, #0ea5e9 55%, #10b981 100%)',
        positionY: 50,
      },
      content: `
        <h1>Bem-vindo ao seu Workspace Zurea</h1>
        <div data-callout="true" data-variant="tip" data-icon="tip" data-title="Dados de Demonstração" class="zurea-callout zurea-callout-tip">
          <p>Este workspace vem preenchido com exemplos prontos de <strong>Projetos, Tarefas, Rollups, Leituras e Hábitos</strong> para você testar o Zurea imediatamente. Quando quiser começar do zero, acesse <strong>Configurações → Geral &amp; Dados → Limpar Workspace</strong>.</p>
        </div>
        <h2>O que explorar agora</h2>
        <ul data-type="taskList">
          <li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Abrir a <strong>Tabela de Projetos</strong> para ver o cálculo automático de progresso via Rollup.</p></div></li>
          <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Arrastar cartões no <strong>Kanban de Tarefas</strong> ou no <strong>Calendário de Entregas</strong>.</p></div></li>
          <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Digitar <code>/</code> para inserir Callouts, Toggles ou Gráficos, e <code>[[</code> para conectar notas como <span data-wiki-link="" data-target-id="doc-local-first" data-target-type="document" data-label="Arquitetura Local-First &amp; Privacidade" data-fallback-label="Arquitetura Local-First &amp; Privacidade" class="zurea-wiki-link">[[Arquitetura Local-First &amp; Privacidade]]</span>.</p></div></li>
          <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Explorar as conexões no <strong>Grafo de Conhecimento</strong> na barra lateral.</p></div></li>
        </ul>
        <div data-toggle-block="true" data-open="false" class="zurea-toggle-block">
          <div data-toggle-summary="true" class="zurea-toggle-summary">Dica rápida sobre o espaço Tutoriais</div>
          <div data-toggle-content="true" class="zurea-toggle-content">
            <p>O espaço <strong>Tutoriais</strong> traz 12 guias interativos sobre todos os recursos do Zurea. Você pode excluí-lo quando não precisar mais e restaurá-lo a qualquer momento em <strong>Configurações → Geral &amp; Dados</strong>.</p>
          </div>
        </div>
      `,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'doc-local-first',
      spaceId: 'space-conhecimento',
      title: 'Arquitetura Local-First & Privacidade',
      icon: '🛡️',
      isPrivate: false,
      content: `
        <h1>Por que Local-First?</h1>
        <p>Em aplicativos <mark data-color="var(--hl-blue)" style="background-color: var(--hl-blue); color: inherit">Local-First</mark>, seus dados vivem primeiro no seu próprio dispositivo (<code>IndexedDB</code> e espelho atômico no Desktop). Isso garante leitura instantânea, edição 100% offline e soberania total sobre suas anotações.</p>
        <div data-callout="true" data-variant="info" data-icon="info" data-title="Sincronização Opcional" class="zurea-callout zurea-callout-info">
          <p>Você pode usar o Zurea sem conta ou conectar ao seu próprio servidor self-hosted em <strong>Configurações → Armazenamento</strong>.</p>
        </div>
        <p>Veja também: <span data-wiki-link="" data-target-id="doc-estudos-metodo" data-target-type="document" data-label="Método de Estudos &amp; Revisão Espaçada" data-fallback-label="Método de Estudos &amp; Revisão Espaçada" class="zurea-wiki-link">[[Método de Estudos &amp; Revisão Espaçada]]</span> e <span data-wiki-link="" data-target-id="doc-getting-started" data-target-type="document" data-label="Início Rápido — Workspace de Demonstração" data-fallback-label="Início Rápido — Workspace de Demonstração" class="zurea-wiki-link">[[Início Rápido — Workspace de Demonstração]]</span>.</p>
      `,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'doc-estudos-metodo',
      spaceId: 'space-conhecimento',
      title: 'Método de Estudos & Revisão Espaçada',
      icon: '🧠',
      isPrivate: false,
      content: `
        <h1>Revisão Ativa com Toggles e Links</h1>
        <p>Combine <strong>notas atômicas</strong>, links <code>[[...]]</code> e blocos recolhíveis para transformar resumos passivos em flashcards interativos.</p>
        <div data-toggle-block="true" data-open="false" class="zurea-toggle-block">
          <div data-toggle-summary="true" class="zurea-toggle-summary">Pergunta de exemplo: Qual a vantagem de links por ID?</div>
          <div data-toggle-content="true" class="zurea-toggle-content">
            <p>Quando você renomeia uma página, todos os links e backlinks se atualizam automaticamente sem quebrar o Grafo de Conhecimento.</p>
          </div>
        </div>
        <p>Relacionado: <span data-wiki-link="" data-target-id="doc-local-first" data-target-type="document" data-label="Arquitetura Local-First &amp; Privacidade" data-fallback-label="Arquitetura Local-First &amp; Privacidade" class="zurea-wiki-link">[[Arquitetura Local-First &amp; Privacidade]]</span>.</p>
      `,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'doc-semana',
      spaceId: 'space-pessoal',
      title: 'Planejamento da Semana',
      icon: '📆',
      isPrivate: false,
      content: `
        <h1>Prioridades da Semana</h1>
        <p>Use este modelo para manter foco nas 3 entregas mais importantes da semana.</p>
        <ul data-type="taskList">
          <li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Revisar projetos ativos em <span data-wiki-link="" data-target-id="doc-getting-started" data-target-type="document" data-label="Início Rápido — Workspace de Demonstração" data-fallback-label="Início Rápido — Workspace de Demonstração" class="zurea-wiki-link">[[Início Rápido — Workspace de Demonstração]]</span></p></div></li>
          <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Fazer backup completo ou verificar status do Zurea Sync</p></div></li>
          <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Organizar notas da Inbox no fim da sexta-feira</p></div></li>
        </ul>
      `,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    workspaceName: 'Zurea',
    theme: 'graphite',
    settings: {
      accentColor: 'indigo',
      editorFontSize: 'md',
      defaultWideDocs: false,
      language: 'pt',
      highlightColors: [...DEFAULT_HIGHLIGHT_COLORS],
      textColors: [...DEFAULT_TEXT_COLORS],
      fontSizes: [...DEFAULT_FONT_SIZES],
      tableFontSize: '13px',
      tutorialsDismissed: false,
    },
    spaces,
    databases,
    entities,
    views,
    documents,
    whiteboards: [
      {
        id: 'wb-arquitetura',
        spaceId: 'space-projetos',
        name: 'Mapa de Ideias',
        icon: '🎨',
        nodes: [
          {
            id: 'wbn-1',
            type: 'card',
            text: 'Projetos & Tarefas',
            x: 120,
            y: 120,
            width: 190,
            height: 76,
            color: '#4F46E5',
          },
          {
            id: 'wbn-2',
            type: 'card',
            text: 'Base de Conhecimento',
            x: 400,
            y: 120,
            width: 210,
            height: 76,
            color: '#059669',
          },
          {
            id: 'wbn-3',
            type: 'card',
            text: 'Rotina & Hábitos',
            x: 260,
            y: 260,
            width: 190,
            height: 76,
            color: '#D97706',
          },
        ],
        edges: [
          { id: 'wbe-1', fromNodeId: 'wbn-1', toNodeId: 'wbn-2', label: 'Referências' },
          { id: 'wbe-2', fromNodeId: 'wbn-2', toNodeId: 'wbn-3', label: 'Aplicação' },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ],
    comments: {},
    customTemplates: [],
    favorites: [
      { kind: 'document', id: 'doc-getting-started' },
      { kind: 'view', id: 'view-tasks-kanban' },
    ],
    inbox: [],
  };
}
