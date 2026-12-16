import {
  Database,
  DatabaseView,
  DEFAULT_FONT_SIZES,
  DEFAULT_HIGHLIGHT_COLORS,
  DEFAULT_TEXT_COLORS,
  Entity,
  FieldDefinition,
  WorkspaceState,
} from '../types/workspace';
import { PRF_REAL_ENTITIES } from './prfRealData';

const SUBJECT_VISUALS: Record<string, { icon: string; color: string; title: string }> = {
  'ent-prf-mat-1': { icon: '📝', color: '#2563EB', title: 'Língua Portuguesa' },
  'ent-prf-mat-2': { icon: '🧮', color: '#7C3AED', title: 'Raciocínio Lógico-Matemático' },
  'ent-prf-mat-3': { icon: '💻', color: '#0284C7', title: 'Informática' },
  'ent-prf-mat-4': { icon: '⚛️', color: '#0891B2', title: 'Física' },
  'ent-prf-mat-5': { icon: '🌍', color: '#0D9488', title: 'Geopolítica' },
  'ent-prf-mat-6': { icon: '🤝', color: '#059669', title: 'Ética e Cidadania' },
  'ent-prf-mat-7': { icon: '🇬🇧', color: '#4F46E5', title: 'Língua Inglesa' },
  'ent-prf-mat-8': { icon: '🚦', color: '#D97706', title: 'Legislação de Trânsito' },
  'ent-prf-mat-9': { icon: '⚖️', color: '#DC2626', title: 'Direito Penal' },
  'ent-prf-mat-10': { icon: '🏛️', color: '#B91C1C', title: 'Direito Constitucional' },
  'ent-prf-mat-11': { icon: '📑', color: '#9333EA', title: 'Direito Administrativo' },
  'ent-prf-mat-12': { icon: '🔍', color: '#EA580C', title: 'Direito Processual Penal' },
  'ent-prf-mat-13': { icon: '📜', color: '#BE123C', title: 'Legislação Especial' },
  'ent-prf-mat-14': { icon: '🕊️', color: '#16A34A', title: 'Direitos Humanos' },
};

function createSubjectTopicFields(): FieldDefinition[] {
  return [
    {
      id: 'f-top-status',
      name: 'Status',
      type: 'select',
      options: [
        { id: 'opt-t-todo', label: 'Não Iniciado', color: '#94A3B8' },
        { id: 'opt-t-study', label: 'Em Estudo', color: '#3B82F6' },
        { id: 'opt-t-rev', label: 'Em Revisão', color: '#F59E0B' },
        { id: 'opt-t-done', label: 'Dominado', color: '#10B981' },
      ],
    },
    {
      id: 'f-top-prio',
      name: 'Prioridade',
      type: 'select',
      options: [
        { id: 'opt-p-high', label: 'Alta', color: '#EF4444' },
        { id: 'opt-p-med', label: 'Média', color: '#F59E0B' },
        { id: 'opt-p-low', label: 'Baixa', color: '#10B981' },
      ],
    },
    {
      id: 'f-top-tags',
      name: 'Tags',
      type: 'multi-select',
      options: [
        { id: 'ptag-lei', label: 'Lei Seca', color: '#3B82F6' },
        { id: 'ptag-jur', label: 'Jurisprudência', color: '#8B5CF6' },
        { id: 'ptag-qst', label: 'Questões', color: '#10B981' },
        { id: 'ptag-rev', label: 'Revisão', color: '#F59E0B' },
      ],
    },
    { id: 'f-top-acertos', name: 'Acertos (%)', type: 'number' },
    { id: 'f-top-revdate', name: 'Última Revisão', type: 'date' },
    { id: 'f-top-dom', name: 'Dominado', type: 'checkbox' },
  ];
}

function buildPrfSubjectDatabases(createdAt: string): {
  subjectDatabases: Database[];
  subjectViews: DatabaseView[];
  subjectEntities: Entity[];
} {
  const materiaEntities = PRF_REAL_ENTITIES.filter((e) => e.databaseId === 'db-prf-materia');
  const topicEntities = PRF_REAL_ENTITIES.filter((e) => e.databaseId === 'db-prf-topico');

  const subjectDatabases: Database[] = [];
  const subjectViews: DatabaseView[] = [];
  const subjectEntities: Entity[] = [];
  const matIdToDbId = new Map<string, string>();

  materiaEntities.forEach((mat, idx) => {
    const num = idx + 1;
    const dbId = `db-prf-sub-${num}`;
    const vis = SUBJECT_VISUALS[mat.id] ?? {
      icon: '📘',
      color: '#2563EB',
      title: mat.name,
    };
    matIdToDbId.set(mat.id, dbId);

    subjectDatabases.push({
      id: dbId,
      spaceId: 'space-prf-materias',
      name: vis.title,
      icon: vis.icon,
      color: vis.color,
      fields: createSubjectTopicFields(),
      automations: [],
      buttons: [],
      createdAt,
    });

    subjectViews.push({
      id: `view-prf-sub-${num}`,
      spaceId: 'space-prf-materias',
      databaseId: dbId,
      name: vis.title,
      icon: vis.icon,
      type: 'table',
      openPagesIn: 'side-peek',
      createdAt,
    });
  });

  for (const topic of topicEntities) {
    const rel = topic.values['f-top-materia'];
    const matId = Array.isArray(rel) ? String(rel[0] ?? '') : '';
    const targetDbId = matIdToDbId.get(matId);
    if (targetDbId) {
      const vis = SUBJECT_VISUALS[matId];
      subjectEntities.push({
        ...topic,
        id: `${topic.id}-sub`,
        databaseId: targetDbId,
        icon: vis?.icon ?? '📄',
      });
    }
  }

  return { subjectDatabases, subjectViews, subjectEntities };
}

export function createEmptyWorkspaceState(): WorkspaceState {
  return {
    workspaceName: 'Zurea',
    theme: 'light',
    settings: {
      language: 'pt',
      accentColor: '#c86d20',
      editorFontSize: 'md',
      defaultWideDocs: false,
      highlightColors: DEFAULT_HIGHLIGHT_COLORS,
      textColors: DEFAULT_TEXT_COLORS,
      fontSizes: DEFAULT_FONT_SIZES,
      tableFontSize: '14px',
    },
    spaces: [],
    databases: [],
    entities: [],
    views: [],
    documents: [],
    whiteboards: [],
    customTemplates: [],
    comments: {},
    investigations: [],
    favorites: [],
    inbox: [],
  };
}

export function createSeedData(): WorkspaceState {
  const now = new Date().toISOString();
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  const todayStr = now.slice(0, 10);
  const minus1Day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const in1Day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const in2Days = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
  const in4Days = new Date(Date.now() + 86400000 * 4).toISOString().slice(0, 10);
  const in6Days = new Date(Date.now() + 86400000 * 6).toISOString().slice(0, 10);
  const { subjectDatabases, subjectViews, subjectEntities } = buildPrfSubjectDatabases(yesterday);

  return {
    workspaceName: 'Zurea',
    theme: 'light',
    settings: {
      language: 'pt',
      accentColor: '#c86d20',
      editorFontSize: 'md',
      defaultWideDocs: false,
      highlightColors: DEFAULT_HIGHLIGHT_COLORS,
      textColors: DEFAULT_TEXT_COLORS,
      fontSizes: DEFAULT_FONT_SIZES,
      tableFontSize: '14px',
    },
    spaces: [
      {
        id: 'space-default',
        name: 'Painel Central',
        icon: '🚀',
        color: '#C86D20',
        createdAt: yesterday,
      },
      {
        id: 'space-concurso',
        name: 'Concurso',
        icon: '🎯',
        color: '#2563EB',
        defaultViewMode: 'gallery',
        createdAt: yesterday,
      },
      {
        id: 'space-prf',
        parentSpaceId: 'space-concurso',
        name: 'PRF',
        icon: '🚓',
        color: '#2563EB',
        defaultViewMode: 'gallery',
        createdAt: yesterday,
      },
      {
        id: 'space-prf-materias',
        parentSpaceId: 'space-prf',
        name: 'Matérias',
        icon: '📚',
        color: '#1D4ED8',
        defaultViewMode: 'gallery',
        createdAt: yesterday,
      },
      {
        id: 'space-prf-edital',
        parentSpaceId: 'space-prf',
        name: 'Edital',
        icon: '📋',
        color: '#0284C7',
        defaultViewMode: 'list',
        createdAt: yesterday,
      },
      {
        id: 'space-prf-questoes',
        parentSpaceId: 'space-prf',
        name: 'Questões & Revisões',
        icon: '✅',
        color: '#059669',
        defaultViewMode: 'list',
        createdAt: yesterday,
      },
      {
        id: 'space-pf',
        parentSpaceId: 'space-concurso',
        name: 'PF',
        icon: '🛡️',
        color: '#1E40AF',
        defaultViewMode: 'gallery',
        createdAt: yesterday,
      },
      {
        id: 'space-pm',
        parentSpaceId: 'space-concurso',
        name: 'PM',
        icon: '⭐',
        color: '#B45309',
        defaultViewMode: 'gallery',
        createdAt: yesterday,
      },
      {
        id: 'space-sefa',
        parentSpaceId: 'space-concurso',
        name: 'SEFA',
        icon: '💼',
        color: '#0F766E',
        defaultViewMode: 'gallery',
        createdAt: yesterday,
      },
      {
        id: 'space-inv',
        name: 'Investigação & OSINT',
        icon: '🕵️',
        color: '#DC2626',
        createdAt: yesterday,
      },
      {
        id: 'space-pol-fil',
        name: 'Política & Filosofia',
        icon: '🏛️',
        color: '#7C3AED',
        createdAt: yesterday,
      },
      {
        id: 'space-rotina',
        name: 'Rotina & Desenv. Pessoal',
        icon: '⚡',
        color: '#059669',
        createdAt: yesterday,
      },
    ],
    databases: [
      // 1. CONCURSO PRF — Um banco dedicado para cada matéria
      ...subjectDatabases,
      {
        id: 'db-prf-materia',
        spaceId: 'space-prf-edital',
        name: 'Matéria PRF',
        icon: 'book-open',
        color: '#2563EB',
        createdAt: yesterday,
        fields: [
          {
            id: 'f-mat-bloco',
            name: 'Bloco Edital',
            type: 'select',
            options: [
              { id: 'opt-b1', label: 'Bloco I (Básicas)', color: '#3B82F6' },
              { id: 'opt-b2', label: 'Bloco II (Trânsito)', color: '#D97706' },
              { id: 'opt-b3', label: 'Bloco III (Direitos)', color: '#10B981' },
            ],
          },
          { id: 'f-mat-meta', name: 'Meta Acertos (%)', type: 'number' },
          {
            id: 'f-mat-topicos',
            name: 'Tópicos',
            type: 'relation',
            targetDatabaseId: 'db-prf-topico',
            reverseFieldId: 'f-top-materia',
          },
          {
            id: 'f-mat-qtd',
            name: 'Qtd. Tópicos (Fórmula)',
            type: 'formula',
            formulaExpression: 'count(Tópicos)',
          },
        ],
        automations: [],
        buttons: [],
      },
      {
        id: 'db-prf-topico',
        spaceId: 'space-prf-edital',
        name: 'Tópico PRF',
        icon: 'check-square',
        color: '#1D4ED8',
        createdAt: yesterday,
        fields: [
          {
            id: 'f-top-status',
            name: 'Status',
            type: 'select',
            options: [
              { id: 'opt-t-todo', label: 'Não Iniciado', color: '#94A3B8' },
              { id: 'opt-t-study', label: 'Estudando', color: '#D97706' },
              { id: 'opt-t-rev', label: 'Revisão', color: '#8B5CF6' },
              { id: 'opt-t-done', label: 'Dominado', color: '#10B981' },
            ],
          },
          {
            id: 'f-top-prio',
            name: 'Prioridade',
            type: 'select',
            options: [
              { id: 'opt-p-low', label: 'Baixa', color: '#64748B' },
              { id: 'opt-p-med', label: 'Média', color: '#F59E0B' },
              { id: 'opt-p-high', label: 'Alta', color: '#EF4444' },
            ],
          },
          {
            id: 'f-top-tags',
            name: 'Etiquetas (#)',
            type: 'multi-select',
            options: [
              { id: 'ptag-lei', label: '#LeiSeca', color: '#2563EB' },
              { id: 'ptag-quest', label: '#QuestõesCebraspe', color: '#DC2626' },
              { id: 'ptag-juris', label: '#Jurisprudência', color: '#7C3AED' },
              { id: 'ptag-alta', label: '#AltaIncidência', color: '#D97706' },
            ],
          },
          { id: 'f-top-acertos', name: 'Acertos (%)', type: 'number' },
          { id: 'f-top-revdate', name: 'Próxima Revisão', type: 'date' },
          { id: 'f-top-dom', name: 'Dominado', type: 'checkbox' },
          {
            id: 'f-top-materia',
            name: 'Matéria',
            type: 'relation',
            targetDatabaseId: 'db-prf-materia',
            reverseFieldId: 'f-mat-topicos',
          },
          {
            id: 'f-top-countdown',
            name: 'Prazo Revisão (Fórmula)',
            type: 'formula',
            formulaExpression: 'daysUntil(Próxima Revisão)',
          },
        ],
        automations: [
          {
            id: 'auto-prf-dom',
            name: 'Marcar "Dominado" quando Status = Dominado',
            enabled: true,
            triggerType: 'field_changed',
            triggerFieldId: 'f-top-status',
            triggerEqualsValue: 'opt-t-done',
            actionType: 'set_field',
            actionFieldId: 'f-top-dom',
            actionValue: 'true',
          },
        ],
        buttons: [
          {
            id: 'btn-prf-dom',
            name: 'Marcar Dominado',
            icon: '✅',
            color: '#10B981',
            actionType: 'set_field',
            targetFieldId: 'f-top-status',
            targetValue: 'opt-t-done',
          },
          {
            id: 'btn-prf-rev',
            name: 'Enviar p/ Revisão',
            icon: '🔁',
            color: '#8B5CF6',
            actionType: 'set_field',
            targetFieldId: 'f-top-status',
            targetValue: 'opt-t-rev',
          },
        ],
      },

      // 2. INVESTIGAÇÃO & OSINT
      {
        id: 'db-inv-caso',
        spaceId: 'space-inv',
        name: 'Caso / Dossiê',
        icon: 'folder',
        color: '#DC2626',
        createdAt: yesterday,
        fields: [
          {
            id: 'f-caso-status',
            name: 'Fase',
            type: 'select',
            options: [
              { id: 'opt-c-open', label: 'Coleta Inicial', color: '#94A3B8' },
              { id: 'opt-c-cross', label: 'Cruzando Fontes', color: '#D97706' },
              { id: 'opt-c-report', label: 'Relatório Final', color: '#3B82F6' },
              { id: 'opt-c-closed', label: 'Concluído', color: '#10B981' },
            ],
          },
          {
            id: 'f-caso-sigilo',
            name: 'Nível de Acesso',
            type: 'select',
            options: [
              { id: 'opt-s-pub', label: 'Fontes Abertas', color: '#10B981' },
              { id: 'opt-s-res', label: 'Restrito', color: '#F59E0B' },
              { id: 'opt-s-sen', label: 'Sensível', color: '#EF4444' },
            ],
          },
          {
            id: 'f-caso-tags',
            name: 'Etiquetas (#)',
            type: 'multi-select',
            options: [
              { id: 'itag-osint', label: '#OSINT', color: '#DC2626' },
              { id: 'itag-doc', label: '#Documentos', color: '#2563EB' },
              { id: 'itag-pol', label: '#PolíticaPública', color: '#7C3AED' },
              { id: 'itag-fin', label: '#Contratos', color: '#D97706' },
            ],
          },
          { id: 'f-caso-date', name: 'Data de Abertura', type: 'date' },
          {
            id: 'f-caso-evid',
            name: 'Evidências',
            type: 'relation',
            targetDatabaseId: 'db-inv-evidencia',
            reverseFieldId: 'f-ev-caso',
          },
          {
            id: 'f-caso-qtd',
            name: 'Qtd. Evidências (Fórmula)',
            type: 'formula',
            formulaExpression: 'count(Evidências)',
          },
        ],
        automations: [],
        buttons: [],
      },
      {
        id: 'db-inv-evidencia',
        spaceId: 'space-inv',
        name: 'Evidência / Fonte',
        icon: 'file-text',
        color: '#EA580C',
        createdAt: yesterday,
        fields: [
          {
            id: 'f-ev-tipo',
            name: 'Tipo de Fonte',
            type: 'select',
            options: [
              { id: 'opt-e-doc', label: 'Diário Oficial / PDF', color: '#3B82F6' },
              { id: 'opt-e-osint', label: 'Registro Público / OSINT', color: '#DC2626' },
              { id: 'opt-e-news', label: 'Matéria / Declaração', color: '#D97706' },
              { id: 'opt-e-data', label: 'Planilha / Dado Aberto', color: '#10B981' },
            ],
          },
          {
            id: 'f-ev-conf',
            name: 'Verificação',
            type: 'select',
            options: [
              { id: 'opt-v-hip', label: 'Hipótese', color: '#94A3B8' },
              { id: 'opt-v-check', label: 'Em Checagem', color: '#F59E0B' },
              { id: 'opt-v-ok', label: 'Confirmada', color: '#10B981' },
            ],
          },
          { id: 'f-ev-url', name: 'Link da Fonte', type: 'url' },
          { id: 'f-ev-date', name: 'Data do Fato', type: 'date' },
          {
            id: 'f-ev-caso',
            name: 'Caso / Dossiê',
            type: 'relation',
            targetDatabaseId: 'db-inv-caso',
            reverseFieldId: 'f-caso-evid',
          },
        ],
        automations: [],
        buttons: [],
      },

      // 3. POLÍTICA & FILOSOFIA
      {
        id: 'db-tema',
        spaceId: 'space-pol-fil',
        name: 'Obra / Tema',
        icon: 'book-open',
        color: '#7C3AED',
        createdAt: yesterday,
        fields: [
          {
            id: 'f-tema-area',
            name: 'Área',
            type: 'select',
            options: [
              { id: 'opt-a-fil', label: 'Filosofia', color: '#7C3AED' },
              { id: 'opt-a-pol', label: 'Teoria Política', color: '#2563EB' },
              { id: 'opt-a-geo', label: 'Geopolítica', color: '#DC2626' },
              { id: 'opt-a-et', label: 'Ética & Virtude', color: '#10B981' },
            ],
          },
          { id: 'f-tema-autor', name: 'Autor / Pensador', type: 'text' },
          {
            id: 'f-tema-status',
            name: 'Status',
            type: 'select',
            options: [
              { id: 'opt-ts-fila', label: 'Na Fila', color: '#94A3B8' },
              { id: 'opt-ts-lendo', label: 'Estudando', color: '#D97706' },
              { id: 'opt-ts-ok', label: 'Consolidado', color: '#10B981' },
            ],
          },
          {
            id: 'f-tema-tags',
            name: 'Hashtags (#)',
            type: 'multi-select',
            options: [
              { id: 'ftag-est', label: '#Estoicismo', color: '#10B981' },
              { id: 'ftag-pol', label: '#Estado', color: '#2563EB' },
              { id: 'ftag-pod', label: '#Poder', color: '#DC2626' },
              { id: 'ftag-clas', label: '#Clássicos', color: '#7C3AED' },
            ],
          },
          {
            id: 'f-tema-notas',
            name: 'Notas',
            type: 'relation',
            targetDatabaseId: 'db-nota',
            reverseFieldId: 'f-nota-tema',
          },
          {
            id: 'f-tema-qtd',
            name: 'Qtd. Notas (Fórmula)',
            type: 'formula',
            formulaExpression: 'count(Notas)',
          },
        ],
        automations: [],
        buttons: [],
      },
      {
        id: 'db-nota',
        spaceId: 'space-pol-fil',
        name: 'Nota & Análise',
        icon: 'file-text',
        color: '#6366F1',
        createdAt: yesterday,
        fields: [
          {
            id: 'f-nota-tipo',
            name: 'Tipo',
            type: 'select',
            options: [
              { id: 'opt-n-res', label: 'Resumo de Obra', color: '#3B82F6' },
              { id: 'opt-n-ana', label: 'Análise Política', color: '#DC2626' },
              { id: 'opt-n-cit', label: 'Citação & Princípio', color: '#10B981' },
            ],
          },
          {
            id: 'f-nota-tags',
            name: 'Hashtags (#)',
            type: 'multi-select',
            options: [
              { id: 'ntag-fil', label: '#Filosofia', color: '#7C3AED' },
              { id: 'ntag-pol', label: '#Política', color: '#2563EB' },
              { id: 'ntag-des', label: '#DesenvolvimentoPessoal', color: '#10B981' },
              { id: 'ntag-dir', label: '#Constitucional', color: '#D97706' },
            ],
          },
          { id: 'f-nota-pin', name: 'Fixada', type: 'checkbox' },
          {
            id: 'f-nota-tema',
            name: 'Obra / Tema',
            type: 'relation',
            targetDatabaseId: 'db-tema',
            reverseFieldId: 'f-tema-notas',
          },
        ],
        automations: [],
        buttons: [
          {
            id: 'btn-nota-pin',
            name: 'Fixar Nota',
            icon: '📌',
            color: '#6366F1',
            actionType: 'set_field',
            targetFieldId: 'f-nota-pin',
            targetValue: 'true',
          },
        ],
      },

      // 4. ROTINA & DESENVOLVIMENTO PESSOAL
      {
        id: 'db-rotina',
        spaceId: 'space-rotina',
        name: 'Rotina & Meta',
        icon: 'check-square',
        color: '#059669',
        createdAt: yesterday,
        fields: [
          {
            id: 'f-rot-pilar',
            name: 'Pilar',
            type: 'select',
            options: [
              { id: 'opt-r-prf', label: 'Estudo PRF', color: '#2563EB' },
              { id: 'opt-r-taf', label: 'Treino TAF', color: '#DC2626' },
              { id: 'opt-r-fil', label: 'Leitura (Filosofia/Política)', color: '#7C3AED' },
              { id: 'opt-r-des', label: 'Disciplina & Saúde', color: '#059669' },
            ],
          },
          {
            id: 'f-rot-status',
            name: 'Status',
            type: 'select',
            options: [
              { id: 'opt-rs-todo', label: 'A Fazer', color: '#94A3B8' },
              { id: 'opt-rs-doing', label: 'Em Andamento', color: '#D97706' },
              { id: 'opt-rs-done', label: 'Concluído', color: '#10B981' },
            ],
          },
          {
            id: 'f-rot-tags',
            name: 'Etiquetas (#)',
            type: 'multi-select',
            options: [
              { id: 'rtag-manha', label: '#Manhã', color: '#F59E0B' },
              { id: 'rtag-taf', label: '#TAF', color: '#EF4444' },
              { id: 'rtag-foco', label: '#FocoProfundo', color: '#2563EB' },
              { id: 'rtag-hab', label: '#HábitoDiário', color: '#10B981' },
            ],
          },
          { id: 'f-rot-date', name: 'Data', type: 'date' },
          { id: 'f-rot-done', name: 'Feito', type: 'checkbox' },
          {
            id: 'f-rot-countdown',
            name: 'Prazo (Fórmula)',
            type: 'formula',
            formulaExpression: 'daysUntil(Data)',
          },
        ],
        automations: [
          {
            id: 'auto-rot-done',
            name: 'Marcar "Feito" quando Status = Concluído',
            enabled: true,
            triggerType: 'field_changed',
            triggerFieldId: 'f-rot-status',
            triggerEqualsValue: 'opt-rs-done',
            actionType: 'set_field',
            actionFieldId: 'f-rot-done',
            actionValue: 'true',
          },
        ],
        buttons: [
          {
            id: 'btn-rot-done',
            name: 'Concluir Hoje',
            icon: '✅',
            color: '#059669',
            actionType: 'set_field',
            targetFieldId: 'f-rot-status',
            targetValue: 'opt-rs-done',
          },
        ],
      },
    ],
    entities: [
      // TODAS AS 14 MATÉRIAS E 70 TÓPICOS REAIS DO SEU MATERIAL DA PRF (21_PRF)
      ...PRF_REAL_ENTITIES,
      ...subjectEntities,

      // INVESTIGAÇÃO & OSINT
      {
        id: 'ent-caso-1',
        databaseId: 'db-inv-caso',
        name: 'Dossiê Modelo — Análise de Contratos Públicos',
        values: {
          'f-caso-status': 'opt-c-cross',
          'f-caso-sigilo': 'opt-s-pub',
          'f-caso-tags': ['itag-osint', 'itag-doc', 'itag-fin'],
          'f-caso-date': yesterday.slice(0, 10),
          'f-caso-evid': ['ent-ev-1', 'ent-ev-2'],
        },
        content:
          '<p>Modelo estruturado de investigação com fontes abertas (<code>#OSINT</code>): mapeamento de cronologia, cruzamento de CNPJs, diários oficiais e verificação de fatos. Conectado a [[Inquérito Policial & Provas (Arts. 4º a 23 CPP)]].</p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-ev-1',
        databaseId: 'db-inv-evidencia',
        name: 'Extrato de Licitação — Portal da Transparência',
        values: {
          'f-ev-tipo': 'opt-e-doc',
          'f-ev-conf': 'opt-v-ok',
          'f-ev-url': 'https://portaldatransparencia.gov.br',
          'f-ev-date': todayStr,
          'f-ev-caso': ['ent-caso-1'],
        },
        content:
          '<p>Documento público oficial verificado. Contém datas, valores e aditivos para cruzamento na linha do tempo. <code>#OSINT</code> <code>#Transparência</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-ev-2',
        databaseId: 'db-inv-evidencia',
        name: 'Mapa Societário — Receita Federal (Fontes Abertas)',
        values: {
          'f-ev-tipo': 'opt-e-osint',
          'f-ev-conf': 'opt-v-check',
          'f-ev-url': 'https://dados.gov.br',
          'f-ev-date': in1Day,
          'f-ev-caso': ['ent-caso-1'],
        },
        content:
          '<p>Checar vínculos societários e endereços em base aberta de dados públicos. <code>#DadosAbertos</code> <code>#Verificação</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },

      // POLÍTICA & FILOSOFIA
      {
        id: 'ent-tema-1',
        databaseId: 'db-tema',
        name: 'Meditações — Marco Aurélio',
        values: {
          'f-tema-area': 'opt-a-fil',
          'f-tema-autor': 'Marco Aurélio',
          'f-tema-status': 'opt-ts-lendo',
          'f-tema-tags': ['ftag-est', 'ftag-clas'],
          'f-tema-notas': ['ent-nota-1'],
        },
        content:
          '<p>Clássico do <code>#Estoicismo</code> aplicado à disciplina diária, controle emocional sob pressão e clareza de propósito. Veja [[Protocolo de Disciplina & Desenvolvimento Pessoal]].</p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-tema-2',
        databaseId: 'db-tema',
        name: 'O Espírito das Leis & Realismo Político',
        values: {
          'f-tema-area': 'opt-a-pol',
          'f-tema-autor': 'Montesquieu & Maquiavel',
          'f-tema-status': 'opt-ts-ok',
          'f-tema-tags': ['ftag-pol', 'ftag-pod', 'ftag-clas'],
          'f-tema-notas': ['ent-nota-2'],
        },
        content:
          '<p>Comparação entre a limitação institucional do poder (Montesquieu) e a dinâmica real da conquista/manutenção do Estado (Maquiavel). <code>#TeoriaPolítica</code> <code>#Estado</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-nota-1',
        databaseId: 'db-nota',
        name: 'Dicotomia do Controle aplicada aos Estudos e à Vida',
        values: {
          'f-nota-tipo': 'opt-n-cit',
          'f-nota-tags': ['ntag-fil', 'ntag-des'],
          'f-nota-pin': true,
          'f-nota-tema': ['ent-tema-1'],
        },
        content:
          '<blockquote><p>"Você tem poder sobre sua mente — não sobre eventos externos. Perceba isso e encontrará força." — Marco Aurélio</p></blockquote><p>No concurso da <strong>PRF</strong>, não controlo a data do edital nem a nota de corte, mas controlo 100% minhas horas líquidas, minhas revisões e meu treino do TAF. <code>#Estoicismo</code> <code>#Disciplina</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-nota-2',
        databaseId: 'db-nota',
        name: 'Separação dos Poderes e Estado de Direito',
        values: {
          'f-nota-tipo': 'opt-n-ana',
          'f-nota-tags': ['ntag-pol', 'ntag-dir'],
          'f-nota-pin': true,
          'f-nota-tema': ['ent-tema-2'],
        },
        content:
          '<p>A teoria dos freios e contrapesos de Montesquieu fundamenta o Art. 2º da CF/88 e limita o arbítrio estatal. Conectado diretamente a [[Direitos e Garantias Fundamentais (Art. 5º CF/88)]]. <code>#Política</code> <code>#Constitucional</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },

      // ROTINA & DESENVOLVIMENTO PESSOAL
      {
        id: 'ent-rot-1',
        databaseId: 'db-rotina',
        name: 'Ciclo de 4h Líquidas — CTB + 60 Questões Cebraspe',
        values: {
          'f-rot-pilar': 'opt-r-prf',
          'f-rot-status': 'opt-rs-doing',
          'f-rot-tags': ['rtag-manha', 'rtag-foco'],
          'f-rot-date': todayStr,
          'f-rot-done': false,
        },
        content:
          '<p>Bloco 1 (2h): [[Crimes de Trânsito (Arts. 302 a 312 do CTB)]] · Bloco 2 (2h): 60 questões comentadas + caderno de erros. <code>#PRF</code> <code>#FocoProfundo</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-rot-2',
        databaseId: 'db-rotina',
        name: 'Treino TAF PRF — Corrida 12 min + Barra Fixa + Impulsão',
        values: {
          'f-rot-pilar': 'opt-r-taf',
          'f-rot-status': 'opt-rs-todo',
          'f-rot-tags': ['rtag-taf', 'rtag-hab'],
          'f-rot-date': todayStr,
          'f-rot-done': false,
        },
        content:
          '<p>Meta TAF PRF: corrida 2.400m+ em 12 min, barra fixa (pegada pronada), flexão abdominal e impulsão horizontal. <code>#TAF</code> <code>#Saúde</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-rot-3',
        databaseId: 'db-rotina',
        name: 'Leitura Noturna — 20 páginas de Filosofia / Política',
        values: {
          'f-rot-pilar': 'opt-r-fil',
          'f-rot-status': 'opt-rs-done',
          'f-rot-tags': ['rtag-hab'],
          'f-rot-date': minus1Day,
          'f-rot-done': true,
        },
        content:
          '<p>Leitura ativa de [[Meditações — Marco Aurélio]] anotando 1 princípio prático na aba de notas. <code>#Filosofia</code> <code>#HábitoDiário</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'ent-rot-4',
        databaseId: 'db-rotina',
        name: 'Revisão Semanal de Metas, Simulado e Disciplina',
        values: {
          'f-rot-pilar': 'opt-r-des',
          'f-rot-status': 'opt-rs-todo',
          'f-rot-tags': ['rtag-foco'],
          'f-rot-date': in4Days,
          'f-rot-done': false,
        },
        content:
          '<p>Avaliar % de acertos da semana na PRF, revisar evolução no TAF e ajustar horários em [[Protocolo de Disciplina & Desenvolvimento Pessoal]]. <code>#DesenvolvimentoPessoal</code></p>',
        createdAt: yesterday,
        updatedAt: now,
      },
    ],
    views: [
      // PRF — 1 View dedicada por Matéria (dentro de Concurso > PRF > Matérias)
      ...subjectViews,
      // PRF Edital & Questões Views
      {
        id: 'view-prf-materias',
        spaceId: 'space-prf-edital',
        databaseId: 'db-prf-materia',
        name: '14 Matérias do Edital PRF',
        type: 'table',
        createdAt: yesterday,
      },
      {
        id: 'view-prf-board',
        spaceId: 'space-prf-questoes',
        databaseId: 'db-prf-topico',
        name: 'Kanban de Estudos PRF',
        type: 'board',
        groupByFieldId: 'f-top-status',
        createdAt: yesterday,
      },
      {
        id: 'view-prf-table',
        spaceId: 'space-prf-edital',
        databaseId: 'db-prf-topico',
        name: 'Edital Verticalizado (Tabela)',
        type: 'table',
        createdAt: yesterday,
      },
      {
        id: 'view-prf-calendar',
        spaceId: 'space-prf-questoes',
        databaseId: 'db-prf-topico',
        name: 'Calendário de Revisões PRF',
        type: 'calendar',
        dateFieldId: 'f-top-revdate',
        createdAt: yesterday,
      },
      {
        id: 'view-prf-gantt',
        spaceId: 'space-prf-questoes',
        databaseId: 'db-prf-topico',
        name: 'Cronograma PRF (Gantt)',
        type: 'timeline',
        dateFieldId: 'f-top-revdate',
        createdAt: yesterday,
      },
      // Investigação Views
      {
        id: 'view-inv-board',
        spaceId: 'space-inv',
        databaseId: 'db-inv-caso',
        name: 'Quadro de Investigações',
        type: 'board',
        groupByFieldId: 'f-caso-status',
        createdAt: yesterday,
      },
      {
        id: 'view-inv-evid-table',
        spaceId: 'space-inv',
        databaseId: 'db-inv-evidencia',
        name: 'Registro de Evidências',
        type: 'table',
        createdAt: yesterday,
      },
      {
        id: 'view-inv-form',
        spaceId: 'space-inv',
        databaseId: 'db-inv-evidencia',
        name: 'Formulário de Nova Evidência',
        type: 'form',
        createdAt: yesterday,
      },
      // Política & Filosofia Views
      {
        id: 'view-pol-gallery',
        spaceId: 'space-pol-fil',
        databaseId: 'db-nota',
        name: 'Galeria Política & Filosofia',
        type: 'gallery',
        createdAt: yesterday,
      },
      {
        id: 'view-pol-feed',
        spaceId: 'space-pol-fil',
        databaseId: 'db-nota',
        name: 'Feed de Análises & Citações',
        type: 'feed',
        createdAt: yesterday,
      },
      {
        id: 'view-pol-obras',
        spaceId: 'space-pol-fil',
        databaseId: 'db-tema',
        name: 'Acervo de Obras & Temas',
        type: 'table',
        createdAt: yesterday,
      },
      // Rotina Views
      {
        id: 'view-rot-board',
        spaceId: 'space-rotina',
        databaseId: 'db-rotina',
        name: 'Rotina do Dia (Kanban)',
        type: 'board',
        groupByFieldId: 'f-rot-status',
        createdAt: yesterday,
      },
      {
        id: 'view-rot-cal',
        spaceId: 'space-rotina',
        databaseId: 'db-rotina',
        name: 'Calendário de Rotina & TAF',
        type: 'calendar',
        dateFieldId: 'f-rot-date',
        createdAt: yesterday,
      },
      {
        id: 'view-rot-table',
        spaceId: 'space-rotina',
        databaseId: 'db-rotina',
        name: 'Tabela de Hábitos & Metas',
        type: 'table',
        createdAt: yesterday,
      },
    ],
    documents: [
      {
        id: 'doc-getting-started',
        spaceId: 'space-default',
        title: 'Plano Mestre — PRF, Estudos & Vida',
        icon: '🚀',
        isPrivate: false,
        createdAt: yesterday,
        updatedAt: now,
        content: `
<p>👋 <strong>Bem-vindo ao seu Quartel-General no Zurea!</strong> Este workspace já está estruturado nos seus <strong>6 pilares</strong> — totalmente interligados com Relações, Fórmulas, Calendários, Kanban, Grafo e <code>#hashtags</code>.</p>
<div data-columns="2" class="zurea-columns zurea-cols-2"><div data-column="true" class="zurea-column"><p><strong>🚓 Concurso PRF &amp; Rotina</strong></p><p>Acompanhe o <strong>Edital Verticalizado</strong>, [[Crimes de Trânsito (Arts. 302 a 312 do CTB)]], revisões no <strong>Calendário</strong> e treinos em [[Treino TAF PRF — Corrida 12 min + Barra Fixa + Impulsão]].</p></div><div data-column="true" class="zurea-column"><p><strong>🕵️ Investigação, Política &amp; Filosofia</strong></p><p>Organize fontes em [[Dossiê Modelo — Análise de Contratos Públicos]], análises em [[Separação dos Poderes e Estado de Direito]] e princípios em [[Meditações — Marco Aurélio]].</p></div></div>
<h2>Checklist Diário de Alta Performance</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Cumprir ciclo de horas líquidas PRF + resolver questões Cebraspe (<code>#PRF</code>)</p></div></li>
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Executar treino físico focado no TAF (<code>#TAF</code>)</p></div></li>
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Ler 20 páginas de Filosofia ou Política e registrar 1 nota com <code>[[Wiki-link]]</code> (<code>#Filosofia</code> <code>#Política</code>)</p></div></li>
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Revisar o <strong>Grafo</strong> e os <strong>Gráficos</strong> no fim da semana para medir sua evolução</p></div></li>
</ul>
<p>Tags centrais: <code>#PRF</code> <code>#Investigação</code> <code>#Política</code> <code>#Filosofia</code> <code>#Rotina</code> <code>#DesenvolvimentoPessoal</code></p>`,
      },
      {
        id: 'doc-protocolo-disciplina',
        spaceId: 'space-rotina',
        title: 'Protocolo de Disciplina & Desenvolvimento Pessoal',
        icon: '🧠',
        isPrivate: false,
        createdAt: yesterday,
        updatedAt: now,
        content: `
<h2>Princípios Diários</h2>
<div data-callout="true" class="zurea-callout"><p>⚡ <strong>Regra de Ouro:</strong> Constância vence intensidade. Estude antes das distrações, treine mesmo sem vontade e registre suas reflexões em <strong>Hoje (Nota Diária)</strong>.</p></div>
<ul>
  <li><strong>Manhã:</strong> 2h–4h de estudo profundo para PRF ([[Legislação de Trânsito (CTB + CONTRAN)]]) sem celular.</li>
  <li><strong>Tarde:</strong> Treino TAF + revisão de questões erradas ou pesquisa investigativa.</li>
  <li><strong>Noite:</strong> Leitura de [[Meditações — Marco Aurélio]] e análise política com mente crítica.</li>
</ul>
<p>Conectado a [[Dicotomia do Controle aplicada aos Estudos e à Vida]] · <code>#Disciplina</code> <code>#DesenvolvimentoPessoal</code> <code>#Estoicismo</code></p>`,
      },
      {
        id: 'doc-private-1',
        spaceId: null,
        title: 'Diário de Reflexões Pessoais',
        icon: '🔒',
        isPrivate: true,
        createdAt: now,
        updatedAt: now,
        content: `<p>Espaço privado para autoavaliação, metas pessoais e pensamentos livres. Use o botão <strong>Hoje</strong> na barra lateral para criar notas diárias datadas! <code>#Privado</code> <code>#Reflexão</code></p>`,
      },
    ],
    whiteboards: [
      {
        id: 'wb-investigacao',
        spaceId: 'space-default',
        name: 'Quadro de Investigação & Conexões',
        icon: '🎨',
        createdAt: yesterday,
        updatedAt: now,
        nodes: [
          {
            id: 'wn-1',
            type: 'sticky',
            x: 60,
            y: 80,
            width: 225,
            height: 120,
            text: '🕵️ Hipótese Inicial: Cruzar dados abertos do contrato com o mapa societário',
            color: '#FEF3C7',
          },
          {
            id: 'wn-2',
            type: 'entity',
            x: 360,
            y: 55,
            width: 255,
            height: 110,
            text: 'Dossiê Modelo — Análise de Contratos Públicos',
            color: '#FEE2E2',
            entityId: 'ent-caso-1',
          },
          {
            id: 'wn-3',
            type: 'entity',
            x: 360,
            y: 220,
            width: 255,
            height: 110,
            text: 'Separação dos Poderes e Estado de Direito',
            color: '#EDE9FE',
            entityId: 'ent-nota-2',
          },
          {
            id: 'wn-4',
            type: 'entity',
            x: 690,
            y: 135,
            width: 255,
            height: 110,
            text: '08 - LEGISLAÇÃO DE TRÂNSITO',
            color: '#DBEAFE',
            entityId: 'ent-prf-top-8-1',
          },
        ],
        edges: [
          { id: 'we-1', fromNodeId: 'wn-1', toNodeId: 'wn-2', label: 'evidências' },
          { id: 'we-2', fromNodeId: 'wn-2', toNodeId: 'wn-3', label: 'base política/jurídica' },
          { id: 'we-3', fromNodeId: 'wn-3', toNodeId: 'wn-4', label: 'estudo PRF' },
        ],
      },
    ],
    favorites: [
      { kind: 'document', id: 'doc-getting-started' },
      { kind: 'view', id: 'view-prf-board' },
      { kind: 'view', id: 'view-prf-calendar' },
      { kind: 'view', id: 'view-rot-board' },
      { kind: 'whiteboard', id: 'wb-investigacao' },
    ],
    inbox: [
      {
        id: 'inbox-1',
        title: 'Material real da PRF carregado!',
        description: 'Todas as 14 matérias e 70 tópicos da pasta 21_PRF foram importados e conectados no espaço Concurso PRF.',
        targetRoute: { page: 'view', id: 'view-prf-materias' },
        read: false,
        createdAt: now,
      },
      {
        id: 'inbox-2',
        title: 'Treino TAF agendado para hoje',
        description: 'Corrida 12 min + Barra Fixa + Impulsão no espaço Rotina & Desenv. Pessoal.',
        targetRoute: { page: 'entity', id: 'ent-rot-2' },
        read: false,
        createdAt: yesterday,
      },
    ],
  };
}
