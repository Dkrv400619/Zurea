import React, { useState } from 'react';
import {
  Check,
  FileText,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Database, EntityTemplate, FieldValue } from '../types/workspace';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { RichTextEditor } from './RichTextEditor';

const ICON_PRESETS = ['📄', '📋', '📝', '🎯', '🚀', '💡', '🔥', '✅', '⚖️', '🔍', '📊', '📌'];

interface DatabaseTemplateModalProps {
  database: Database;
  onClose: () => void;
}

export const DatabaseTemplateModal: React.FC<DatabaseTemplateModalProps> = ({
  database,
  onClose,
}) => {
  const addDatabaseTemplate = useDatabaseStore((s) => s.addDatabaseTemplate);
  const updateDatabaseTemplate = useDatabaseStore((s) => s.updateDatabaseTemplate);
  const deleteDatabaseTemplate = useDatabaseStore((s) => s.deleteDatabaseTemplate);
  const setDefaultDatabaseTemplate = useDatabaseStore((s) => s.setDefaultDatabaseTemplate);

  const templates = database.templates ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(templates[0]?.id ?? null);

  const activeTemplate: EntityTemplate | null =
    templates.find((t) => t.id === selectedId) ?? templates[0] ?? null;

  const editableFields = database.fields.filter(
    (f) => f.type !== 'formula' && f.type !== 'rollup' && f.type !== 'relation'
  );

  const handleCreateTemplate = () => {
    const created = addDatabaseTemplate(database.id, {
      name: `Template ${database.name} ${templates.length + 1}`,
      icon: '📄',
      defaultProperties: {},
      defaultContent: '<p></p>',
      isDefault: templates.length === 0,
    });
    setSelectedId(created.id);
  };

  const setDefaultProp = (fieldId: string, val: FieldValue) => {
    if (!activeTemplate) return;
    updateDatabaseTemplate(database.id, activeTemplate.id, {
      defaultProperties: {
        ...(activeTemplate.defaultProperties ?? {}),
        [fieldId]: val,
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl h-[82vh] rounded-2xl border overflow-hidden flex flex-col shadow-2xl"
        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
              Templates da base &ldquo;{database.name}&rdquo;
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Sidebar list of templates */}
          <aside
            className="w-full md:w-64 border-b md:border-b-0 md:border-r p-3 flex flex-col gap-2 shrink-0 overflow-y-auto"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={handleCreateTemplate}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <Plus size={14} /> Novo template
            </button>

            <div className="space-y-1 pt-1">
              {templates.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)] px-2 py-3 text-center">
                  Nenhum template criado ainda para esta base.
                </p>
              ) : (
                templates.map((tpl) => {
                  const active = activeTemplate?.id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedId(tpl.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[12.5px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0">{tpl.icon || '📄'}</span>
                        <span className="truncate">{tpl.name}</span>
                      </span>
                      {tpl.isDefault && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          Padrão
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Template Editor */}
          <div className="flex-1 min-w-0 overflow-y-auto p-5 space-y-5">
            {!activeTemplate ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3 text-[var(--text-muted)]">
                <FileText size={32} className="opacity-40" />
                <p className="text-[13.5px]">
                  Crie um template para padronizar propriedades e conteúdo inicial dos novos registros.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <select
                      value={activeTemplate.icon || '📄'}
                      onChange={(e) =>
                        updateDatabaseTemplate(database.id, activeTemplate.id, {
                          icon: e.target.value,
                        })
                      }
                      className="px-2 py-1.5 rounded-lg border bg-[var(--bg-elevated)] text-[16px] cursor-pointer outline-none"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {ICON_PRESETS.map((ic) => (
                        <option key={ic} value={ic}>
                          {ic}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={activeTemplate.name}
                      onChange={(e) =>
                        updateDatabaseTemplate(database.id, activeTemplate.id, {
                          name: e.target.value,
                        })
                      }
                      placeholder="Nome do template..."
                      className="flex-1 px-3 py-1.5 rounded-lg border bg-[var(--bg-elevated)] text-[14px] font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDefaultDatabaseTemplate(
                          database.id,
                          activeTemplate.isDefault ? null : activeTemplate.id
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                        activeTemplate.isDefault
                          ? 'text-amber-600 dark:text-amber-400 border-amber-500/40 bg-amber-500/10'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                      style={
                        activeTemplate.isDefault
                          ? undefined
                          : { borderColor: 'var(--border-strong)' }
                      }
                    >
                      <Star size={13} fill={activeTemplate.isDefault ? 'currentColor' : 'none'} />
                      {activeTemplate.isDefault ? 'Template padrão' : 'Definir como padrão'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        deleteDatabaseTemplate(database.id, activeTemplate.id);
                        setSelectedId(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={13} /> Excluir
                    </button>
                  </div>
                </div>

                {/* Default properties */}
                {editableFields.length > 0 && (
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Propriedades Padrão
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {editableFields.map((f) => {
                        const val = activeTemplate.defaultProperties?.[f.id];
                        return (
                          <div key={f.id} className="space-y-1">
                            <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                              {f.name}
                            </label>
                            {f.type === 'text' || f.type === 'url' ? (
                              <input
                                type={f.type === 'url' ? 'url' : 'text'}
                                value={typeof val === 'string' ? val : ''}
                                onChange={(e) => setDefaultProp(f.id, e.target.value)}
                                placeholder="Valor padrão..."
                                className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              />
                            ) : f.type === 'number' ? (
                              <input
                                type="number"
                                value={typeof val === 'number' ? val : ''}
                                onChange={(e) =>
                                  setDefaultProp(
                                    f.id,
                                    e.target.value === '' ? null : Number(e.target.value)
                                  )
                                }
                                placeholder="0"
                                className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              />
                            ) : f.type === 'date' ? (
                              <input
                                type="date"
                                value={typeof val === 'string' ? val : ''}
                                onChange={(e) => setDefaultProp(f.id, e.target.value || null)}
                                className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              />
                            ) : f.type === 'checkbox' ? (
                              <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--text-primary)] cursor-pointer pt-1">
                                <input
                                  type="checkbox"
                                  checked={Boolean(val)}
                                  onChange={(e) => setDefaultProp(f.id, e.target.checked)}
                                  className="w-4 h-4 accent-[var(--accent)]"
                                />
                                Marcado por padrão
                              </label>
                            ) : f.type === 'select' ? (
                              <select
                                value={typeof val === 'string' ? val : ''}
                                onChange={(e) => setDefaultProp(f.id, e.target.value || null)}
                                className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                <option value="">(Vazio)</option>
                                {(f.options ?? []).map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            ) : f.type === 'multi-select' ? (
                              <div className="flex flex-wrap gap-1.5">
                                {(f.options ?? []).map((opt) => {
                                  const selected = Array.isArray(val) && val.includes(opt.id);
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        const curr = Array.isArray(val) ? (val as string[]) : [];
                                        const next = selected
                                          ? curr.filter((x) => x !== opt.id)
                                          : [...curr, opt.id];
                                        setDefaultProp(f.id, next);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-medium cursor-pointer border"
                                      style={{
                                        background: selected ? `${opt.color}28` : 'transparent',
                                        color: selected ? opt.color : 'var(--text-muted)',
                                        borderColor: selected ? opt.color : 'var(--border-subtle)',
                                      }}
                                    >
                                      {selected && <Check size={10} />}
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Default Rich Content */}
                <div className="space-y-2">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Conteúdo Inicial (Editor TipTap)
                  </div>
                  <div
                    className="rounded-xl border p-3 min-h-[260px]"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <RichTextEditor
                      docKey={`db-template:${activeTemplate.id}`}
                      content={activeTemplate.defaultContent || '<p></p>'}
                      onChange={(html) =>
                        updateDatabaseTemplate(database.id, activeTemplate.id, {
                          defaultContent: html,
                        })
                      }
                      placeholder="Escreva a estrutura padrão para novos itens desta base..."
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
