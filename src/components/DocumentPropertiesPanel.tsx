import React, { useEffect, useRef, useState } from 'react';
import { Check, Clock, CornerDownRight, Database as DbIcon, ExternalLink, Plus, Search, Upload, X } from 'lucide-react';
import { DocProperty, DocPropertyType, FieldValue } from '../types/workspace';
import { uid } from '../utils/id';
import { NOTION_OPTION_COLORS, PropertyTypeIcon } from './NotionMediaPickers';

const PROP_TYPE_OPTIONS: { type: DocPropertyType; label: string }[] = [
  { type: 'select', label: 'Seleção (Status)' },
  { type: 'multi-select', label: 'Multi-seleção (Tags)' },
  { type: 'text', label: 'Texto' },
  { type: 'number', label: 'Número' },
  { type: 'date', label: 'Data' },
  { type: 'checkbox', label: 'Checkbox' },
  { type: 'url', label: 'URL' },
];

function isStatusLike(name: string): boolean {
  const n = name.toLowerCase();
  return n.includes('status') || n.includes('estado') || n.includes('etapa') || n.includes('fase');
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface InheritablePropertySource {
  id: string;
  label: string;
  properties: DocProperty[];
}

export interface TargetDatabaseOption {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  spaceName?: string;
  fieldsCount: number;
}

interface DocumentPropertiesPanelProps {
  properties: DocProperty[];
  updatedAt?: string;
  onChange: (next: DocProperty[]) => void;
  inheritableSources?: InheritablePropertySource[];
  isTemplateMode?: boolean;
  onSaveAsSpaceDefault?: () => void;
  spaceName?: string;
  availableDatabases?: TargetDatabaseOption[];
  onMoveToDatabase?: (databaseId: string) => void;
}

export const DocumentPropertiesPanel: React.FC<DocumentPropertiesPanelProps> = ({
  properties,
  updatedAt,
  onChange,
  inheritableSources = [],
  isTemplateMode = false,
  onSaveAsSpaceDefault,
  spaceName,
  availableDatabases = [],
  onMoveToDatabase,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<DocPropertyType>('select');
  const [openPickerId, setOpenPickerId] = useState<string | null>(null);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [editingPropId, setEditingPropId] = useState<string | null>(null);
  const [editingPropName, setEditingPropName] = useState('');
  const [inheritMenuOpen, setInheritMenuOpen] = useState(false);
  const [dbPickerOpen, setDbPickerOpen] = useState(false);
  const [dbSearch, setDbSearch] = useState('');
  const [savedDefaultFeedback, setSavedDefaultFeedback] = useState(false);

  const pickerRef = useRef<HTMLDivElement | null>(null);

  const existingNames = new Set(properties.map((p) => p.name.trim().toLowerCase()));
  const availableSources = inheritableSources
    .map((src) => ({
      ...src,
      missing: src.properties.filter((p) => !existingNames.has(p.name.trim().toLowerCase())),
    }))
    .filter((src) => src.missing.length > 0);

  const totalMissingCount = (() => {
    const seen = new Set(existingNames);
    let count = 0;
    for (const src of availableSources) {
      for (const p of src.missing) {
        const key = p.name.trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          count++;
        }
      }
    }
    return count;
  })();

  const inheritFromSources = (sourcesToUse: typeof availableSources) => {
    const seen = new Set(existingNames);
    const added: DocProperty[] = [];
    for (const src of sourcesToUse) {
      for (const p of src.missing) {
        const key = p.name.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        added.push({
          id: uid('dprop'),
          name: p.name,
          type: p.type,
          value: p.type === 'multi-select' ? [] : p.type === 'checkbox' ? false : null,
          options: p.options ? p.options.map((o) => ({ ...o })) : undefined,
          inheritedFrom: p.inheritedFrom ?? src.label,
        });
      }
    }
    if (added.length > 0) {
      onChange([...properties, ...added]);
    }
    setInheritMenuOpen(false);
  };

  useEffect(() => {
    if (!openPickerId) return;
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenPickerId(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [openPickerId]);

  const updateProp = (id: string, patch: Partial<DocProperty>) => {
    onChange(properties.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const setPropValue = (id: string, value: FieldValue) => {
    updateProp(id, { value });
  };

  const removeProp = (id: string) => {
    onChange(properties.filter((p) => p.id !== id));
  };

  const handleAddProperty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const isSelectLike = newType === 'select' || newType === 'multi-select';
    const prop: DocProperty = {
      id: uid('dprop'),
      name: newName.trim(),
      type: newType,
      value: newType === 'multi-select' ? [] : newType === 'checkbox' ? false : null,
      options: isSelectLike
        ? [
            { id: uid('opt'), label: 'A fazer', color: '#EF4444' },
            { id: uid('opt'), label: 'Em progresso', color: '#3B82F6' },
            { id: uid('opt'), label: 'Concluído', color: '#10B981' },
          ]
        : undefined,
    };
    onChange([...properties, prop]);
    setNewName('');
    setShowAddForm(false);
    if (isSelectLike) {
      setOpenPickerId(prop.id);
    }
  };

  const handleCreateOption = (prop: DocProperty) => {
    if (!newOptionLabel.trim()) return;
    const existing = prop.options ?? [];
    const color = NOTION_OPTION_COLORS[existing.length % NOTION_OPTION_COLORS.length];
    const opt = { id: uid('opt'), label: newOptionLabel.trim(), color };
    const nextOptions = [...existing, opt];
    if (prop.type === 'select') {
      updateProp(prop.id, { options: nextOptions, value: opt.id });
    } else {
      const prevArr = Array.isArray(prop.value) ? (prop.value as string[]) : [];
      updateProp(prop.id, { options: nextOptions, value: [...prevArr, opt.id] });
    }
    setNewOptionLabel('');
  };

  return (
    <div className="mb-5 pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
      {properties.length > 0 && (
        <div className="space-y-0.5 mb-2">
          {properties.map((prop) => {
            const isPickerOpen = openPickerId === prop.id;
            const statusDot = isStatusLike(prop.name);
            return (
              <div
                key={prop.id}
                className="flex items-start sm:items-center min-h-[34px] text-[13.5px] group/prop"
              >
                {/* Left Column */}
                <div className="w-36 sm:w-44 shrink-0 pr-2 py-1 flex items-center gap-2 text-[var(--text-secondary)]">
                  <PropertyTypeIcon
                    type={prop.type}
                    size={14}
                    className="text-[var(--text-muted)] shrink-0"
                  />
                  {editingPropId === prop.id ? (
                    <input
                      type="text"
                      value={editingPropName}
                      autoFocus
                      onChange={(e) => setEditingPropName(e.target.value)}
                      onBlur={() => {
                        if (editingPropName.trim()) {
                          updateProp(prop.id, { name: editingPropName.trim() });
                        }
                        setEditingPropId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (editingPropName.trim()) {
                            updateProp(prop.id, { name: editingPropName.trim() });
                          }
                          setEditingPropId(null);
                        } else if (e.key === 'Escape') {
                          setEditingPropId(null);
                        }
                      }}
                      className="w-full px-1 py-0.5 text-[13px] rounded border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--accent)' }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPropId(prop.id);
                        setEditingPropName(prop.name);
                      }}
                      title={
                        prop.inheritedFrom
                          ? `Herdado de "${prop.inheritedFrom}" (clique para renomear)`
                          : 'Clique para renomear'
                      }
                      className="truncate text-left hover:bg-[var(--bg-hover)] px-1 py-0.5 -ml-1 rounded cursor-pointer flex-1 inline-flex items-center gap-1"
                    >
                      <span className="truncate">{prop.name}</span>
                      {prop.inheritedFrom && (
                        <CornerDownRight
                          size={10}
                          className="text-[var(--text-muted)] shrink-0 opacity-75"
                        />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeProp(prop.id)}
                    title="Remover propriedade"
                    className="opacity-0 group-hover/prop:opacity-100 p-0.5 rounded text-[var(--text-muted)] hover:text-red-500 cursor-pointer transition-opacity"
                  >
                    <X size={12} />
                  </button>
                </div>

                {/* Right Column */}
                <div
                  className="flex-1 min-w-0 relative"
                  ref={isPickerOpen ? pickerRef : undefined}
                >
                  {prop.type === 'text' && (
                    <input
                      type="text"
                      value={typeof prop.value === 'string' ? prop.value : ''}
                      onChange={(e) => setPropValue(prop.id, e.target.value)}
                      placeholder="Vazio"
                      className="w-full px-2 py-1 rounded-md bg-transparent hover:bg-[var(--bg-hover)]/60 focus:bg-[var(--bg-hover)]/80 outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
                    />
                  )}

                  {prop.type === 'number' && (
                    <input
                      type="number"
                      value={typeof prop.value === 'number' ? prop.value : ''}
                      onChange={(e) =>
                        setPropValue(prop.id, e.target.value === '' ? null : Number(e.target.value))
                      }
                      placeholder="Vazio"
                      className="w-full px-2 py-1 rounded-md bg-transparent hover:bg-[var(--bg-hover)]/60 focus:bg-[var(--bg-hover)]/80 outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
                    />
                  )}

                  {prop.type === 'url' && (
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)]/60">
                      <input
                        type="url"
                        value={typeof prop.value === 'string' ? prop.value : ''}
                        onChange={(e) => setPropValue(prop.id, e.target.value)}
                        placeholder="https://..."
                        className="flex-1 bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 underline decoration-[var(--border-strong)]"
                      />
                      {typeof prop.value === 'string' && prop.value && (
                        <a
                          href={prop.value}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[var(--text-muted)] hover:text-[var(--accent)]"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  )}

                  {prop.type === 'date' && (
                    <input
                      type="date"
                      value={typeof prop.value === 'string' ? prop.value : ''}
                      onChange={(e) => setPropValue(prop.id, e.target.value)}
                      className="px-2 py-1 rounded-md bg-transparent hover:bg-[var(--bg-hover)]/60 outline-none text-[var(--text-primary)] cursor-pointer"
                    />
                  )}

                  {prop.type === 'checkbox' && (
                    <div className="px-2 py-1">
                      <input
                        type="checkbox"
                        checked={Boolean(prop.value)}
                        onChange={(e) => setPropValue(prop.id, e.target.checked)}
                        className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                      />
                    </div>
                  )}

                  {prop.type === 'select' && (() => {
                    const selectedOpt = (prop.options ?? []).find((o) => o.id === prop.value);
                    return (
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewOptionLabel('');
                            setOpenPickerId(isPickerOpen ? null : prop.id);
                          }}
                          className="w-full min-h-[30px] px-2 py-1 rounded-md text-left hover:bg-[var(--bg-hover)]/60 flex items-center cursor-pointer"
                        >
                          {selectedOpt ? (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[12.5px] font-medium ${
                                statusDot ? 'rounded-full' : 'rounded-[5px]'
                              }`}
                              style={{
                                background: `${selectedOpt.color}22`,
                                color: selectedOpt.color,
                              }}
                            >
                              {statusDot && (
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ background: selectedOpt.color }}
                                />
                              )}
                              {selectedOpt.label}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]/60">Vazio</span>
                          )}
                        </button>

                        {isPickerOpen && (
                          <div
                            className="absolute left-0 top-9 z-30 w-64 rounded-xl border p-2 space-y-1.5"
                            style={{
                              background: 'var(--toolbar-bg)',
                              borderColor: 'var(--toolbar-border)',
                              boxShadow: 'var(--shadow-float)',
                            }}
                          >
                            <div className="max-h-48 overflow-y-auto space-y-0.5">
                              {(prop.options ?? []).map((opt) => {
                                const active = prop.value === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      setPropValue(prop.id, active ? null : opt.id);
                                      setOpenPickerId(null);
                                    }}
                                    className="w-full flex items-center justify-between px-1.5 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                                  >
                                    <span
                                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[12px] font-medium ${
                                        statusDot ? 'rounded-full' : 'rounded-[5px]'
                                      }`}
                                      style={{
                                        background: `${opt.color}22`,
                                        color: opt.color,
                                      }}
                                    >
                                      {statusDot && (
                                        <span
                                          className="w-2 h-2 rounded-full"
                                          style={{ background: opt.color }}
                                        />
                                      )}
                                      {opt.label}
                                    </span>
                                    {active && <Check size={13} className="text-[var(--accent)]" />}
                                  </button>
                                );
                              })}
                            </div>

                            <div
                              className="pt-1.5 border-t flex items-center gap-1"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <input
                                type="text"
                                value={newOptionLabel}
                                onChange={(e) => setNewOptionLabel(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleCreateOption(prop);
                                  }
                                }}
                                placeholder="Nova opção..."
                                className="flex-1 px-2 py-1 text-[12px] rounded-md bg-[var(--bg-canvas)] border outline-none text-[var(--text-primary)]"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              />
                              <button
                                type="button"
                                onClick={() => handleCreateOption(prop)}
                                className="px-2 py-1 rounded-md text-[12px] font-medium text-white cursor-pointer"
                                style={{ background: 'var(--accent)' }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {prop.type === 'multi-select' && (() => {
                    const arr = Array.isArray(prop.value) ? (prop.value as string[]) : [];
                    const selectedOpts = (prop.options ?? []).filter((o) => arr.includes(o.id));
                    return (
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewOptionLabel('');
                            setOpenPickerId(isPickerOpen ? null : prop.id);
                          }}
                          className="w-full min-h-[30px] px-2 py-1 rounded-md text-left hover:bg-[var(--bg-hover)]/60 flex flex-wrap items-center gap-1 cursor-pointer"
                        >
                          {selectedOpts.length > 0 ? (
                            selectedOpts.map((opt) => (
                              <span
                                key={opt.id}
                                className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[12.5px] font-medium"
                                style={{ background: `${opt.color}22`, color: opt.color }}
                              >
                                {opt.label}
                              </span>
                            ))
                          ) : (
                            <span className="text-[var(--text-muted)]/60">Vazio</span>
                          )}
                        </button>

                        {isPickerOpen && (
                          <div
                            className="absolute left-0 top-9 z-30 w-64 rounded-xl border p-2 space-y-1.5"
                            style={{
                              background: 'var(--toolbar-bg)',
                              borderColor: 'var(--toolbar-border)',
                              boxShadow: 'var(--shadow-float)',
                            }}
                          >
                            <div className="max-h-48 overflow-y-auto space-y-0.5">
                              {(prop.options ?? []).map((opt) => {
                                const active = arr.includes(opt.id);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      const next = active
                                        ? arr.filter((id) => id !== opt.id)
                                        : [...arr, opt.id];
                                      setPropValue(prop.id, next);
                                    }}
                                    className="w-full flex items-center justify-between px-1.5 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                                  >
                                    <span
                                      className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[12px] font-medium"
                                      style={{ background: `${opt.color}22`, color: opt.color }}
                                    >
                                      {opt.label}
                                    </span>
                                    {active && <Check size={13} className="text-[var(--accent)]" />}
                                  </button>
                                );
                              })}
                            </div>

                            <div
                              className="pt-1.5 border-t flex items-center gap-1"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <input
                                type="text"
                                value={newOptionLabel}
                                onChange={(e) => setNewOptionLabel(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleCreateOption(prop);
                                  }
                                }}
                                placeholder="Nova opção..."
                                className="flex-1 px-2 py-1 text-[12px] rounded-md bg-[var(--bg-canvas)] border outline-none text-[var(--text-primary)]"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              />
                              <button
                                type="button"
                                onClick={() => handleCreateOption(prop)}
                                className="px-2 py-1 rounded-md text-[12px] font-medium text-white cursor-pointer"
                                style={{ background: 'var(--accent)' }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })}

          {/* System Last Edited row (only on notes, not Space templates) */}
          {!isTemplateMode && updatedAt && (
            <div className="flex items-center min-h-[32px] text-[13.5px]">
              <div className="w-36 sm:w-44 shrink-0 pr-2 py-1 flex items-center gap-2 text-[var(--text-secondary)]">
                <Clock size={14} className="text-[var(--text-muted)] shrink-0" />
                <span className="truncate">Última edição</span>
              </div>
              <div className="flex-1 px-2 py-1 text-[13px] text-[var(--text-primary)]">
                {formatTimestamp(updatedAt)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action Bar: + Adicionar propriedade | Herdar do pai | Salvar como padrão do espaço */}
      {!showAddForm ? (
        <div className="flex flex-wrap items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="inline-flex items-center gap-1.5 px-1.5 py-1 -ml-1.5 rounded-md text-[13px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
          >
            <Plus size={14} />
            <span>Adicionar propriedade</span>
          </button>

          {!isTemplateMode && onMoveToDatabase && availableDatabases.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDbPickerOpen((v) => !v);
                  setInheritMenuOpen(false);
                  setDbSearch('');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12.5px] font-medium transition-colors cursor-pointer"
                style={{
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
                title="Escolher um Banco de Dados para herdar todas as propriedades e mover a nota para o espaço dele"
              >
                <DbIcon size={13} />
                <span>Escolher Banco de Dados</span>
              </button>

              {dbPickerOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onMouseDown={() => setDbPickerOpen(false)}
                  />
                  <div
                    className="absolute left-0 top-9 z-30 w-72 p-2 rounded-xl border text-[12.5px] space-y-1.5"
                    style={{
                      background: 'var(--toolbar-bg)',
                      borderColor: 'var(--toolbar-border)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    <div className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Mover para Banco & Herdar Propriedades
                    </div>
                    {availableDatabases.length > 4 && (
                      <div
                        className="flex items-center gap-1.5 px-2 py-1 rounded-lg border"
                        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                      >
                        <Search size={12} className="text-[var(--text-muted)] shrink-0" />
                        <input
                          type="text"
                          value={dbSearch}
                          onChange={(e) => setDbSearch(e.target.value)}
                          placeholder="Buscar banco ou espaço..."
                          autoFocus
                          className="w-full bg-transparent outline-none text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                      </div>
                    )}
                    <div className="max-h-60 overflow-y-auto space-y-0.5">
                      {availableDatabases
                        .filter((db) => {
                          const q = dbSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            db.name.toLowerCase().includes(q) ||
                            (db.spaceName ?? '').toLowerCase().includes(q)
                          );
                        })
                        .map((db) => (
                          <button
                            key={db.id}
                            type="button"
                            onClick={() => {
                              setDbPickerOpen(false);
                              onMoveToDatabase(db.id);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 text-[13px]"
                                style={{
                                  background: db.color ? `${db.color}20` : 'var(--bg-subtle)',
                                  color: db.color || 'var(--text-primary)',
                                }}
                              >
                                {db.icon || <DbIcon size={13} />}
                              </span>
                              <div className="min-w-0">
                                <div className="font-medium text-[var(--text-primary)] truncate">
                                  {db.name}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] truncate">
                                  {db.spaceName ? `Espaço: ${db.spaceName}` : 'Workspace'}
                                </div>
                              </div>
                            </div>
                            <span
                              className="text-[10.5px] px-1.5 py-0.5 rounded-full shrink-0"
                              style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                            >
                              {db.fieldsCount} {db.fieldsCount === 1 ? 'campo' : 'campos'}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {totalMissingCount > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (availableSources.length === 1) {
                    inheritFromSources(availableSources);
                  } else {
                    setInheritMenuOpen((v) => !v);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[12.5px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <CornerDownRight size={13} style={{ color: 'var(--accent)' }} />
                <span>
                  Herdar do pai ({totalMissingCount})
                </span>
              </button>

              {inheritMenuOpen && availableSources.length > 1 && (
                <div
                  className="absolute left-0 top-9 z-30 w-64 p-1.5 rounded-xl border text-[12.5px] space-y-0.5"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => inheritFromSources(availableSources)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium cursor-pointer flex items-center justify-between"
                  >
                    <span>Herdar todas</span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {totalMissingCount}
                    </span>
                  </button>
                  <div className="h-px my-1" style={{ background: 'var(--border-subtle)' }} />
                  {availableSources.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => inheritFromSources([src])}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer flex items-center justify-between gap-2"
                    >
                      <span className="truncate">De "{src.label}"</span>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                        +{src.missing.length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {!isTemplateMode && onSaveAsSpaceDefault && properties.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onSaveAsSpaceDefault();
                setSavedDefaultFeedback(true);
                window.setTimeout(() => setSavedDefaultFeedback(false), 2000);
              }}
              title={
                spaceName
                  ? `Definir estas propriedades como padrão do espaço "${spaceName}"`
                  : 'Definir como padrão do espaço'
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {savedDefaultFeedback ? (
                <>
                  <Check size={12} className="text-emerald-500" />
                  <span className="text-emerald-500 font-medium">Padrão salvo!</span>
                </>
              ) : (
                <>
                  <Upload size={12} />
                  <span>Salvar como padrão{spaceName ? ` de ${spaceName}` : ''}</span>
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleAddProperty}
          className="mt-1 p-2.5 rounded-xl border flex flex-wrap items-center gap-2 max-w-lg"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Ex: Status, Prioridade, Banca, Data..."
            autoFocus
            className="flex-1 min-w-[150px] px-2.5 py-1 text-[13px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as DocPropertyType)}
            className="px-2 py-1 text-[12.5px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {PROP_TYPE_OPTIONS.map((o) => (
              <option key={o.type} value={o.type}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="px-3 py-1 rounded-md text-[12.5px] font-medium text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            Criar
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm(false)}
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
          >
            <X size={14} />
          </button>
        </form>
      )}
    </div>
  );
};
