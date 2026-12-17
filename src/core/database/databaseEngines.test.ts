import { describe, expect, it } from 'vitest';
import { Database, Entity, FieldDefinition } from '../../types/workspace';
import { evaluateRollup } from './rollupEngine';
import { evaluateFormulaDetailed } from '../../utils/formulas';
import { aggregateDatabaseChart } from './chartAggregator';

const now = '2026-12-17T10:00:00.000Z';

function buildTestDbs(): { databases: Database[]; entities: Entity[] } {
  const tasksDb: Database = {
    id: 'db-tasks',
    spaceId: 'sp-1',
    name: 'Tarefas',
    icon: '✅',
    color: '#10b981',
    createdAt: now,
    fields: [
      { id: 'f-done', name: 'Concluída', type: 'checkbox' },
      { id: 'f-hours', name: 'Horas', type: 'number' },
      {
        id: 'f-status',
        name: 'Status',
        type: 'select',
        options: [
          { id: 'opt-todo', label: 'A fazer', color: '#94a3b8' },
          { id: 'opt-done', label: 'Concluído', color: '#10b981' },
        ],
      },
      { id: 'f-start', name: 'Início', type: 'date' },
      { id: 'f-end', name: 'Término', type: 'date' },
    ],
  };

  const projectsDb: Database = {
    id: 'db-projects',
    spaceId: 'sp-1',
    name: 'Projetos',
    icon: '🚀',
    color: '#4f46e5',
    createdAt: now,
    fields: [
      { id: 'f-rel', name: 'Tarefas', type: 'relation', targetDatabaseId: 'db-tasks' },
      { id: 'f-budget', name: 'Orçamento', type: 'number' },
      { id: 'f-d1', name: 'Data1', type: 'date' },
      { id: 'f-d2', name: 'Data2', type: 'date' },
      {
        id: 'f-roll-count',
        name: 'Total Tarefas',
        type: 'rollup',
        rollupConfig: { relationPropertyId: 'f-rel', aggregation: 'count' },
      },
      {
        id: 'f-roll-sum',
        name: 'Soma Horas',
        type: 'rollup',
        rollupConfig: { relationPropertyId: 'f-rel', targetPropertyId: 'f-hours', aggregation: 'sum' },
      },
      {
        id: 'f-roll-pct',
        name: 'Progresso',
        type: 'rollup',
        rollupConfig: {
          relationPropertyId: 'f-rel',
          targetPropertyId: 'f-done',
          aggregation: 'percent_checked',
        },
      },
    ],
  };

  const entities: Entity[] = [
    {
      id: 't1',
      databaseId: 'db-tasks',
      name: 'Tarefa 1',
      values: { 'f-done': true, 'f-hours': 4, 'f-status': 'opt-done' },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 't2',
      databaseId: 'db-tasks',
      name: 'Tarefa 2',
      values: { 'f-done': false, 'f-hours': 6, 'f-status': 'opt-todo' },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 't3',
      databaseId: 'db-tasks',
      name: 'Tarefa 3',
      values: { 'f-done': true, 'f-hours': null, 'f-status': 'opt-done' },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p1',
      databaseId: 'db-projects',
      name: 'Projeto Alpha',
      values: {
        'f-rel': ['t1', 't2', 't3'],
        'f-budget': -125.678,
        'f-d1': '2026-12-01',
        'f-d2': '2026-12-11',
      },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p-empty',
      databaseId: 'db-projects',
      name: 'Projeto Vazio',
      values: { 'f-rel': [] },
      content: '',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { databases: [tasksDb, projectsDb], entities };
}

describe('rollupEngine', () => {
  it('computes all 9 aggregations accurately and handles empty relations', () => {
    const { databases, entities } = buildTestDbs();
    const projDb = databases[1];
    const p1 = entities.find((e) => e.id === 'p1')!;
    const pEmpty = entities.find((e) => e.id === 'p-empty')!;

    const runAgg = (
      agg: NonNullable<FieldDefinition['rollupConfig']>['aggregation'],
      targetPropertyId?: string,
      ent: Entity = p1
    ) => {
      const f: FieldDefinition = {
        id: `test-${agg}-${ent.id}`,
        name: agg,
        type: 'rollup',
        rollupConfig: { relationPropertyId: 'f-rel', targetPropertyId, aggregation: agg },
      };
      return evaluateRollup(ent, f, projDb, databases, entities);
    };

    expect(runAgg('count').raw).toBe(3);
    expect(runAgg('count_values', 'f-hours').raw).toBe(2);
    expect(runAgg('sum', 'f-hours').raw).toBe(10);
    expect(runAgg('avg', 'f-hours').raw).toBe(5);
    expect(runAgg('min', 'f-hours').raw).toBe(4);
    expect(runAgg('max', 'f-hours').raw).toBe(6);
    expect(runAgg('percent_checked', 'f-done').percentValue).toBeCloseTo(66.7, 0);
    expect(runAgg('percent_unchecked', 'f-done').percentValue).toBeCloseTo(33.3, 0);
    expect(runAgg('show_original', 'f-hours').kind).toBe('list');
    expect(runAgg('count', undefined, pEmpty).raw).toBe(0);
  });

  it('protects against circular rollup references without infinite recursion', () => {
    const cyclicDb: Database = {
      id: 'db-cyc',
      spaceId: 'sp-1',
      name: 'Ciclo',
      icon: '🔄',
      color: '#000',
      createdAt: now,
      fields: [
        { id: 'f-self', name: 'Self', type: 'relation', targetDatabaseId: 'db-cyc' },
        {
          id: 'f-r',
          name: 'Roll',
          type: 'rollup',
          rollupConfig: { relationPropertyId: 'f-self', targetPropertyId: 'f-r', aggregation: 'sum' },
        },
      ],
    };
    const e1: Entity = {
      id: 'e1',
      databaseId: 'db-cyc',
      name: 'Node 1',
      values: { 'f-self': ['e1'] },
      content: '',
      createdAt: now,
      updatedAt: now,
    };

    const res = evaluateRollup(e1, cyclicDb.fields[1], cyclicDb, [cyclicDb], [e1]);
    expect(res.kind).toBeDefined();
  });
});

describe('formula engine', () => {
  it('supports prop(), if(), round(), abs(), min(), max(), concat(), empty(), daysBetween() and rollup refs', () => {
    const { databases, entities } = buildTestDbs();
    const projDb = databases[1];
    const p1 = entities.find((e) => e.id === 'p1')!;
    const ctx = { allDatabases: databases, allEntities: entities };

    expect(Number(evaluateFormulaDetailed('round(abs(prop("Orçamento")), 1)', p1, projDb, ctx).value)).toBeCloseTo(125.7, 1);
    expect(evaluateFormulaDetailed('if(prop("Soma Horas") >= 10, "Alto", "Baixo")', p1, projDb, ctx).value).toBe('Alto');
    expect(Number(evaluateFormulaDetailed('min(12, 5, 9)', p1, projDb, ctx).value)).toBe(5);
    expect(Number(evaluateFormulaDetailed('max(12, 5, 9)', p1, projDb, ctx).value)).toBe(12);
    expect(evaluateFormulaDetailed('concat("Horas: ", prop("Soma Horas"))', p1, projDb, ctx).value).toBe('Horas: 10');
    expect(evaluateFormulaDetailed('empty("")', p1, projDb, ctx).value).toBe('Sim');
    expect(Number(evaluateFormulaDetailed('daysBetween(prop("Data2"), prop("Data1"))', p1, projDb, ctx).value)).toBe(10);
  });

  it('returns a safe friendly error on invalid expressions without throwing', () => {
    const { databases, entities } = buildTestDbs();
    const projDb = databases[1];
    const p1 = entities.find((e) => e.id === 'p1')!;

    const res = evaluateFormulaDetailed('if((1 + )', p1, projDb, {
      allDatabases: databases,
      allEntities: entities,
    });
    expect(res.isError).toBe(true);
    expect(String(res.value).length).toBeGreaterThan(0);
  });
});

describe('chartAggregator', () => {
  it('groups by select and computes count, sum, avg, percent_checked safely with null/NaN', () => {
    const { databases, entities } = buildTestDbs();

    const byStatus = aggregateDatabaseChart(
      { databaseId: 'db-tasks', chartType: 'bar', groupByPropertyId: 'f-status', metric: 'count' },
      databases,
      entities
    );
    expect(byStatus.totalValue).toBe(3);
    expect(byStatus.points.find((p) => p.label === 'Concluído')?.value).toBe(2);
    expect(byStatus.points.find((p) => p.label === 'A fazer')?.value).toBe(1);

    const sumHours = aggregateDatabaseChart(
      {
        databaseId: 'db-tasks',
        chartType: 'progress',
        groupByPropertyId: 'none',
        metric: 'sum',
        valuePropertyId: 'f-hours',
      },
      databases,
      entities
    );
    expect(sumHours.totalValue).toBe(10);

    const avgHours = aggregateDatabaseChart(
      {
        databaseId: 'db-tasks',
        chartType: 'progress',
        groupByPropertyId: 'none',
        metric: 'avg',
        valuePropertyId: 'f-hours',
      },
      databases,
      entities
    );
    expect(avgHours.totalValue).toBe(5);

    const pctChecked = aggregateDatabaseChart(
      {
        databaseId: 'db-tasks',
        chartType: 'progress',
        groupByPropertyId: 'none',
        metric: 'percent_checked',
        valuePropertyId: 'f-done',
      },
      databases,
      entities
    );
    expect(pctChecked.totalValue).toBeCloseTo(66.67, 1);
  });
});
