import React, { useRef } from 'react';
import { InputRule, Node, mergeAttributes } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent, NodeViewProps } from '@tiptap/react';
import { ChevronRight, Trash2 } from 'lucide-react';

export const ToggleSummaryNode = Node.create({
  name: 'toggleSummary',
  content: 'inline*',
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-toggle-summary]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-toggle-summary': 'true',
        class: 'zurea-toggle-summary',
      }),
      0,
    ];
  },

  addKeyboardShortcuts() {
    return {
      // Pressing Enter inside toggleSummary opens the toggle and moves cursor to toggleContent
      Enter: ({ editor }) => {
        const { state } = editor;
        const { $from } = state.selection;
        if ($from.parent.type.name !== this.name) return false;

        for (let depth = $from.depth; depth > 0; depth--) {
          const ancestor = $from.node(depth);
          if (ancestor.type.name === 'toggleBlock') {
            const blockPos = $from.before(depth);
            const summaryNode = ancestor.child(0);
            const contentStartPos = blockPos + 1 + summaryNode.nodeSize + 1;
            const tr = state.tr;
            if (!ancestor.attrs.open) {
              tr.setNodeMarkup(blockPos, undefined, { ...ancestor.attrs, open: true });
            }
            const targetPos = Math.min(contentStartPos + 1, tr.doc.content.size);
            tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos)));
            editor.view.dispatch(tr.scrollIntoView());
            return true;
          }
        }
        return false;
      },
    };
  },
});

export const ToggleContentNode = Node.create({
  name: 'toggleContent',
  content: 'block+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-toggle-content]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-toggle-content': 'true',
        class: 'zurea-toggle-content',
      }),
      0,
    ];
  },
});

const ToggleBlockNodeView: React.FC<NodeViewProps> = ({
  node,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}) => {
  const isOpen = Boolean(node.attrs.open);
  const toggleLockRef = useRef<number>(0);

  const performToggle = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const now = Date.now();
    if (now - toggleLockRef.current < 260) return;
    toggleLockRef.current = now;

    const wasFocused = editor.isFocused;
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos === 'number') {
      const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        open: !isOpen,
      });
      editor.view.dispatch(tr);
    } else {
      updateAttributes({ open: !isOpen });
    }

    if (!wasFocused) {
      const dom = editor.view.dom as HTMLElement;
      dom.blur();
      window.requestAnimationFrame(() => dom.blur());
    }
  };

  return (
    <NodeViewWrapper
      className="zurea-toggle-block group/toggle relative my-2 rounded-lg"
      data-toggle-block="true"
      data-open={isOpen ? 'true' : 'false'}
    >
      <div className="relative flex items-start gap-1">
        <button
          type="button"
          tabIndex={-1}
          contentEditable={false}
          data-toggle-control="true"
          onTouchStart={performToggle}
          onMouseDown={performToggle}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          aria-expanded={isOpen}
          title={isOpen ? 'Recolher seção' : 'Expandir seção'}
          className="mt-0.5 md:mt-1 w-9 h-9 md:w-6 md:h-6 rounded-lg md:rounded-md flex items-center justify-center text-[var(--text-secondary)] md:text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer select-none touch-manipulation"
        >
          <ChevronRight
            className={`w-5 h-5 md:w-[15px] md:h-[15px] transition-transform duration-150 ${isOpen ? 'rotate-90' : 'rotate-0'}`}
          />
        </button>

        <NodeViewContent className="flex-1 min-w-0 zurea-toggle-inner" />

        <button
          type="button"
          tabIndex={-1}
          contentEditable={false}
          data-toggle-control="true"
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            deleteNode();
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            deleteNode();
          }}
          title="Excluir seção recolhível"
          className="mt-1 p-1 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover/toggle:opacity-100 focus:opacity-100 transition-opacity shrink-0 cursor-pointer"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </NodeViewWrapper>
  );
};

export const ToggleBlockNode = Node.create({
  name: 'toggleBlock',
  group: 'block',
  content: 'toggleSummary toggleContent',
  defining: true,

  addAttributes() {
    return {
      open: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-open') !== 'false',
        renderHTML: (attrs) => ({ 'data-open': attrs.open ? 'true' : 'false' }),
      },
    };
  },

  parseHTML() {
    return [
      // 1. Structured toggleBlock (native recursive parsing preserves lists, code, images & nested toggles)
      {
        tag: 'div[data-toggle-block]',
        getAttrs: (el) => {
          const dom = el as HTMLElement;
          if (!dom.querySelector(':scope > div[data-toggle-summary]')) return false;
          return {
            open: dom.getAttribute('data-open') !== 'false',
          };
        },
      },
      // 2. Legacy fallback: <div data-toggle-block data-title="...">...</div>
      {
        tag: 'div[data-toggle-block]',
        getAttrs: (el) => {
          const dom = el as HTMLElement;
          return {
            open: dom.getAttribute('data-open') !== 'false',
          };
        },
        getContent: (dom, schema) => {
          const el = dom as HTMLElement;
          const legacyTitle = el.getAttribute('data-title') || 'Seção recolhível';
          const summaryNode = schema.nodes.toggleSummary.create(
            null,
            legacyTitle ? schema.text(legacyTitle) : null
          );
          const text = el.textContent?.trim() || '';
          const contentNode = schema.nodes.toggleContent.create(null, [
            schema.nodes.paragraph.create(null, text ? schema.text(text) : null),
          ]);
          return schema.nodes.toggleBlock.create(null, [summaryNode, contentNode]).content;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-toggle-block': 'true',
        class: 'zurea-toggle-block',
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleBlockNodeView, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        return Boolean(target?.closest?.('[data-toggle-control="true"]'));
      },
    });
  },

  addInputRules() {
    return [
      // Typing ">> " at the start of a paragraph creates a Toggle block
      new InputRule({
        find: /^>>\s$/,
        handler: ({ state, range, chain }) => {
          const { $from } = state.selection;
          if ($from.parent.type.name !== 'paragraph') return;
          chain()
            .deleteRange(range)
            .insertContent({
              type: 'toggleBlock',
              attrs: { open: true },
              content: [
                { type: 'toggleSummary', content: [] },
                { type: 'toggleContent', content: [{ type: 'paragraph' }] },
              ],
            })
            .run();
        },
      }),
    ];
  },
});
