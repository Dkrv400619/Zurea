import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent, NodeViewProps } from '@tiptap/react';
import React from 'react';
import { ChevronDown, ChevronRight, Download, Eye, FileText, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import { isSafeEmbedUrl } from '../../core/security/sanitize';
import { deleteAttachmentBlob, getOrFetchAttachmentBlob } from '../../store/attachmentsDb';
import { summarizePdfBlobWithAi } from '../../core/ai/multimodalService';
import { richAiMarkdownToHtml } from '../../core/ai/aiService';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fontSize: {
      setFontSize: (size: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
    textAlign: {
      setTextAlign: (alignment: 'left' | 'center' | 'right' | 'justify') => ReturnType;
      unsetTextAlign: () => ReturnType;
    };
  }
}

export const TextAlignExtension = Extension.create({
  name: 'textAlign',

  addOptions() {
    return {
      types: ['heading', 'paragraph'],
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => {
              const val = element.style.textAlign;
              if (val === 'left' || val === 'center' || val === 'right' || val === 'justify') {
                return val;
              }
              return null;
            },
            renderHTML: (attributes) => {
              if (!attributes.textAlign) return {};
              return { style: `text-align: ${attributes.textAlign}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextAlign:
        (alignment) =>
        ({ commands }) => {
          return this.options.types
            .map((type: string) => commands.updateAttributes(type, { textAlign: alignment }))
            .some(Boolean);
        },
      unsetTextAlign:
        () =>
        ({ commands }) => {
          return this.options.types
            .map((type: string) => commands.resetAttributes(type, 'textAlign'))
            .some(Boolean);
        },
    };
  },
});

export const FontSizeExtension = Extension.create({
  name: 'fontSize',

  addOptions() {
    return {
      types: ['textStyle'],
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize || null,
            renderHTML: (attributes) => {
              if (!attributes.fontSize) return {};
              return { style: `font-size: ${attributes.fontSize}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setFontSize:
        (fontSize: string) =>
        ({ chain }) => {
          return chain().setMark('textStyle', { fontSize }).run();
        },
      unsetFontSize:
        () =>
        ({ chain }) => {
          return chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run();
        },
    };
  },
});

export const CalloutNode = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      icon: { default: '💡' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-callout': 'true',
        class: 'zurea-callout',
      }),
      0,
    ];
  },
});

export const ColumnNode = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-column]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-column': 'true',
        class: 'zurea-column',
      }),
      0,
    ];
  },
});

export const ColumnsNode = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,4}',
  defining: true,

  addAttributes() {
    return {
      count: {
        default: 2,
        parseHTML: (el) => Number(el.getAttribute('data-columns')) || 2,
        renderHTML: (attrs) => ({ 'data-columns': String(attrs.count) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-columns]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const count = HTMLAttributes['data-columns'] || '2';
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: `zurea-columns zurea-cols-${count}`,
      }),
      0,
    ];
  },
});

export const BlockEquationNode = Node.create({
  name: 'blockEquation',
  group: 'block',
  content: 'inline*',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-equation="block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-equation': 'block',
        class: 'zurea-equation-block',
      }),
      0,
    ];
  },
});

export function normalizeEmbedUrl(provider: string, rawUrl: string): string {
  const url = rawUrl.trim();
  if (!url) return '';

  if (provider === 'youtube' || url.includes('youtube.com/watch') || url.includes('youtu.be/')) {
    const watchMatch = url.match(/[?&]v=([^&]+)/);
    const shortMatch = url.match(/youtu\.be\/([^?&]+)/);
    const id = watchMatch?.[1] || shortMatch?.[1];
    if (id) return `https://www.youtube.com/embed/${id}`;
  }

  if (provider === 'loom' && url.includes('loom.com/share/')) {
    return url.replace('loom.com/share/', 'loom.com/embed/');
  }

  if (provider === 'figma' && url.includes('figma.com/') && !url.includes('figma.com/embed')) {
    return `https://www.figma.com/embed?embed_host=zurea&url=${encodeURIComponent(url)}`;
  }

  if (provider === 'gdrive' && url.includes('drive.google.com/file/d/')) {
    return url.replace(/\/view(\?.*)?$/, '/preview');
  }

  if (provider === 'gmap' && !url.includes('output=embed') && !url.includes('/maps/embed')) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(url)}&output=embed`;
  }

  return url;
}

export const EmbedNode = Node.create({
  name: 'embed',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      src: { default: '' },
      provider: { default: 'Embed' },
      height: { default: 360 },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-embed]',
        getAttrs: (el) => ({
          src: (el as HTMLElement).getAttribute('data-src') || '',
          provider: (el as HTMLElement).getAttribute('data-provider') || 'Embed',
          height: Number((el as HTMLElement).getAttribute('data-height')) || 360,
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const rawSrc = String(HTMLAttributes.src || '');
    const src = isSafeEmbedUrl(rawSrc) ? rawSrc : '';
    const provider = HTMLAttributes.provider || 'Embed';
    const height = HTMLAttributes.height || 360;
    return [
      'div',
      mergeAttributes({
        'data-embed': 'true',
        'data-src': src,
        'data-provider': provider,
        'data-height': String(height),
        class: 'zurea-embed',
      }),
      [
        'div',
        { class: 'zurea-embed-header' },
        src ? `${provider} — ${src}` : `${provider} — URL bloqueada por política de segurança (apenas HTTPS)`,
      ],
      src
        ? [
            'iframe',
            {
              src,
              style: `width:100%;height:${height}px;border:0;border-radius:0 0 10px 10px;`,
              allowfullscreen: 'true',
              loading: 'lazy',
              referrerpolicy: 'no-referrer',
              sandbox: 'allow-scripts allow-same-origin allow-popups allow-presentation',
            },
          ]
        : ['div', { class: 'p-4 text-xs text-red-500' }, 'Embed bloqueado: apenas URLs HTTPS confiáveis são permitidas.'],
    ];
  },
});

const ToggleNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, deleteNode }) => {
  const isOpen = Boolean(node.attrs.open);
  const title = String(node.attrs.title ?? 'Bloco expansível');

  return React.createElement(
    NodeViewWrapper,
    { className: 'zurea-toggle-block my-2.5 rounded-xl border', style: { borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' } },
    React.createElement(
      'div',
      {
        className: 'flex items-center gap-2 px-3 py-2 select-none',
        contentEditable: false,
      },
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: () => updateAttributes({ open: !isOpen }),
          className: 'p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer',
          title: isOpen ? 'Recolher bloco' : 'Expandir bloco',
        },
        isOpen ? React.createElement(ChevronDown, { size: 15 }) : React.createElement(ChevronRight, { size: 15 })
      ),
      React.createElement('input', {
        type: 'text',
        value: title,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => updateAttributes({ title: e.target.value }),
        placeholder: 'Título do bloco expansível...',
        className: 'flex-1 min-w-0 bg-transparent outline-none font-semibold text-[13.5px] text-[var(--text-primary)]',
      }),
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: () => deleteNode(),
          title: 'Apagar bloco expansível',
          className: 'p-1 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer',
        },
        React.createElement(Trash2, { size: 13 })
      )
    ),
    isOpen
      ? React.createElement(
          'div',
          {
            className: 'px-4 pb-3 pt-1 border-t',
            style: { borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)', borderRadius: '0 0 11px 11px' },
          },
          React.createElement(NodeViewContent, { className: 'outline-none' })
        )
      : null
  );
};

export const ToggleBlockNode = Node.create({
  name: 'toggleBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      title: { default: 'Bloco expansível' },
      open: { default: true },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-toggle-block]',
        getAttrs: (el) => ({
          title: (el as HTMLElement).getAttribute('data-title') || 'Bloco expansível',
          open: (el as HTMLElement).getAttribute('data-open') !== 'false',
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes({
        'data-toggle-block': 'true',
        'data-title': HTMLAttributes.title || 'Bloco expansível',
        'data-open': String(HTMLAttributes.open ?? true),
        class: 'zurea-toggle-block',
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleNodeView);
  },
});

const collapsibleHeadingKey = new PluginKey('collapsibleHeading');

export const CollapsibleHeadingExtension = Extension.create({
  name: 'collapsibleHeading',

  addGlobalAttributes() {
    return [
      {
        types: ['heading'],
        attributes: {
          collapsed: {
            default: false,
            parseHTML: (el) => el.getAttribute('data-collapsed') === 'true',
            renderHTML: (attrs) => (attrs.collapsed ? { 'data-collapsed': 'true' } : {}),
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    let touchState: {
      headingPos: number;
      startX: number;
      startY: number;
      moved: boolean;
      longPressed: boolean;
      timer: number | null;
    } | null = null;

    const isMobileTouchEnv = () =>
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches);

    const clearTouchTimer = () => {
      if (touchState?.timer != null) {
        window.clearTimeout(touchState.timer);
        touchState.timer = null;
      }
    };

    const resolveHeadingPosFromEl = (
      view: import('@tiptap/pm/view').EditorView,
      headingEl: HTMLElement
    ): number | null => {
      try {
        const innerPos = view.posAtDOM(headingEl, 0);
        const $pos = view.state.doc.resolve(innerPos);
        for (let depth = $pos.depth; depth >= 1; depth--) {
          if ($pos.node(depth).type.name === 'heading') {
            return $pos.before(depth);
          }
        }
        const direct = view.state.doc.nodeAt(innerPos);
        if (direct?.type.name === 'heading') return innerPos;
      } catch {
        // ignore invalid DOM position
      }
      return null;
    };

    return [
      new Plugin({
        key: collapsibleHeadingKey,
        props: {
          handleDOMEvents: {
            touchstart(view, event) {
              if (!isMobileTouchEnv() || event.touches.length !== 1) return false;
              const target = event.target as HTMLElement | null;
              if (!target || target.closest('.zurea-heading-toggle-btn')) return false;

              const headingEl = target.closest('h1, h2, h3, h4') as HTMLElement | null;
              if (!headingEl || !view.dom.contains(headingEl)) return false;

              const headingPos = resolveHeadingPosFromEl(view, headingEl);
              if (headingPos === null) return false;

              // If the user is already editing inside this exact heading, let normal taps move the cursor
              if (view.hasFocus()) {
                const { $from } = view.state.selection;
                for (let d = $from.depth; d >= 1; d--) {
                  if ($from.node(d).type.name === 'heading' && $from.before(d) === headingPos) {
                    return false;
                  }
                }
              }

              clearTouchTimer();
              const touch = event.touches[0];
              const startX = touch.clientX;
              const startY = touch.clientY;

              const stateObj = {
                headingPos,
                startX,
                startY,
                moved: false,
                longPressed: false,
                timer: null as number | null,
              };

              stateObj.timer = window.setTimeout(() => {
                if (!touchState || touchState !== stateObj || stateObj.moved) return;
                stateObj.longPressed = true;
                stateObj.timer = null;
                if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                  navigator.vibrate(14);
                }
                const coordsPos = view.posAtCoords({ left: startX, top: startY });
                const curNode = view.state.doc.nodeAt(headingPos);
                if (!curNode || curNode.type.name !== 'heading') return;
                const fallbackEnd = headingPos + Math.max(1, curNode.nodeSize - 1);
                const targetPos = coordsPos?.pos ?? fallbackEnd;
                const safePos = Math.max(headingPos + 1, Math.min(targetPos, fallbackEnd));
                const tr = view.state.tr.setSelection(
                  TextSelection.near(view.state.doc.resolve(safePos))
                );
                view.dispatch(tr);
                view.focus();
              }, 420);

              touchState = stateObj;
              return false;
            },
            touchmove(_view, event) {
              if (!touchState || event.touches.length !== 1) return false;
              const touch = event.touches[0];
              const dx = touch.clientX - touchState.startX;
              const dy = touch.clientY - touchState.startY;
              if (Math.hypot(dx, dy) > 10) {
                touchState.moved = true;
                clearTouchTimer();
              }
              return false;
            },
            touchend(view, event) {
              if (!touchState) return false;
              const cur = touchState;
              clearTouchTimer();
              touchState = null;

              if (cur.moved || cur.longPressed) return false;

              // Short tap on heading on mobile: expand/collapse without opening keyboard
              event.preventDefault();
              event.stopPropagation();
              const curNode = view.state.doc.nodeAt(cur.headingPos);
              if (curNode && curNode.type.name === 'heading') {
                const tr = view.state.tr.setNodeMarkup(cur.headingPos, undefined, {
                  ...curNode.attrs,
                  collapsed: !curNode.attrs.collapsed,
                });
                view.dispatch(tr);
              }
              const dom = view.dom as HTMLElement;
              dom.blur();
              window.requestAnimationFrame(() => dom.blur());
              return true;
            },
            touchcancel() {
              clearTouchTimer();
              touchState = null;
              return false;
            },
          },
          decorations(state) {
            const decorations: Decoration[] = [];
            let foldedLevel: number | null = null;
            let pos = 0;

            state.doc.forEach((node) => {
              const nodeStart = pos;
              const nodeEnd = pos + node.nodeSize;

              if (node.type.name === 'heading') {
                const level = Number(node.attrs.level || 1);
                if (foldedLevel !== null && level <= foldedLevel) {
                  foldedLevel = null;
                }

                if (foldedLevel !== null) {
                  decorations.push(
                    Decoration.node(nodeStart, nodeEnd, { class: 'zurea-folded-hidden' })
                  );
                } else {
                  const isCollapsed = Boolean(node.attrs.collapsed);
                  decorations.push(
                    Decoration.node(nodeStart, nodeEnd, {
                      class: isCollapsed ? 'zurea-heading-collapsed' : 'zurea-heading-expanded',
                    })
                  );
                  decorations.push(
                    Decoration.widget(
                      nodeStart + 1,
                      (view) => {
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.tabIndex = -1;
                        btn.className = `zurea-heading-toggle-btn ${isCollapsed ? 'is-collapsed' : ''}`;
                        btn.contentEditable = 'false';
                        btn.setAttribute('data-toggle-control', 'true');
                        btn.title = isCollapsed ? 'Expandir seção' : 'Recolher seção';
                        btn.setAttribute('aria-label', isCollapsed ? 'Expandir seção' : 'Recolher seção');
                        btn.textContent = isCollapsed ? '▸' : '▾';
                        let lastToggleTs = 0;
                        const handleToggle = (e: Event) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const now = Date.now();
                          if (now - lastToggleTs < 260) return;
                          lastToggleTs = now;
                          const wasFocused = view.hasFocus();
                          const curNode = view.state.doc.nodeAt(nodeStart);
                          if (!curNode || curNode.type.name !== 'heading') return;
                          const tr = view.state.tr.setNodeMarkup(nodeStart, undefined, {
                            ...curNode.attrs,
                            collapsed: !curNode.attrs.collapsed,
                          });
                          view.dispatch(tr);
                          if (!wasFocused) {
                            (view.dom as HTMLElement).blur();
                            window.requestAnimationFrame(() => (view.dom as HTMLElement).blur());
                          }
                        };
                        btn.addEventListener('touchstart', handleToggle, { passive: false });
                        btn.addEventListener('mousedown', handleToggle);
                        btn.addEventListener('click', (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        });
                        return btn;
                      },
                      { side: -1, key: `h-toggle-${nodeStart}-${isCollapsed}` }
                    )
                  );

                  if (isCollapsed) {
                    foldedLevel = level;
                  }
                }
              } else if (foldedLevel !== null) {
                decorations.push(
                  Decoration.node(nodeStart, nodeEnd, { class: 'zurea-folded-hidden' })
                );
              }

              pos = nodeEnd;
            });

            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});

export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-id'),
        renderHTML: (attrs) => (attrs.commentId ? { 'data-comment-id': attrs.commentId } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { class: 'zurea-comment-mark' }),
      0,
    ];
  },
});

const AttachmentNodeView: React.FC<NodeViewProps> = ({ node, editor, getPos, deleteNode }) => {
  const attachId = String(node.attrs.attachId || '');
  const fileName = String(node.attrs.fileName || 'arquivo.pdf');
  const mimeType = String(node.attrs.mimeType || 'application/pdf');
  const sizeBytes = Number(node.attrs.sizeBytes || 0);
  const sha256 = String(node.attrs.sha256 || '');

  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isSummarizingPdf, setIsSummarizingPdf] = React.useState<boolean>(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const isPdf = mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf');
  const isImage = mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif)$/i.test(fileName);
  const isAudio = mimeType.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/i.test(fileName);
  const isVideo = mimeType.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(fileName);

  const openPreview = async () => {
    setErrorMsg(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      return;
    }
    setIsLoading(true);
    try {
      const stored = await getOrFetchAttachmentBlob(attachId, { name: fileName, mimeType });
      if (!stored || !stored.blob) {
        setErrorMsg('Arquivo indisponível localmente ou no servidor. Verifique sua conexão.');
        return;
      }
      setPreviewUrl(URL.createObjectURL(stored.blob));
    } finally {
      setIsLoading(false);
    }
  };

  const downloadFile = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const stored = await getOrFetchAttachmentBlob(attachId, { name: fileName, mimeType });
      if (!stored || !stored.blob) {
        setErrorMsg('Arquivo indisponível localmente ou no servidor.');
        return;
      }
      const url = URL.createObjectURL(stored.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setIsLoading(false);
    }
  };

  const summarizePdf = async () => {
    if (!attachId || isSummarizingPdf || !isPdf) return;
    setIsSummarizingPdf(true);
    setErrorMsg(null);
    try {
      const rec = await getOrFetchAttachmentBlob(attachId);
      if (!rec?.blob) {
        setErrorMsg('Arquivo PDF não encontrado no cache local/servidor.');
        return;
      }
      const md = await summarizePdfBlobWithAi(rec.blob, fileName);
      const html = richAiMarkdownToHtml(md);
      const pos = typeof getPos === 'function' ? getPos() : undefined;
      if (typeof pos === 'number' && editor.isEditable) {
        const insertAt = Math.min(pos + node.nodeSize, editor.state.doc.content.size);
        editor.chain().focus().insertContentAt(insertAt, `${html}<p></p>`).run();
      } else if (editor.isEditable) {
        editor.chain().focus().insertContent(html).run();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao fichar PDF com IA.');
    } finally {
      setIsSummarizingPdf(false);
    }
  };

  const kb = Math.max(1, Math.round(sizeBytes / 1024));

  return React.createElement(
    NodeViewWrapper,
    {
      className: 'zurea-attachment-card my-2.5 rounded-xl border overflow-hidden select-none',
      style: { borderColor: 'var(--border-strong)', background: 'var(--bg-subtle)' },
      contentEditable: false,
    },
    React.createElement(
      'div',
      { className: 'px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2' },
      React.createElement(
        'div',
        { className: 'flex items-center gap-2.5 min-w-0 flex-1' },
        React.createElement(
          'span',
          {
            className: 'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
            style: { background: 'var(--accent-soft)', color: 'var(--accent)' },
          },
          React.createElement(FileText, { size: 16 })
        ),
        React.createElement(
          'div',
          { className: 'min-w-0' },
          React.createElement(
            'div',
            { className: 'text-[13px] font-semibold text-[var(--text-primary)] truncate' },
            fileName
          ),
          React.createElement(
            'div',
            { className: 'text-[10.5px] font-mono text-[var(--text-muted)] truncate' },
            `${kb} KB${sha256 ? ` · SHA-256: ${sha256.slice(0, 16)}…` : ''}`
          )
        )
      ),
      React.createElement(
        'div',
        { className: 'flex items-center gap-1.5 shrink-0' },
        (isPdf || isImage || isAudio || isVideo) &&
          React.createElement(
            'button',
            {
              type: 'button',
              onClick: openPreview,
              disabled: isLoading,
              className: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold text-white cursor-pointer disabled:opacity-60',
              style: { background: 'var(--accent)' },
            },
            isLoading
              ? React.createElement(Loader2, { size: 12, className: 'animate-spin' })
              : previewUrl
                ? React.createElement(X, { size: 12 })
                : React.createElement(Eye, { size: 12 }),
            isLoading ? 'Carregando…' : previewUrl ? 'Fechar' : 'Visualizar'
          ),
        isPdf &&
          editor.isEditable &&
          React.createElement(
            'button',
            {
              type: 'button',
              onClick: summarizePdf,
              disabled: isSummarizingPdf || isLoading,
              title: 'Gerar fichamento estruturado deste PDF usando Gemini multimodal',
              className: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-60',
              style: {
                borderColor: 'var(--accent)',
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
              },
            },
            isSummarizingPdf
              ? React.createElement(Loader2, { size: 12, className: 'animate-spin' })
              : React.createElement(Sparkles, { size: 12 }),
            isSummarizingPdf ? 'Fichando…' : 'Fichar PDF'
          ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: downloadFile,
            disabled: isLoading,
            className: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-60',
            style: { borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' },
          },
          React.createElement(Download, { size: 12 }),
          'Baixar'
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => {
              deleteAttachmentBlob(attachId).catch(() => {});
              deleteNode();
            },
            title: 'Remover anexo',
            className: 'p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer',
          },
          React.createElement(Trash2, { size: 13 })
        )
      )
    ),
    errorMsg &&
      React.createElement(
        'div',
        { className: 'px-3.5 pb-2 text-[11.5px] text-amber-600 dark:text-amber-400' },
        errorMsg
      ),
    previewUrl &&
      React.createElement(
        'div',
        { className: 'p-2.5 border-t bg-[var(--bg-canvas)]', style: { borderColor: 'var(--border-subtle)' } },
        isPdf
          ? React.createElement('iframe', {
              src: previewUrl,
              title: fileName,
              className: 'w-full h-[460px] rounded-lg border bg-white',
              style: { borderColor: 'var(--border-subtle)' },
            })
          : isImage
            ? React.createElement('img', {
                src: previewUrl,
                alt: fileName,
                className: 'max-w-full max-h-[460px] rounded-lg mx-auto object-contain',
              })
            : isAudio
            ? React.createElement('audio', { controls: true, src: previewUrl, className: 'w-full' })
            : isVideo
              ? React.createElement('video', { controls: true, src: previewUrl, className: 'w-full max-h-[420px] rounded-lg' })
              : null
      )
  );
};

export const AttachmentNode = Node.create({
  name: 'attachment',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      attachId: { default: '' },
      fileName: { default: 'arquivo.pdf' },
      mimeType: { default: 'application/pdf' },
      sizeBytes: { default: 0 },
      sha256: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-attachment]',
        getAttrs: (el) => ({
          attachId: (el as HTMLElement).getAttribute('data-attach-id') || '',
          fileName: (el as HTMLElement).getAttribute('data-file-name') || 'arquivo.pdf',
          mimeType: (el as HTMLElement).getAttribute('data-mime-type') || 'application/pdf',
          sizeBytes: Number((el as HTMLElement).getAttribute('data-size-bytes')) || 0,
          sha256: (el as HTMLElement).getAttribute('data-sha256') || '',
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes({
        'data-attachment': 'true',
        'data-attach-id': HTMLAttributes.attachId || '',
        'data-file-name': HTMLAttributes.fileName || 'arquivo.pdf',
        'data-mime-type': HTMLAttributes.mimeType || 'application/pdf',
        'data-size-bytes': String(HTMLAttributes.sizeBytes || 0),
        'data-sha256': HTMLAttributes.sha256 || '',
        class: 'zurea-attachment-card',
      }),
      `📎 ${HTMLAttributes.fileName || 'arquivo'}`,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AttachmentNodeView);
  },
});
