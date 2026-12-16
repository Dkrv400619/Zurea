import React, { useState } from 'react';
import { Node, mergeAttributes, wrappingInputRule } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent, NodeViewProps } from '@tiptap/react';
import {
  AlertTriangle,
  BookOpen,
  Info,
  Lightbulb,
  Scale,
  ShieldAlert,
  Unlink2,
  Trash2,
} from 'lucide-react';

export type CalloutVariant = 'info' | 'tip' | 'warning' | 'danger' | 'note' | 'law';

export interface CalloutVariantMeta {
  id: CalloutVariant;
  label: string;
  defaultIcon: string;
  colorVar: string;
  bgVar: string;
  lucide: React.FC<{ size?: number; className?: string }>;
}

export const CALLOUT_VARIANTS: CalloutVariantMeta[] = [
  {
    id: 'info',
    label: 'Informação',
    defaultIcon: 'info',
    colorVar: 'var(--callout-info-border)',
    bgVar: 'var(--callout-info-bg)',
    lucide: Info,
  },
  {
    id: 'tip',
    label: 'Dica / Insight',
    defaultIcon: 'tip',
    colorVar: 'var(--callout-tip-border)',
    bgVar: 'var(--callout-tip-bg)',
    lucide: Lightbulb,
  },
  {
    id: 'warning',
    label: 'Atenção',
    defaultIcon: 'warning',
    colorVar: 'var(--callout-warning-border)',
    bgVar: 'var(--callout-warning-bg)',
    lucide: AlertTriangle,
  },
  {
    id: 'danger',
    label: 'Crítico / Alerta',
    defaultIcon: 'danger',
    colorVar: 'var(--callout-danger-border)',
    bgVar: 'var(--callout-danger-bg)',
    lucide: ShieldAlert,
  },
  {
    id: 'note',
    label: 'Resumo / Nota',
    defaultIcon: 'note',
    colorVar: 'var(--callout-note-border)',
    bgVar: 'var(--callout-note-bg)',
    lucide: BookOpen,
  },
  {
    id: 'law',
    label: 'Norma / Artigo',
    defaultIcon: 'law',
    colorVar: 'var(--callout-law-border)',
    bgVar: 'var(--callout-law-bg)',
    lucide: Scale,
  },
];

const QUICK_EMOJIS = ['💡', '📌', '⚠️', '🚨', '📖', '⚖️', '✅', '🧠'];

function normalizeVariant(raw: unknown): CalloutVariant {
  const s = String(raw || '').toLowerCase();
  if (s === 'info' || s === 'tip' || s === 'warning' || s === 'danger' || s === 'note' || s === 'law') {
    return s;
  }
  return 'info';
}

const CalloutNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}) => {
  const variant = normalizeVariant(node.attrs.variant);
  const icon = String(node.attrs.icon || variant);
  const title = String(node.attrs.title || '');
  const [pickerOpen, setPickerOpen] = useState(false);

  const meta = CALLOUT_VARIANTS.find((v) => v.id === variant) ?? CALLOUT_VARIANTS[0];
  const isLucideIcon = CALLOUT_VARIANTS.some((v) => v.id === icon);
  const LucideComp =
    (CALLOUT_VARIANTS.find((v) => v.id === icon) ?? meta).lucide;

  const unwrapCallout = () => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos == null) return;
    const tr = editor.state.tr;
    const current = tr.doc.nodeAt(pos);
    if (!current) return;
    tr.replaceWith(pos, pos + current.nodeSize, current.content);
    editor.view.dispatch(tr);
    editor.commands.focus();
  };

  return (
    <NodeViewWrapper
      className={`zurea-callout zurea-callout-${variant} group/callout relative my-3 rounded-xl px-3.5 py-3 transition-colors`}
      data-callout="true"
      data-variant={variant}
    >
      <div className="flex items-start gap-2.5">
        {/* Clickable Icon / Variant Switcher */}
        <div className="relative shrink-0 mt-0.5" contentEditable={false}>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setPickerOpen((o) => !o)}
            title={`Callout: ${meta.label} (clique para alterar variante ou ícone)`}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer zurea-callout-icon"
          >
            {isLucideIcon ? (
              <LucideComp size={16} />
            ) : (
              <span className="text-[16px] leading-none">{icon}</span>
            )}
          </button>

          {pickerOpen && (
            <div
              data-zurea-popover="open"
              className="absolute left-0 top-9 z-40 w-60 p-2.5 rounded-xl border space-y-2.5"
              style={{
                background: 'var(--toolbar-bg)',
                borderColor: 'var(--toolbar-border)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Variante do Callout
              </div>
              <div className="grid grid-cols-2 gap-1">
                {CALLOUT_VARIANTS.map((v) => {
                  const IconC = v.lucide;
                  const active = v.id === variant;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        updateAttributes({ variant: v.id, icon: v.id });
                        setPickerOpen(false);
                      }}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11.5px] text-left transition-colors cursor-pointer border ${
                        active ? 'font-semibold' : 'border-transparent hover:bg-[var(--bg-hover)]'
                      }`}
                      style={
                        active
                          ? {
                              background: v.bgVar,
                              borderColor: v.colorVar,
                              color: v.colorVar,
                            }
                          : { color: 'var(--text-primary)' }
                      }
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: v.colorVar }}
                      />
                      <span style={{ color: v.colorVar }} className="shrink-0 flex items-center">
                        <IconC size={13} />
                      </span>
                      <span className="truncate">{v.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t pt-2 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Ícone Emoji (opcional)
                </div>
                <div className="flex flex-wrap gap-1">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        updateAttributes({ icon: em });
                        setPickerOpen(false);
                      }}
                      className="w-7 h-7 rounded-md hover:bg-[var(--bg-hover)] flex items-center justify-center text-[15px] cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t pt-2 space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => updateAttributes({ title: e.target.value })}
                  placeholder="Título opcional do callout..."
                  className="w-full px-2 py-1 rounded-md border text-[12px] bg-transparent text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Callout Body */}
        <div className="flex-1 min-w-0">
          {title && (
            <div
              className="text-[13px] font-semibold mb-1 zurea-callout-title select-none"
              contentEditable={false}
            >
              {title}
            </div>
          )}
          <NodeViewContent className="zurea-callout-content outline-none" />
        </div>

        {/* Subtle Hover Actions: Unwrap (keep text) & Delete */}
        <div
          className="flex items-center gap-0.5 opacity-0 group-hover/callout:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
          contentEditable={false}
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={unwrapCallout}
            title="Remover container mantendo o texto"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Unlink2 size={13} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => deleteNode()}
            title="Excluir callout"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </NodeViewWrapper>
  );
};

export const CalloutNode = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: 'info',
        parseHTML: (el) => normalizeVariant(el.getAttribute('data-variant')),
        renderHTML: (attrs) => ({ 'data-variant': normalizeVariant(attrs.variant) }),
      },
      icon: {
        default: 'info',
        parseHTML: (el) => el.getAttribute('data-icon') || el.getAttribute('icon') || 'info',
        renderHTML: (attrs) => ({ 'data-icon': String(attrs.icon || 'info') }),
      },
      title: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-title') || '',
        renderHTML: (attrs) => (attrs.title ? { 'data-title': String(attrs.title) } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const variant = normalizeVariant(HTMLAttributes['data-variant']);
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-callout': 'true',
        class: `zurea-callout zurea-callout-${variant}`,
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },

  addInputRules() {
    return [
      // :::info , :::tip , :::warning , :::danger , :::note , :::law
      wrappingInputRule({
        find: /^:::(info|tip|warning|danger|note|law)\s$/,
        type: this.type,
        getAttributes: (match) => {
          const variant = normalizeVariant(match[1]);
          return { variant, icon: variant };
        },
      }),
      // >!  shorthand
      wrappingInputRule({
        find: /^>!\s$/,
        type: this.type,
        getAttributes: () => ({ variant: 'info', icon: 'info' }),
      }),
    ];
  },

  addKeyboardShortcuts() {
    return {
      // Backspace at the start of an empty callout converts it back to a normal paragraph
      Backspace: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parentOffset !== 0) return false;

        for (let depth = $from.depth; depth > 0; depth--) {
          if ($from.node(depth).type.name === this.name) {
            const calloutNode = $from.node(depth);
            if (calloutNode.textContent.trim().length === 0) {
              const pos = $from.before(depth);
              const tr = state.tr.replaceWith(
                pos,
                pos + calloutNode.nodeSize,
                state.schema.nodes.paragraph.create()
              );
              editor.view.dispatch(tr);
              return true;
            }
            break;
          }
        }
        return false;
      },

      // Enter on an empty trailing paragraph inside Callout exits the callout cleanly
      Enter: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        const parent = $from.parent;
        if (parent.type.name !== 'paragraph' || parent.content.size > 0) return false;

        for (let depth = $from.depth; depth > 0; depth--) {
          if ($from.node(depth).type.name === this.name) {
            const calloutNode = $from.node(depth);
            const indexInCallout = $from.index(depth);
            const isLastChild = indexInCallout === calloutNode.childCount - 1;
            if (isLastChild && calloutNode.childCount >= 2) {
              const calloutPos = $from.before(depth);
              const calloutEnd = calloutPos + calloutNode.nodeSize;
              const emptyParaPos = $from.before(depth + 1);
              const emptyParaEnd = emptyParaPos + parent.nodeSize;

              const tr = state.tr;
              tr.delete(emptyParaPos, emptyParaEnd);
              const insertPos = calloutEnd - parent.nodeSize;
              const para = state.schema.nodes.paragraph.create();
              tr.insert(insertPos, para);
              const resolved = tr.doc.resolve(insertPos + 1);
              tr.setSelection(
                (selection.constructor as typeof selection.constructor & { near: (pos: typeof resolved) => typeof selection }).near(resolved)
              );
              editor.view.dispatch(tr.scrollIntoView());
              return true;
            }
            break;
          }
        }
        return false;
      },
    };
  },
});
