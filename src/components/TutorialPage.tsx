import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Layers,
  Briefcase,
  Type,
  Plug,
  Zap,
  ArrowRight,
  MousePointerClick,
  Undo2,
  Network,
  BarChart3,
  Palette,
  Kanban,
  Plus,
} from 'lucide-react';
import { TemplateId, useWorkspace } from '../store/WorkspaceContext';

type ChapterId =
  | 'navbar'
  | 'building-blocks'
  | 'notion'
  | 'use-cases'
  | 'editor'
  | 'integrations'
  | 'power';

const CHAPTERS: { id: ChapterId; title: string; subtitle: string; icon: React.ReactNode }[] = [
  {
    id: 'navbar',
    title: '1. Guia da Barra Lateral',
    subtitle: 'O que faz cada botão, badge, arraste e botão direito',
    icon: <Compass size={15} />,
  },
  {
    id: 'building-blocks',
    title: '2. Como Criar Tudo',
    subtitle: 'Space, Doc, Database, 8 Views e Whiteboard passo a passo',
    icon: <Layers size={15} />,
  },
  {
    id: 'notion',
    title: '3. Usar igual ao Notion',
    subtitle: 'Como ligar Docs, Tabelas, Tasks, Tags, Propriedades e Calendários',
    icon: <BookOpen size={15} />,
  },
  {
    id: 'use-cases',
    title: '4. Exemplos Práticos Reais',
    subtitle: '4 fluxos completos prontos para instalar e testar',
    icon: <Briefcase size={15} />,
  },
  {
    id: 'editor',
    title: '5. Editor / e Conhecimento',
    subtitle: 'Colunas, tabelas, Mermaid, [[Wiki-links]] e cores',
    icon: <Type size={15} />,
  },
  {
    id: 'integrations',
    title: '6. Obsidian, CSV & Embeds',
    subtitle: 'Migração completa, integrações externas e backups',
    icon: <Plug size={15} />,
  },
  {
    id: 'power',
    title: '7. Fórmulas, Automações & Atalhos',
    subtitle: 'Regras automáticas, Action Buttons, Multi-Painel e Ctrl+Z',
    icon: <Zap size={15} />,
  },
];

export const TutorialPage: React.FC = () => {
  const {
    state,
    setRoute,
    openInSplit,
    openOrCreateDailyNote,
    installTemplate,
  } = useWorkspace();
  const [chapter, setChapter] = useState<ChapterId>('navbar');

  if (!state) return null;

  const firstBoard = state.views.find((v) => v.type === 'board');
  const firstDb = state.databases[0];
  const firstWb = state.whiteboards[0];
  const firstDoc = state.documents.find((d) => !d.deletedAt);

  const installAndNotify = (tpl: TemplateId) => {
    installTemplate(tpl);
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)]">
      {/* Header */}
      <header
        className="px-6 py-4 border-b shrink-0 flex flex-wrap items-center justify-between gap-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5">
          <BookOpen size={22} style={{ color: 'var(--accent)' }} />
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Guia Completo do Zurea
            </h1>
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              Manual prático com explicação de cada item da barra lateral, casos de uso reais e integrações.
            </p>
          </div>
        </div>
      </header>

      {/* Two-Column Academy Layout */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Chapter Navigation */}
        <nav
          className="w-64 shrink-0 border-r p-3 overflow-y-auto hidden md:block space-y-1"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          {CHAPTERS.map((c) => {
            const active = chapter === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setChapter(c.id)}
                className={`w-full text-left p-2.5 rounded-xl transition-colors cursor-pointer space-y-0.5 ${
                  active
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  {c.icon}
                  <span>{c.title}</span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] pl-6 leading-snug">
                  {c.subtitle}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Mobile Chapter Pills */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div
            className="md:hidden px-4 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            {CHAPTERS.map((c) => (
              <button
                key={c.id}
                onClick={() => setChapter(c.id)}
                className={`px-2.5 py-1 rounded-lg text-[12px] whitespace-nowrap cursor-pointer ${
                  chapter === c.id
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {c.title}
              </button>
            ))}
          </div>

          {/* Chapter Content */}
          <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8">
            <div className="max-w-3xl mx-auto space-y-7 text-[14px] leading-relaxed text-[var(--text-primary)]">
              {/* CHAPTER 1: NAVBAR GUIDE */}
              {chapter === 'navbar' && (
                <>
                  <div>
                    <h2 className="text-2xl font-bold mb-1">Guia Completo da Barra Lateral</h2>
                    <p className="text-[var(--text-secondary)]">
                      Entenda exatamente para que serve cada botão, cada etiqueta de tipo e como navegar rápido no Zurea.
                    </p>
                  </div>

                  {/* Badges Legend */}
                  <div
                    className="p-5 rounded-2xl border space-y-3"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <h3 className="font-semibold text-[15px]">
                      Como identificar o TIPO de cada item na barra lateral
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-2.5 text-[13px]">
                      {[
                        { badge: 'Space', color: 'var(--bg-subtle)', text: 'var(--text-secondary)', desc: 'Pasta principal que agrupa Documentos, Databases, Views e Whiteboards de um tema.' },
                        { badge: 'Doc', color: 'var(--bg-subtle)', text: 'var(--text-secondary)', desc: 'Documento de texto livre (aceita sub-documentos, /, [[links]] e Mermaid).' },
                        { badge: 'DB', color: '#6366F122', text: '#6366F1', desc: 'Database (banco de dados estruturado com Fields, Relations, Automações e Botões).' },
                        { badge: 'Board / Table / Cal / Gantt', color: 'var(--bg-subtle)', text: 'var(--text-secondary)', desc: 'View — uma janela visual para ver e editar os registros de um Database.' },
                        { badge: 'Canvas', color: '#F59E0B22', text: '#D97706', desc: 'Whiteboard interativo com post-its, setas e entidades vivas conectadas.' },
                      ].map((b) => (
                        <div
                          key={b.badge}
                          className="p-3 rounded-xl border flex flex-col gap-1.5"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span
                            className="self-start text-[11px] font-semibold px-2 py-0.5 rounded"
                            style={{ background: b.color, color: b.text }}
                          >
                            {b.badge}
                          </span>
                          <span className="text-[12.5px] text-[var(--text-secondary)]">{b.desc}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Every Navbar Button Explained */}
                  <div
                    className="p-5 rounded-2xl border space-y-3"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <h3 className="font-semibold text-[15px]">Botões do topo e rodapé da barra lateral</h3>
                    <div className="divide-y text-[13px]" style={{ borderColor: 'var(--border-subtle)' }}>
                      {[
                        { name: '↶ Desfazer / ↷ Refazer (Ctrl+Z / Ctrl+Y)', desc: 'Desfaz ou refaz qualquer ação no workspace (mover, renomear, apagar, arrastar cartão, criar itens).' },
                        { name: 'Home', desc: 'Painel inicial com Favoritos, Documentos/Registros recentes, Spaces e atalhos de Importar/Exportar Vault.' },
                        { name: 'Search (Ctrl + K)', desc: 'Busca instantânea global em tudo (Documentos, Entidades, Views, Whiteboards) + paleta de comandos.' },
                        { name: 'Inbox', desc: 'Central de notificações de novos registros, importações e regras de automação disparadas.' },
                        { name: 'Hoje (Nota Diária)', desc: 'Cria ou abre automaticamente sua nota diária de hoje (estilo Obsidian Daily Notes).' },
                        { name: 'Grafo', desc: 'Mapa interativo com física em tempo real mostrando todas as conexões de [[Wiki-links]] e Relations.' },
                        { name: 'Charts', desc: 'Construtor de gráficos (Barras, Rosca e Lista) em tempo real sobre qualquer Database.' },
                        { name: 'Modelos (Templates)', desc: 'Instale espaços completos prontos (CRM, Product Roadmap, Study Hub, Second Brain) com 1 clique.' },
                        { name: 'Workspace vs Personal', desc: 'Workspace guarda seus Spaces principais; Personal guarda seus Favoritos, Notas Privadas e Notas Diárias.' },
                        { name: 'Configurações & Lixeira', desc: 'No rodapé: Configurações (tema, cores, fonte, backup JSON, importar/exportar Obsidian) e Lixeira (restaurar itens apagados).' },
                      ].map((row) => (
                        <div key={row.name} className="py-2.5 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
                          <span className="font-semibold text-[var(--text-primary)] sm:w-52 shrink-0">{row.name}</span>
                          <span className="text-[var(--text-secondary)]">{row.desc}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mouse & Drag-and-Drop interactions */}
                  <div
                    className="p-5 rounded-2xl border space-y-2.5"
                    style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  >
                    <h3 className="font-semibold text-[15px] flex items-center gap-2">
                      <MousePointerClick size={16} style={{ color: 'var(--accent)' }} />
                      Botão Direito e Arrastar na Barra Lateral
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5 text-[13px] text-[var(--text-secondary)]">
                      <li><strong>Botão direito do mouse</strong> em qualquer Space, Documento, Database, View ou Whiteboard abre o menu completo (Renomear, Duplicar, Favoritar, Abrir em novo painel, Copiar Markdown, Excluir, Criar itens).</li>
                      <li><strong>Arrastar um Documento sobre outro Documento:</strong> transforma em sub-documento aninhado!</li>
                      <li><strong>Arrastar um Documento, View ou Whiteboard sobre um Space:</strong> move para dentro daquele Space!</li>
                      <li><strong>Arrastar um Space sobre outro Space:</strong> reordena a posição dos Spaces na barra lateral!</li>
                      <li><strong>Shift + Clique</strong> em qualquer item: abre lado a lado no modo <strong>Multi-Painel</strong>.</li>
                    </ul>
                  </div>
                </>
              )}

              {/* CHAPTER 2: HOW TO CREATE EVERYTHING */}
              {chapter === 'building-blocks' && (
                <>
                  <div>
                    <h2 className="text-2xl font-bold mb-1">Como Criar Databases, Views, Docs e Whiteboards</h2>
                    <p className="text-[var(--text-secondary)]">
                      Dúvida comum: <em>"Importei uma pasta do Obsidian (ou instalei o Second Brain) e só vejo documentos — como crio um Kanban, Tabela ou Database nesse Space?"</em>
                    </p>
                  </div>

                  <div
                    className="p-5 rounded-2xl border space-y-4"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <h3 className="font-semibold text-[15px]">Passo a passo em qualquer Space</h3>
                    <ol className="list-decimal pl-5 space-y-3 text-[13.5px] text-[var(--text-secondary)]">
                      <li>
                        <strong>Clique com o botão direito no nome do Space</strong> (ou passe o mouse e clique no <code>+</code> ou em <code>+ New item</code> no fim do Space).
                      </li>
                      <li>
                        No menu que abrir, você pode criar <strong>qualquer tipo de recurso</strong>:
                        <ul className="list-disc pl-5 mt-1.5 space-y-1">
                          <li><strong>Database:</strong> cria um banco de dados estruturado (ex.: <em>Projetos</em>, <em>Livros</em>, <em>Clientes</em>, <em>Tarefas</em>) com uma Table View pronta!</li>
                          <li><strong>View ▸ (Table, Board, Gallery, List, Timeline/Gantt, Calendar, Feed, Form):</strong> cria uma nova visualização conectada ao Database do Space.</li>
                          <li><strong>Document:</strong> cria uma página de texto livre (ou sub-documento dentro de outro documento).</li>
                          <li><strong>Whiteboard:</strong> cria um quadro infinito visual para mapas mentais, fluxos e post-its.</li>
                          <li><strong>Embed:</strong> embute um site ou ferramenta externa.</li>
                        </ul>
                      </li>
                      <li>
                        <strong>Para configurar colunas/campos de um Database:</strong> clique no nome do Database (etiqueta <code>DB</code>) na sidebar. Lá você edita as 4 abas: <strong>Fields</strong> (campos e fórmulas), <strong>Relations</strong> (conectar com outros Databases), <strong>Automations</strong> e <strong>Buttons</strong>.
                      </li>
                    </ol>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {firstDb && (
                      <button
                        onClick={() => setRoute({ page: 'database', id: firstDb.id, tab: 'fields' })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        Ver exemplo de Database ({firstDb.name}) <ArrowRight size={14} />
                      </button>
                    )}
                    {firstBoard && (
                      <button
                        onClick={() => setRoute({ page: 'view', id: firstBoard.id })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[13px] hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <Kanban size={14} /> Ver exemplo de View (Task Board)
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* CHAPTER: NOTION WORKFLOW */}
              {chapter === 'notion' && (
                <>
                  <div>
                    <h2 className="text-2xl font-bold mb-1">
                      Como usar o Zurea igual ao Notion (e ir além!)
                    </h2>
                    <p className="text-[var(--text-secondary)]">
                      Veja exatamente como cada conceito do Notion funciona no Zurea e como conectar Docs, Tabelas, Tasks, Tags, Propriedades, Calendários e Notas entre si.
                    </p>
                  </div>

                  {/* Equivalence Table */}
                  <div
                    className="p-5 rounded-2xl border space-y-3"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <h3 className="font-semibold text-[15px]">Mapa rápido: Notion → Zurea</h3>
                    <div className="divide-y text-[13px]" style={{ borderColor: 'var(--border-subtle)' }}>
                      {[
                        { notion: 'Página do Notion', zurea: 'Documento (Doc) — ou uma Entidade dentro de um Banco (cada linha da Tabela também tem uma página de notas completa!)' },
                        { notion: 'Database / Tabela', zurea: 'Banco de Dados (DB) + Visualização (Tabela, Kanban, Calendário, Linha do Tempo, Galeria, Lista, Feed, Formulário).' },
                        { notion: 'Propriedades (Colunas)', zurea: 'Clique no Banco (DB) → aba Propriedades: Texto, Número, Select, Multi-Select (tags), Data, Checkbox, URL, Fórmula e Relação.' },
                        { notion: 'Tags (#tag / Multi-Select)', zurea: 'Você tem 2 jeitos: (1) Campo Multi-Select no Banco para tags coloridas; ou (2) Banco "Tag" conectado por Relação a Tasks e Notes!' },
                        { notion: 'Relation (Relacionar Bancos)', zurea: 'Clique no Banco → aba Relações → conecte Task ↔ Tag ou Note ↔ Notebook. O vínculo aparece nos 2 lados automaticamente!' },
                        { notion: 'Ligar Docs a Tasks/Notes/Tables', zurea: 'Digite [[ dentro de qualquer Documento para linkar uma Task, Note ou outro Doc — aparece em Backlinks e no Grafo! Ou digite /Embed View para embutir uma Tabela/Kanban no Doc.' },
                        { notion: 'Calendário de Tasks', zurea: 'Adicione uma propriedade do tipo Data (ex.: Prazo) no Banco e crie uma Visualização → Calendário (ou Linha do Tempo / Gantt).' },
                        { notion: 'Migrar do Notion para o Zurea', zurea: 'No Notion, exporte como Markdown & CSV. Importe os .md no botão de Importar Markdown/Obsidian e os .csv pelo botão CSV de qualquer Tabela!' },
                      ].map((row) => (
                        <div key={row.notion} className="py-2.5 flex flex-col sm:flex-row gap-1 sm:gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
                          <span className="font-semibold text-[var(--text-primary)] sm:w-52 shrink-0">{row.notion}</span>
                          <span className="text-[var(--text-secondary)]">{row.zurea}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* CHAPTER 3: REAL USE CASES */}
              {chapter === 'use-cases' && (
                <>
                  <div>
                    <h2 className="text-2xl font-bold mb-1">4 Casos de Uso Reais (Passo a Passo)</h2>
                    <p className="text-[var(--text-secondary)]">
                      Veja como combinar os blocos do Zurea na prática — e clique para instalar cada exemplo completo no seu workspace!
                    </p>
                  </div>

                  <div className="space-y-4">
                    {[
                      {
                        icon: '💼',
                        title: '1. CRM & Funil de Vendas (Estilo Fibery)',
                        steps: [
                          'Crie dois Databases: Empresa e Negócio, conectados por uma Relation bidirecional.',
                          'Adicione uma Fórmula count(Negócios) em Empresa para ver quantos negócios cada cliente tem.',
                          'Use a View Kanban Board agrupada por Etapa (Lead → Proposta → Ganho) e a Form View para cadastrar novos leads.',
                          'Abra Charts (Gráficos) ao lado para acompanhar o funil em tempo real.',
                        ],
                        tpl: 'crm' as TemplateId,
                      },
                      {
                        icon: '🗺️',
                        title: '2. Product Roadmap & Priorização',
                        steps: [
                          'Database Feature com campos numéricos Impacto e Esforço.',
                          'Fórmula automática Impacto / Esforço calcula o Score de prioridade de cada feature.',
                          'Acompanhe o progresso no Roadmap Board e na Timeline / Gantt.',
                        ],
                        tpl: 'product' as TemplateId,
                      },
                      {
                        icon: '🎓',
                        title: '3. Hub de Estudos & Revisão Espaçada',
                        steps: [
                          'Database Tópico de Estudo com data de Revisão + fórmula daysUntil(Revisão).',
                          'Visualize tudo no Calendar View para saber o que revisar em cada dia do mês.',
                          'Use Multi-Painel (Shift+Clique) para ler o resumo à esquerda e marcar o checklist à direita.',
                        ],
                        tpl: 'study' as TemplateId,
                      },
                      {
                        icon: '🧠',
                        title: '4. Segundo Cérebro / Zettelkasten (Estilo Obsidian)',
                        steps: [
                          'Importe sua pasta ou .zip do Obsidian em Configurações (ou comece pelo MOC).',
                          'Conecte ideias usando [[Nome da Nota]] em qualquer documento.',
                          'Use o Grafo de Conhecimento para descobrir conexões e o Whiteboard para criar mapas mentais.',
                          'Use o botão Hoje todos os dias para seu diário rápido.',
                        ],
                        tpl: 'second-brain' as TemplateId,
                      },
                    ].map((uc) => (
                      <div
                        key={uc.title}
                        className="p-5 rounded-2xl border space-y-3"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h3 className="font-semibold text-[15.5px]">
                            {uc.icon} {uc.title}
                          </h3>
                          <button
                            onClick={() => installAndNotify(uc.tpl)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-white cursor-pointer"
                            style={{ background: 'var(--accent)' }}
                          >
                            <Plus size={13} /> Instalar este exemplo
                          </button>
                        </div>
                        <ol className="list-decimal pl-5 space-y-1 text-[13px] text-[var(--text-secondary)]">
                          {uc.steps.map((st) => (
                            <li key={st}>{st}</li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* CHAPTER 4: EDITOR & KNOWLEDGE */}
              {chapter === 'editor' && (
                <>
                  <div>
                    <h2 className="text-2xl font-bold mb-1">Dominando o Editor `/` e Links `[[`</h2>
                    <p className="text-[var(--text-secondary)]">
                      O editor do Zurea combina a barra `/` do Fibery/Notion com o poder de backlinks do Obsidian.
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 text-[13px]">
                    {[
                      { cmd: '/col', title: '2, 3 ou 4 Colunas', desc: 'Crie layouts lado a lado editáveis dentro de qualquer documento.' },
                      { cmd: '/table', title: 'Text Table', desc: 'Insere uma tabela 3×3 editável diretamente no texto.' },
                      { cmd: '/callout', title: 'Callout & Quote', desc: 'Blocos destacados para avisos, dicas e resumos.' },
                      { cmd: '/mermaid', title: 'Code - Mermaid', desc: 'Abre o editor visual de diagramas (Flowchart, Sequence, ER, Mindmap) com preview SVG.' },
                      { cmd: '/eq', title: 'Inline & Block Equation', desc: 'Escreva fórmulas e equações matemáticas destacadas.' },
                      { cmd: '/red ou /yellow', title: '10 Cores de Texto e Fundo', desc: 'Aplique cor no texto ou destaque colorido direto pelo menu /.' },
                      { cmd: '[[', title: 'Wiki-links & Backlinks', desc: 'Digite [[ para linkar qualquer documento ou entidade; o backlink aparece no rodapé e no Grafo.' },
                      { cmd: 'Selecionar texto', title: 'Barra Flutuante', desc: 'Negrito, itálico, sublinhado, tachado, código, destaque, link e listas.' },
                    ].map((item) => (
                      <div
                        key={item.cmd}
                        className="p-4 rounded-xl border space-y-1"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{item.title}</span>
                          <code className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)]" style={{ color: 'var(--accent)' }}>
                            {item.cmd}
                          </code>
                        </div>
                        <p className="text-[12.5px] text-[var(--text-secondary)]">{item.desc}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {firstDoc && (
                      <button
                        onClick={() => setRoute({ page: 'document', id: firstDoc.id })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        Praticar no Editor <ArrowRight size={14} />
                      </button>
                    )}
                    <button
                      onClick={() => openOrCreateDailyNote()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[13px] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      Abrir Nota Diária (Hoje)
                    </button>
                  </div>
                </>
              )}

              {/* CHAPTER 5: INTEGRATIONS & MIGRATION */}
              {chapter === 'integrations' && (
                <>
                  <div>
                    <h2 className="text-2xl font-bold mb-1">Integrações, Obsidian, CSV e Embeds</h2>
                    <p className="text-[var(--text-secondary)]">
                      Traga seus dados do Obsidian, Notion, Excel ou ferramentas web para o Zurea — e exporte tudo quando quiser sem ficar preso.
                    </p>
                  </div>

                  <div className="space-y-4 text-[13.5px]">
                    <div className="p-5 rounded-2xl border space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <h3 className="font-semibold text-[15px]">🟣 Obsidian Vault Completo (Importar & Exportar)</h3>
                      <p className="text-[var(--text-secondary)]">
                        Vá em <strong>Home</strong> ou <strong>Configurações</strong> para importar um <code>.zip</code> ou selecionar diretamente a <strong>pasta do seu Vault</strong> no PC.
                      </p>
                      <ul className="list-disc pl-5 space-y-1 text-[13px] text-[var(--text-secondary)]">
                        <li>Converte automaticamente Callouts (<code>&gt; [!note]</code>), checklists, listas agrupadas, tabelas, blocos de código, <code>==destaques==</code> e <code>~~tachado~~</code>.</li>
                        <li>Mantém seus <code>[[Wiki-links]]</code> ligados no Grafo e extrai blocos <code>```mermaid</code> para o editor visual.</li>
                        <li>Converte arquivos <code>.canvas</code> do Obsidian em <strong>Whiteboards</strong> interativos — e na exportação gera um <code>.zip</code> pronto para abrir de volta no Obsidian!</li>
                      </ul>
                    </div>

                    <div className="p-5 rounded-2xl border space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <h3 className="font-semibold text-[15px]">📊 Importação de CSV (Excel / Google Sheets / Notion)</h3>
                      <p className="text-[var(--text-secondary)]">
                        Abra qualquer View de Database (ex.: <em>All Tasks</em>) e clique no botão <strong>CSV</strong> no canto superior direito. O Zurea detecta automaticamente vírgula ou ponto-e-vírgula, cria campos novos para as colunas da planilha e importa todas as linhas como registros reais.
                      </p>
                    </div>

                    <div className="p-5 rounded-2xl border space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <h3 className="font-semibold text-[15px]">🌐 Embeds de Ferramentas Externas</h3>
                      <p className="text-[var(--text-secondary)]">
                        No editor, digite <code>/youtube</code>, <code>/figma</code>, <code>/loom</code>, <code>/miro</code>, <code>/gdrive</code>, <code>/gmap</code>, <code>/tweet</code>, <code>/mixpanel</code> ou <code>/embed</code> e cole o link — o Zurea converte automaticamente para iframe interativo dentro da página!
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setRoute({ page: 'settings', tab: 'general' })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    Abrir Configurações & Importação <ArrowRight size={14} />
                  </button>
                </>
              )}

              {/* CHAPTER 6: FORMULAS, AUTOMATIONS, UNDO & MULTI-PANEL */}
              {chapter === 'power' && (
                <>
                  <div>
                    <h2 className="text-2xl font-bold mb-1">Fórmulas, Automações, Multi-Painel e Ctrl+Z</h2>
                    <p className="text-[var(--text-secondary)]">
                      Os recursos avançados que fazem o Zurea superar ferramentas comuns de anotação.
                    </p>
                  </div>

                  <div
                    className="p-5 rounded-2xl border space-y-3"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <h3 className="font-semibold text-[15px]">Cola de Fórmulas (Database → Fields → Formula)</h3>
                    <div className="space-y-2 text-[13px]">
                      {[
                        { expr: 'daysUntil(Prazo)', desc: 'Contagem regressiva automática ("Hoje", "em 4d", "2d atrasado").' },
                        { expr: 'count(Tags)', desc: 'Conta itens vinculados em uma Relation ou Multi-Select.' },
                        { expr: 'if(Feito, "✅ Concluído", "⏳ Aberto")', desc: 'Texto dinâmico condicional.' },
                        { expr: 'Impacto / Esforço', desc: 'Cálculo matemático (+, -, *, /) entre campos numéricos.' },
                        { expr: 'concat(Name, " - ", Status)', desc: 'Combina valores de múltiplos campos.' },
                      ].map((f) => (
                        <div key={f.expr} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--bg-subtle)]">
                          <code className="font-mono text-[12.5px]" style={{ color: 'var(--accent)' }}>{f.expr}</code>
                          <span className="text-[12px] text-[var(--text-secondary)]">{f.desc}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div
                    className="p-5 rounded-2xl border space-y-2.5 text-[13.5px] text-[var(--text-secondary)]"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <h3 className="font-semibold text-[15px] text-[var(--text-primary)] flex items-center gap-2">
                      <Undo2 size={16} style={{ color: 'var(--accent)' }} />
                      Desfazer (Ctrl+Z), Automações e Multi-Painel
                    </h3>
                    <p>
                      <strong>Desfazer / Refazer:</strong> pressione <code>Ctrl + Z</code> / <code>Ctrl + Y</code> ou clique nos botões ↶ / ↷ no topo da barra lateral para desfazer qualquer alteração estrutural (excluir, mover, renomear, arrastar no Kanban).
                    </p>
                    <p>
                      <strong>Automações (When → Then):</strong> em <em>Database → Automations</em>, automatize mudanças de campos ou alertas no Inbox quando um item for criado ou editado.
                    </p>
                    <p>
                      <strong>Multi-Painel:</strong> segure <code>Shift</code> ao clicar em qualquer item (ou clique no botão de duas colunas no topo) para trabalhar com 2 páginas ao mesmo tempo.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {firstWb && (
                      <button
                        onClick={() => setRoute({ page: 'whiteboard', id: firstWb.id })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[13px] hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <Palette size={14} /> Whiteboard
                      </button>
                    )}
                    <button
                      onClick={() => setRoute({ page: 'graph' })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[13px] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <Network size={14} /> Grafo
                    </button>
                    <button
                      onClick={() => setRoute({ page: 'reports' })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[13px] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <BarChart3 size={14} /> Charts
                    </button>
                    {firstBoard && (
                      <button
                        onClick={() => openInSplit({ page: 'view', id: firstBoard.id })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        Testar Multi-Painel Agora
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
