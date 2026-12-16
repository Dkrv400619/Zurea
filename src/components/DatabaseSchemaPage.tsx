import React, { useState } from 'react';
import {
  Database as DbIcon,
  Plus,
  Search,
  Type,
  Hash,
  Tag,
  Calendar,
  CheckSquare,
  Link2,
  GitBranch,
  Trash2,
  SlidersHorizontal,
  ExternalLink,
  Hand,
  Sigma,
  Zap,
  MousePointerClick,
  ListChecks,
  Layers,
  Copy,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import { translate } from '../utils/i18n';
import {
  FieldDefinition,
  FieldType,
  RollupAggregation,
  SelectOption,
} from '../types/workspace';
import { ROLLUP_AGGREGATION_LABELS } from '../core/database/rollupEngine';
import { uid } from '../utils/id';

const FIELD_TYPES: { type: FieldType; label: string; icon: React.ReactNode }[] = [
  { type: 'text', label: 'Text', icon: <Type size={14} /> },
  { type: 'number', label: 'Number', icon: <Hash size={14} /> },
  { type: 'select', label: 'Single Select', icon: <Tag size={14} /> },
  { type: 'multi-select', label: 'Multi-Select', icon: <ListChecks size={14} /> },
  { type: 'date', label: 'Date', icon: <Calendar size={14} /> },
  { type: 'checkbox', label: 'Checkbox', icon: <CheckSquare size={14} /> },
  { type: 'url', label: 'URL', icon: <Link2 size={14} /> },
  { type: 'rollup', label: 'Rollup', icon: <Layers size={14} /> },
  { type: 'formula', label: 'Formula', icon: <Sigma size={14} /> },
];

const OPTION_COLORS = ['#94A3B8', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#EF4444', '#D97706', '#10B981'];

function fieldIcon(type: FieldType) {
  switch (type) {
    case 'text':
      return <Type size={14} />;
    case 'number':
      return <Hash size={14} />;
    case 'select':
      return <Tag size={14} />;
    case 'multi-select':
      return <ListChecks size={14} />;
    case 'date':
      return <Calendar size={14} />;
    case 'checkbox':
      return <CheckSquare size={14} />;
    case 'url':
      return <Link2 size={14} />;
    case 'relation':
      return <GitBranch size={14} className="text-purple-500" />;
    case 'rollup':
      return <Layers size={14} className="text-teal-500" />;
    case 'formula':
      return <Sigma size={14} className="text-amber-500" />;
  }
}

export const DatabaseSchemaPage: React.FC<{
  databaseId: string;
  tab: 'fields' | 'relations' | 'automations' | 'buttons';
}> = ({ databaseId, tab }) => {
  const {
    state,
    setRoute,
    updateDatabase,
    duplicateDatabase,
    deleteDatabase,
    addField,
    updateField,
    deleteField,
    addRelation,
    addAutomation,
    toggleAutomation,
    deleteAutomation,
    addButton,
    deleteButton,
    createView,
  } = useWorkspace();
  const { showConfirm } = useDialog();

  const [fieldQuery, setFieldQuery] = useState('');
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [creatingField, setCreatingField] = useState(false);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<FieldType>('text');
  const [newFieldFormula, setNewFieldFormula] = useState('count(Notes)');
  const [newRollupRelationId, setNewRollupRelationId] = useState('');
  const [newRollupTargetPropId, setNewRollupTargetPropId] = useState('');
  const [newRollupAggregation, setNewRollupAggregation] = useState<RollupAggregation>('count');
  const [newOptionLabel, setNewOptionLabel] = useState('');

  // Relation creator state
  const [relTargetDbId, setRelTargetDbId] = useState('');
  const [relSourceName, setRelSourceName] = useState('');
  const [relTargetName, setRelTargetName] = useState('');

  // Automation creator state
  const [autoName, setAutoName] = useState('');
  const [autoTrigger, setAutoTrigger] = useState<'entity_created' | 'field_changed'>('field_changed');
  const [autoTriggerFieldId, setAutoTriggerFieldId] = useState('');
  const [autoTriggerVal, setAutoTriggerVal] = useState('');
  const [autoAction, setAutoAction] = useState<'set_field' | 'notify_inbox'>('set_field');
  const [autoActionFieldId, setAutoActionFieldId] = useState('');
  const [autoActionVal, setAutoActionVal] = useState('');
  const [autoActionMsg, setAutoActionMsg] = useState('');

  // Action button creator state
  const [btnName, setBtnName] = useState('');
  const [btnIcon, setBtnIcon] = useState('⚡');
  const [btnAction, setBtnAction] = useState<'set_field' | 'duplicate' | 'notify_inbox'>('set_field');
  const [btnFieldId, setBtnFieldId] = useState('');
  const [btnValue, setBtnValue] = useState('');

  if (!state) return null;
  const lang = state.settings?.language ?? 'pt';
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  const db = state.databases.find((d) => d.id === databaseId);
  if (!db) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        Database não encontrado.
      </div>
    );
  }

  const dbViews = state.views.filter((v) => v.databaseId === db.id);
  const entityCount = state.entities.filter((e) => e.databaseId === db.id && !e.deletedAt).length;
  const selectedField: FieldDefinition | undefined = db.fields.find((f) => f.id === selectedFieldId);

  const filteredFields = db.fields.filter(
    (f) => !fieldQuery.trim() || f.name.toLowerCase().includes(fieldQuery.trim().toLowerCase())
  );

  const relationFields = db.fields.filter((f) => f.type === 'relation');
  const editableFields = db.fields.filter(
    (f) => f.type !== 'formula' && f.type !== 'relation' && f.type !== 'rollup'
  );

  const handleCreateField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldName.trim()) return;
    const chosenRelId = newRollupRelationId || relationFields[0]?.id || '';
    const created = addField(db.id, {
      name: newFieldName.trim(),
      type: newFieldType,
      options:
        newFieldType === 'select' || newFieldType === 'multi-select'
          ? [
              { id: uid('opt'), label: 'Opção 1', color: '#3B82F6' },
              { id: uid('opt'), label: 'Opção 2', color: '#10B981' },
            ]
          : undefined,
      rollupConfig:
        newFieldType === 'rollup'
          ? {
              relationPropertyId: chosenRelId,
              targetPropertyId: newRollupTargetPropId || undefined,
              aggregation: newRollupAggregation,
            }
          : undefined,
      formulaExpression: newFieldType === 'formula' ? newFieldFormula.trim() || 'Name' : undefined,
    });
    setNewFieldName('');
    setNewFieldType('text');
    setNewRollupRelationId('');
    setNewRollupTargetPropId('');
    setNewRollupAggregation('count');
    setCreatingField(false);
    setSelectedFieldId(created.id);
  };

  const handleAddSelectOption = (field: FieldDefinition) => {
    if (!newOptionLabel.trim()) return;
    const current = field.options ?? [];
    const nextOpt: SelectOption = {
      id: uid('opt'),
      label: newOptionLabel.trim(),
      color: OPTION_COLORS[current.length % OPTION_COLORS.length],
    };
    updateField(db.id, field.id, { options: [...current, nextOpt] });
    setNewOptionLabel('');
  };

  const handleCreateRelation = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = relTargetDbId || state.databases[0]?.id;
    if (!targetId) return;
    const targetDb = state.databases.find((d) => d.id === targetId);
    if (!targetDb) return;
    addRelation(
      db.id,
      targetId,
      relSourceName.trim() || `${targetDb.name}s`,
      relTargetName.trim() || `${db.name}s`
    );
    setRelSourceName('');
    setRelTargetName('');
  };

  const handleCreateAutomation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!autoName.trim()) return;
    addAutomation(db.id, {
      name: autoName.trim(),
      enabled: true,
      triggerType: autoTrigger,
      triggerFieldId: autoTrigger === 'field_changed' ? autoTriggerFieldId || editableFields[0]?.id : undefined,
      triggerEqualsValue: autoTrigger === 'field_changed' ? autoTriggerVal : undefined,
      actionType: autoAction,
      actionFieldId: autoAction === 'set_field' ? autoActionFieldId || editableFields[0]?.id : undefined,
      actionValue: autoAction === 'set_field' ? autoActionVal : undefined,
      actionMessage: autoAction === 'notify_inbox' ? autoActionMsg : undefined,
    });
    setAutoName('');
    setAutoTriggerVal('');
    setAutoActionVal('');
    setAutoActionMsg('');
  };

  const handleCreateButton = (e: React.FormEvent) => {
    e.preventDefault();
    if (!btnName.trim()) return;
    addButton(db.id, {
      name: btnName.trim(),
      icon: btnIcon || '⚡',
      color: '#C86D20',
      actionType: btnAction,
      targetFieldId: btnAction === 'set_field' ? btnFieldId || editableFields[0]?.id : undefined,
      targetValue: btnAction === 'set_field' ? btnValue : undefined,
    });
    setBtnName('');
    setBtnValue('');
  };

  const openOrCreateTableView = () => {
    if (dbViews[0]) {
      setRoute({ page: 'view', id: dbViews[0].id });
    } else {
      createView(db.spaceId, db.id, `All ${db.name}s`, 'table');
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)]">
      {/* Top Bar */}
      <header
        className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <DbIcon size={17} style={{ color: db.color }} />
          <input
            type="text"
            value={db.name}
            onChange={(e) => updateDatabase(db.id, { name: e.target.value })}
            className="font-semibold text-[15px] bg-transparent outline-none text-[var(--text-primary)] w-36 sm:w-48"
          />
          <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
            {entityCount} {entityCount === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex p-0.5 rounded-md border text-[12px]"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                { id: 'fields', label: t('tabFields'), icon: <SlidersHorizontal size={12} /> },
                { id: 'relations', label: t('tabRelations'), icon: <GitBranch size={12} /> },
                { id: 'automations', label: t('tabAutomations'), icon: <Zap size={12} /> },
                { id: 'buttons', label: t('tabButtons'), icon: <MousePointerClick size={12} /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setRoute({ page: 'database', id: db.id, tab: t.id })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] cursor-pointer ${
                  tab === t.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <button
            onClick={openOrCreateTableView}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium border hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <ExternalLink size={13} />
            {t('openView')}
          </button>

          <button
            onClick={() => duplicateDatabase(db.id)}
            title="Duplicar banco de dados com registros e views"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium border hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Copy size={13} />
            Duplicar
          </button>

          <button
            onClick={async () => {
              const ok = await showConfirm({
                title: 'Excluir Database',
                message: `Excluir o database "${db.name}" e todos os seus registros?`,
                confirmLabel: 'Excluir',
                danger: true,
              });
              if (ok) deleteDatabase(db.id);
            }}
            title="Excluir Database"
            className="p-1.5 rounded-md hover:bg-red-500/10 hover:text-red-500 text-[var(--text-secondary)] cursor-pointer"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </header>

      {tab === 'fields' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Fields List */}
          <div
            className="w-72 shrink-0 border-r flex flex-col p-3 overflow-y-auto"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-semibold text-[13px] text-[var(--text-primary)]">{t('tabFields')}</span>
              <button
                onClick={() => {
                  setCreatingField(true);
                  setSelectedFieldId(null);
                }}
                className="inline-flex items-center gap-1 text-[12px] font-medium px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
              >
                <Plus size={13} />
                {t('newField')}
              </button>
            </div>

            <div className="relative mb-3">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="text"
                value={fieldQuery}
                onChange={(e) => setFieldQuery(e.target.value)}
                placeholder="Filtrar campos..."
                className="w-full pl-8 pr-2.5 py-1.5 text-[12px] rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div className="space-y-0.5 mb-2">
              <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] text-[var(--text-primary)]">
                <Type size={14} className="text-[var(--text-muted)]" />
                <span>{t('fieldName')}</span>
              </div>
              <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] text-[var(--text-muted)]">
                <Calendar size={14} />
                <span>{t('fieldCreated')}</span>
              </div>
              <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] text-[var(--text-muted)]">
                <Calendar size={14} />
                <span>{t('fieldModified')}</span>
              </div>
            </div>

            <div className="border-t my-1.5" style={{ borderColor: 'var(--border-subtle)' }} />

            <div className="space-y-0.5">
              {filteredFields.map((field) => {
                const active = selectedFieldId === field.id && !creatingField;
                return (
                  <button
                    key={field.id}
                    onClick={() => {
                      setCreatingField(false);
                      setSelectedFieldId(field.id);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span className="text-[var(--text-secondary)]">{fieldIcon(field.type)}</span>
                      <span className="truncate">{field.name}</span>
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] capitalize">{field.type}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Field Config Panel */}
          <div className="flex-1 overflow-y-auto p-8">
            {creatingField ? (
              <form onSubmit={handleCreateField} className="max-w-lg space-y-5">
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">Novo Campo</h2>

                <div>
                  <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                    Nome do campo
                  </label>
                  <input
                    type="text"
                    value={newFieldName}
                    onChange={(e) => setNewFieldName(e.target.value)}
                    placeholder="Ex: Prioridade, Score, Vencimento..."
                    autoFocus
                    className="w-full px-3 py-2 text-[13.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                    Tipo do campo
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {FIELD_TYPES.map((ft) => (
                      <button
                        key={ft.type}
                        type="button"
                        onClick={() => setNewFieldType(ft.type)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[13px] cursor-pointer transition-colors ${
                          newFieldType === ft.type
                            ? 'bg-[var(--bg-active)] text-[var(--text-active)] border-[var(--accent)] font-medium'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                        }`}
                        style={
                          newFieldType === ft.type ? undefined : { borderColor: 'var(--border-subtle)' }
                        }
                      >
                        {ft.icon}
                        <span>{ft.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {newFieldType === 'rollup' && (() => {
                  const chosenRelId = newRollupRelationId || relationFields[0]?.id || '';
                  const chosenRel = relationFields.find((r) => r.id === chosenRelId);
                  const targetDb = chosenRel?.targetDatabaseId
                    ? state.databases.find((d) => d.id === chosenRel.targetDatabaseId)
                    : undefined;
                  return (
                    <div
                      className="space-y-3 p-3.5 rounded-xl border"
                      style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                    >
                      {relationFields.length === 0 ? (
                        <p className="text-[12px] text-amber-600 dark:text-amber-400">
                          Crie primeiro uma propriedade de Relação na aba &ldquo;Relações&rdquo; para usar Rollup.
                        </p>
                      ) : (
                        <>
                          <div>
                            <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                              Relação
                            </label>
                            <select
                              value={chosenRelId}
                              onChange={(e) => {
                                setNewRollupRelationId(e.target.value);
                                setNewRollupTargetPropId('');
                              }}
                              className="w-full px-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              {relationFields.map((rf) => (
                                <option key={rf.id} value={rf.id}>
                                  {rf.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                              Propriedade na base relacionada ({targetDb?.name ?? '—'})
                            </label>
                            <select
                              value={newRollupTargetPropId}
                              onChange={(e) => setNewRollupTargetPropId(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <option value="">(Nenhuma — contagem / nome do item)</option>
                              {(targetDb?.fields ?? []).map((tf) => (
                                <option key={tf.id} value={tf.id}>
                                  {tf.name} ({tf.type})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                              Agregação
                            </label>
                            <select
                              value={newRollupAggregation}
                              onChange={(e) =>
                                setNewRollupAggregation(e.target.value as RollupAggregation)
                              }
                              className="w-full px-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              {(Object.entries(ROLLUP_AGGREGATION_LABELS) as [
                                RollupAggregation,
                                string,
                              ][]).map(([key, label]) => (
                                <option key={key} value={key}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

                {newFieldType === 'formula' && (
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                      Expressão da Fórmula
                    </label>
                    <input
                      type="text"
                      value={newFieldFormula}
                      onChange={(e) => setNewFieldFormula(e.target.value)}
                      placeholder='Ex: if(prop("Progresso") >= 100, "Concluído", concat(prop("Progresso"), "%"))'
                      className="w-full px-3 py-2 text-[13px] font-mono rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      Funções: <code>prop("Nome")</code>, <code>if(cond, a, b)</code>,{' '}
                      <code>round(n, dec)</code>, <code>abs(n)</code>, <code>min(...)</code>,{' '}
                      <code>max(...)</code>, <code>concat(...)</code>, <code>empty(v)</code>,{' '}
                      <code>daysBetween(d1, d2)</code>, <code>daysUntil(d)</code>, <code>count(v)</code>.
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    Criar campo
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatingField(false)}
                    className="px-4 py-2 rounded-lg text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : selectedField ? (
              <div className="max-w-lg space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                      {fieldIcon(selectedField.type)}
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">
                        {selectedField.name}
                      </h2>
                      <p className="text-[12px] text-[var(--text-muted)] capitalize">
                        Tipo: {selectedField.type}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const ok = await showConfirm({
                        title: 'Excluir campo',
                        message: `Deseja excluir o campo "${selectedField.name}"?`,
                        confirmLabel: 'Excluir',
                        danger: true,
                      });
                      if (ok) {
                        deleteField(db.id, selectedField.id);
                        setSelectedFieldId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    Excluir
                  </button>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                    Nome do campo
                  </label>
                  <input
                    type="text"
                    value={selectedField.name}
                    onChange={(e) => updateField(db.id, selectedField.id, { name: e.target.value })}
                    className="w-full px-3 py-2 text-[13.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>

                {selectedField.type === 'rollup' && (() => {
                  const cfg = selectedField.rollupConfig ?? {
                    relationPropertyId: relationFields[0]?.id ?? '',
                    targetPropertyId: undefined,
                    aggregation: 'count' as RollupAggregation,
                  };
                  const chosenRel = relationFields.find((r) => r.id === cfg.relationPropertyId);
                  const targetDb = chosenRel?.targetDatabaseId
                    ? state.databases.find((d) => d.id === chosenRel.targetDatabaseId)
                    : undefined;
                  return (
                    <div
                      className="space-y-3 p-4 rounded-xl border"
                      style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                        Configuração do Rollup
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                          Relação
                        </label>
                        <select
                          value={cfg.relationPropertyId}
                          onChange={(e) =>
                            updateField(db.id, selectedField.id, {
                              rollupConfig: {
                                ...cfg,
                                relationPropertyId: e.target.value,
                                targetPropertyId: undefined,
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <option value="">Selecionar relação...</option>
                          {relationFields.map((rf) => (
                            <option key={rf.id} value={rf.id}>
                              {rf.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                          Propriedade alvo ({targetDb?.name ?? '—'})
                        </label>
                        <select
                          value={cfg.targetPropertyId ?? ''}
                          onChange={(e) =>
                            updateField(db.id, selectedField.id, {
                              rollupConfig: {
                                ...cfg,
                                targetPropertyId: e.target.value || undefined,
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <option value="">(Nenhuma — contagem / nome do item)</option>
                          {(targetDb?.fields ?? []).map((tf) => (
                            <option key={tf.id} value={tf.id}>
                              {tf.name} ({tf.type})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                          Agregação
                        </label>
                        <select
                          value={cfg.aggregation}
                          onChange={(e) =>
                            updateField(db.id, selectedField.id, {
                              rollupConfig: {
                                ...cfg,
                                aggregation: e.target.value as RollupAggregation,
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-[12.5px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          {(Object.entries(ROLLUP_AGGREGATION_LABELS) as [
                            RollupAggregation,
                            string,
                          ][]).map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })()}

                {selectedField.type === 'formula' && (
                  <div className="space-y-2">
                    <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                      Expressão da Fórmula
                    </label>
                    <input
                      type="text"
                      value={selectedField.formulaExpression ?? ''}
                      onChange={(e) =>
                        updateField(db.id, selectedField.id, { formulaExpression: e.target.value })
                      }
                      className="w-full px-3 py-2 text-[13px] font-mono rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      Suporta <code>prop("Nome")</code> (inclusive Rollups), <code>if(cond, a, b)</code>,{' '}
                      <code>round(n, 2)</code>, <code>abs(n)</code>, <code>min/max</code>,{' '}
                      <code>concat(...)</code>, <code>empty(v)</code>, <code>daysBetween(d1, d2)</code>.
                    </p>
                  </div>
                )}

                {(selectedField.type === 'select' || selectedField.type === 'multi-select') && (
                  <div className="space-y-3">
                    <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                      Opções
                    </label>
                    <div className="space-y-1.5">
                      {(selectedField.options ?? []).map((opt) => (
                        <div
                          key={opt.id}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border bg-[var(--bg-elevated)]"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ background: opt.color }}
                          />
                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) => {
                              const next = (selectedField.options ?? []).map((o) =>
                                o.id === opt.id ? { ...o, label: e.target.value } : o
                              );
                              updateField(db.id, selectedField.id, { options: next });
                            }}
                            className="flex-1 bg-transparent text-[13px] outline-none text-[var(--text-primary)]"
                          />
                          <button
                            onClick={() => {
                              const next = (selectedField.options ?? []).filter((o) => o.id !== opt.id);
                              updateField(db.id, selectedField.id, { options: next });
                            }}
                            className="p-1 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newOptionLabel}
                        onChange={(e) => setNewOptionLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSelectOption(selectedField);
                          }
                        }}
                        placeholder="Nova opção..."
                        className="flex-1 px-3 py-1.5 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleAddSelectOption(selectedField)}
                        className="px-3 py-1.5 rounded-lg text-[12.5px] font-medium text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        Adicionar
                      </button>
                    </div>
                  </div>
                )}

                {selectedField.type === 'relation' && (
                  <div
                    className="p-4 rounded-xl border text-[13px] space-y-1"
                    style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="font-medium text-[var(--text-primary)]">Relação conectada</div>
                    <p className="text-[var(--text-secondary)]">
                      Conecta <strong>{db.name}</strong> com{' '}
                      <strong>
                        {state.databases.find((d) => d.id === selectedField.targetDatabaseId)?.name ??
                          'Database'}
                      </strong>
                      . Vínculos são sincronizados automaticamente nos dois lados.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mb-3">
                  <Hand size={24} />
                </div>
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {t('selectFieldTitle')}
                </h3>
                <p className="text-[13px] text-[var(--text-muted)] mt-1">
                  {t('selectFieldDesc')}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'relations' && (
        <div className="flex-1 overflow-y-auto p-6 sm:p-10">
          <div className="max-w-3xl mx-auto space-y-8">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)] mb-1">
                Relations de {db.name}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Conecte este Database a outros Databases (ou a ele mesmo) para criar hierarquias e relações bidirecionais.
              </p>
            </div>

            <div className="space-y-2">
              {relationFields.length === 0 ? (
                <div
                  className="p-6 rounded-xl border text-center text-[13px] text-[var(--text-muted)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Nenhuma relação configurada ainda.
                </div>
              ) : (
                relationFields.map((rf) => {
                  const target = state.databases.find((d) => d.id === rf.targetDatabaseId);
                  return (
                    <div
                      key={rf.id}
                      className="flex items-center justify-between p-4 rounded-xl border"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <GitBranch size={16} className="text-purple-500" />
                        <div>
                          <div className="text-[14px] font-medium text-[var(--text-primary)]">
                            {db.name}.{rf.name}{' '}
                            <span className="text-[var(--text-muted)] mx-1">↔</span>{' '}
                            {target?.name ?? 'Database'}
                          </div>
                          <div className="text-[12px] text-[var(--text-muted)]">
                            Relação bidirecional
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          const ok = await showConfirm({
                            title: 'Remover relação',
                            message: `Remover relação "${rf.name}"?`,
                            confirmLabel: 'Remover',
                            danger: true,
                          });
                          if (ok) deleteField(db.id, rf.id);
                        }}
                        className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleCreateRelation}
              className="p-5 rounded-xl border space-y-4"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Criar nova Relation
              </h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                    Database de destino
                  </label>
                  <select
                    value={relTargetDbId || state.databases[0]?.id || ''}
                    onChange={(e) => setRelTargetDbId(e.target.value)}
                    className="w-full px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {state.databases.map((other) => (
                      <option key={other.id} value={other.id}>
                        {other.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                    Campo em {db.name}
                  </label>
                  <input
                    type="text"
                    value={relSourceName}
                    onChange={(e) => setRelSourceName(e.target.value)}
                    placeholder="Ex: Projetos"
                    className="w-full px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                    Campo reverso no destino
                  </label>
                  <input
                    type="text"
                    value={relTargetName}
                    onChange={(e) => setRelTargetName(e.target.value)}
                    placeholder={`Ex: ${db.name}s`}
                    className="w-full px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Plus size={14} />
                Conectar Databases
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'automations' && (
        <div className="flex-1 overflow-y-auto p-6 sm:p-10">
          <div className="max-w-3xl mx-auto space-y-8">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-2">
                <Zap size={18} style={{ color: 'var(--accent)' }} />
                Automation Rules de {db.name}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Automatize fluxos com gatilhos <strong>When → Then</strong> (ex.: quando um status mudar para Concluído, marcar checkbox ou enviar notificação no Inbox).
              </p>
            </div>

            <div className="space-y-2">
              {(db.automations ?? []).length === 0 ? (
                <div
                  className="p-6 rounded-xl border text-center text-[13px] text-[var(--text-muted)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Nenhuma regra de automação criada ainda.
                </div>
              ) : (
                (db.automations ?? []).map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-4 p-4 rounded-xl border"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={() => toggleAutomation(db.id, rule.id)}
                        className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                      />
                      <div>
                        <div className="font-medium text-[14px] text-[var(--text-primary)]">
                          {rule.name}
                        </div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          Gatilho: {rule.triggerType === 'entity_created' ? 'Registro criado' : 'Campo alterado'} → Ação:{' '}
                          {rule.actionType === 'set_field' ? 'Atualizar campo' : 'Notificar Inbox'}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => deleteAutomation(db.id, rule.id)}
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleCreateAutomation}
              className="p-5 rounded-xl border space-y-4"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">Nova Regra de Automação</h3>
              <input
                type="text"
                value={autoName}
                onChange={(e) => setAutoName(e.target.value)}
                placeholder="Nome da regra (ex: Avisar quando nova tarefa for criada)"
                className="w-full px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] text-[var(--text-secondary)] mb-1">Quando (Trigger)</label>
                  <select
                    value={autoTrigger}
                    onChange={(e) => setAutoTrigger(e.target.value as 'entity_created' | 'field_changed')}
                    className="w-full px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="entity_created">Quando um registro for criado</option>
                    <option value="field_changed">Quando um campo for alterado</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11.5px] text-[var(--text-secondary)] mb-1">Então (Action)</label>
                  <select
                    value={autoAction}
                    onChange={(e) => setAutoAction(e.target.value as 'set_field' | 'notify_inbox')}
                    className="w-full px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="set_field">Definir valor de um campo</option>
                    <option value="notify_inbox">Enviar notificação para Inbox</option>
                  </select>
                </div>
              </div>

              {autoTrigger === 'field_changed' && editableFields.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <select
                    value={autoTriggerFieldId || editableFields[0]?.id}
                    onChange={(e) => setAutoTriggerFieldId(e.target.value)}
                    className="px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {editableFields.map((f) => (
                      <option key={f.id} value={f.id}>
                        Campo gatilho: {f.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={autoTriggerVal}
                    onChange={(e) => setAutoTriggerVal(e.target.value)}
                    placeholder="Igual a (vazio = qualquer valor)"
                    className="px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              )}

              {autoAction === 'set_field' && editableFields.length > 0 ? (
                <div className="grid sm:grid-cols-2 gap-3">
                  <select
                    value={autoActionFieldId || editableFields[0]?.id}
                    onChange={(e) => setAutoActionFieldId(e.target.value)}
                    className="px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {editableFields.map((f) => (
                      <option key={f.id} value={f.id}>
                        Campo destino: {f.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={autoActionVal}
                    onChange={(e) => setAutoActionVal(e.target.value)}
                    placeholder="Novo valor (ex: true, texto, id da opção)"
                    className="px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              ) : (
                <input
                  type="text"
                  value={autoActionMsg}
                  onChange={(e) => setAutoActionMsg(e.target.value)}
                  placeholder="Mensagem da notificação no Inbox..."
                  className="w-full px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              )}

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Plus size={14} />
                Criar Automação
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'buttons' && (
        <div className="flex-1 overflow-y-auto p-6 sm:p-10">
          <div className="max-w-3xl mx-auto space-y-8">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-2">
                <MousePointerClick size={18} style={{ color: 'var(--accent)' }} />
                Action Buttons de {db.name}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Crie botões de 1 clique que aparecem diretamente em cada registro de <strong>{db.name}</strong>.
              </p>
            </div>

            <div className="space-y-2">
              {(db.buttons ?? []).length === 0 ? (
                <div
                  className="p-6 rounded-xl border text-center text-[13px] text-[var(--text-muted)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Nenhum botão de ação configurado ainda.
                </div>
              ) : (
                (db.buttons ?? []).map((btn) => (
                  <div
                    key={btn.id}
                    className="flex items-center justify-between p-4 rounded-xl border"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-lg">{btn.icon}</span>
                      <div>
                        <div className="font-medium text-[14px] text-[var(--text-primary)]">{btn.name}</div>
                        <div className="text-[12px] text-[var(--text-muted)]">Ação: {btn.actionType}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => deleteButton(db.id, btn.id)}
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleCreateButton}
              className="p-5 rounded-xl border space-y-4"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">Novo Action Button</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={btnIcon}
                  onChange={(e) => setBtnIcon(e.target.value)}
                  placeholder="Ícone (⚡)"
                  className="px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
                <input
                  type="text"
                  value={btnName}
                  onChange={(e) => setBtnName(e.target.value)}
                  placeholder="Nome do botão (ex: Arquivar)"
                  className="sm:col-span-2 px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <select
                  value={btnAction}
                  onChange={(e) => setBtnAction(e.target.value as 'set_field' | 'duplicate' | 'notify_inbox')}
                  className="px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="set_field">Atualizar Campo</option>
                  <option value="duplicate">Duplicar Registro</option>
                  <option value="notify_inbox">Enviar para Inbox</option>
                </select>

                {btnAction === 'set_field' && editableFields.length > 0 && (
                  <>
                    <select
                      value={btnFieldId || editableFields[0]?.id}
                      onChange={(e) => setBtnFieldId(e.target.value)}
                      className="px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {editableFields.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={btnValue}
                      onChange={(e) => setBtnValue(e.target.value)}
                      placeholder="Valor (ex: true, opt-done)"
                      className="px-2.5 py-2 text-[13px] rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                  </>
                )}
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Plus size={14} />
                Criar Botão
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
