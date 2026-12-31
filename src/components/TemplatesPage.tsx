import React, { useState } from 'react';
import { LayoutTemplate, Plus, Pencil, Trash2, Play, X, Check } from 'lucide-react';
import { TemplateId, useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import { UserTemplate } from '../types/workspace';
import { RichTextEditor } from './RichTextEditor';

const SPACE_TEMPLATES: {
  id: TemplateId;
  icon: string;
  title: string;
  subtitle: string;
  tags: string[];
  color: string;
}[] = [
  {
    id: 'crm',
    icon: '💼',
    title: 'CRM & Vendas',
    subtitle:
      'Space completo com Empresas ↔ Negócios conectados por Relation, Pipeline Kanban, Fórmula de contagem e Formulário de captura de Leads.',
    tags: ['Relations', 'Kanban', 'Form View', 'Fórmulas'],
    color: '#3B82F6',
  },
  {
    id: 'product',
    icon: '🗺️',
    title: 'Product Roadmap',
    subtitle:
      'Priorize features usando fórmula automática (Impacto / Esforço = Score), acompanhe no Roadmap Board e organize em tabela.',
    tags: ['Fórmula Score', 'Board', 'Table'],
    color: '#8B5CF6',
  },
  {
    id: 'study',
    icon: '🎓',
    title: 'Study Hub',
    subtitle:
      'Organize tópicos de estudo com datas de revisão no Calendário e contagem regressiva automática via fórmula daysUntil.',
    tags: ['Calendar View', 'Fórmula daysUntil'],
    color: '#10B981',
  },
  {
    id: 'second-brain',
    icon: '🧠',
    title: 'Second Brain (Zettelkasten)',
    subtitle:
      'Mapa de Conteúdo (MOC) estilo Obsidian + Whiteboard de Mapa Mental pronto para conectar ideias com [[Wiki-links]] e Grafo.',
    tags: ['Whiteboard', '[[Wiki-links]]', 'Grafo'],
    color: '#EC4899',
  },
];

export const TemplatesPage: React.FC = () => {
  const {
    state,
    installTemplate,
    createUserTemplate,
    updateUserTemplate,
    deleteUserTemplate,
    applyUserTemplate,
  } = useWorkspace();
  const { showConfirm } = useDialog();

  const [editing, setEditing] = useState<{
    id: string | null; // null => creating new
    icon: string;
    name: string;
    description: string;
    content: string;
  } | null>(null);

  if (!state) return null;

  const customTemplates: UserTemplate[] = state.customTemplates ?? [];

  const startNew = () => {
    setEditing({
      id: null,
      icon: '📝',
      name: 'Resumo de Estudo / Lei Seca',
      description: 'Modelo pronto com pontos-chave, questões erradas e revisão.',
      content:
        '<h2>📌 Pontos-Chave</h2><ul><li><p>Artigo principal...</p></li></ul><h2>⚠️ Pegadinhas de Banca</h2><div data-callout="true" class="zurea-callout"><p>Atenção às exceções da lei!</p></div><h2>✅ Checklist de Revisão</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Resolver 30 questões Cebraspe</p></div></li></ul>',
    });
  };

  const startEdit = (tpl: UserTemplate) => {
    setEditing({
      id: tpl.id,
      icon: tpl.icon,
      name: tpl.name,
      description: tpl.description,
      content: tpl.content,
    });
  };

  const saveEditing = () => {
    if (!editing || !editing.name.trim()) return;
    if (editing.id) {
      updateUserTemplate(editing.id, {
        icon: editing.icon || '📄',
        name: editing.name.trim(),
        description: editing.description.trim(),
        content: editing.content,
      });
    } else {
      createUserTemplate({
        icon: editing.icon || '📄',
        name: editing.name.trim(),
        description: editing.description.trim(),
        content: editing.content,
      });
    }
    setEditing(null);
  };

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)] safe-area-x py-6 md:py-8 pb-24 md:pb-10">
      <div className="max-w-[var(--ds-container-page)] mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <LayoutTemplate size={22} style={{ color: 'var(--accent)' }} className="shrink-0 mt-1" />
            <div className="min-w-0">
              <h1 className="ds-h1 text-[var(--text-primary)]">
                Modelos
              </h1>
              <p className="text-[0.875rem] text-[var(--text-secondary)] mt-0.5">
                Crie seus próprios modelos de nota ou instale espaços prontos com 1 toque.
              </p>
            </div>
          </div>

          {!editing && (
            <button
              type="button"
              onClick={startNew}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-[var(--ds-radius-control)] text-[0.9375rem] font-semibold cursor-pointer shrink-0"
              style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
            >
              <Plus size={18} />
              Criar modelo
            </button>
          )}
        </div>

        {/* Create / Edit Custom Template Form */}
        {editing && (
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {editing.id ? 'Editar Template' : 'Novo Template Personalizado'}
              </h2>
              <button
                onClick={() => setEditing(null)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
              <input
                type="text"
                value={editing.icon}
                onChange={(e) => setEditing({ ...editing, icon: e.target.value })}
                placeholder="📝"
                className="px-3 py-2 text-center text-lg rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Nome do template..."
                className="sm:col-span-5 px-3 py-2 text-[14px] font-medium rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <input
              type="text"
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Descrição curta (ex: Modelo para revisão de questões da PRF/PF)"
              className="w-full px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            />

            <div
              className="p-4 rounded-xl border bg-[var(--bg-canvas)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Conteúdo do Template (use /, títulos personalizados, checklists, callouts...)
              </div>
              <RichTextEditor
                docKey={editing.id ?? 'new-template'}
                content={editing.content}
                onChange={(content) => setEditing((prev) => (prev ? { ...prev, content } : prev))}
                placeholder="Monte a estrutura do seu template..."
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Cancelar
              </button>
              <button
                onClick={saveEditing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Check size={14} />
                Salvar Template
              </button>
            </div>
          </div>
        )}

        {/* User's Custom Templates */}
        <section className="space-y-3">
          <h2 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Meus modelos ({customTemplates.length})
          </h2>

          {customTemplates.length === 0 ? (
            <div
              className="p-6 rounded-[var(--ds-radius-card)] border border-dashed text-center space-y-3"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <p className="text-[0.875rem] text-[var(--text-secondary)]">
                Você ainda não criou nenhum modelo personalizado.
              </p>
              <button
                type="button"
                onClick={startNew}
                className="min-h-[48px] inline-flex items-center gap-2 px-4 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer"
                style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
              >
                <Plus size={16} /> Criar primeiro modelo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-5 rounded-2xl border flex flex-col gap-3"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-2xl">{tpl.icon || '📄'}</span>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-[15px] text-[var(--text-primary)] truncate">
                          {tpl.name}
                        </h3>
                        {tpl.description && (
                          <p className="text-[12.5px] text-[var(--text-secondary)] line-clamp-2">
                            {tpl.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => startEdit(tpl)}
                        title="Editar template"
                        className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={async () => {
                          const ok = await showConfirm({
                            title: 'Excluir Template',
                            message: `Deseja excluir o template "${tpl.name}"?`,
                            confirmLabel: 'Excluir',
                            danger: true,
                          });
                          if (ok) deleteUserTemplate(tpl.id);
                        }}
                        title="Excluir template"
                        className="p-1.5 rounded-md hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={() => applyUserTemplate(tpl.id, state.spaces[0]?.id ?? null)}
                    className="mt-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Play size={13} />
                    Usar Template (Criar Documento)
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Built-in Space Templates */}
        <section className="space-y-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Modelos de Espaço Prontos
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SPACE_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl border overflow-hidden flex flex-col"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="h-2 w-full" style={{ background: tpl.color }} />
                <div className="p-5 flex-1 flex flex-col gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">{tpl.icon}</span>
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">{tpl.title}</h3>
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed flex-1">
                    {tpl.subtitle}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {tpl.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <button
                    onClick={() => installTemplate(tpl.id)}
                    className="mt-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Plus size={14} />
                    Instalar Espaço
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
