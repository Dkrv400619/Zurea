import React, { useEffect, useRef, useState } from 'react';
import { Editor } from '@tiptap/react';
import {
  ArrowDown,
  ArrowUp,
  Bold,
  CheckSquare,
  ChevronRight,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  KeyboardOff,
  Link2,
  List,
  MessageSquareQuote,
  Paperclip,
  Plus,
  Redo2,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { hideVirtualKeyboard, useVirtualKeyboard } from '../../hooks/useVirtualKeyboard';

const QUICK_HIGHLIGHTS = [
  { id: 'hl-yellow', name: 'Amarelo', color: 'var(--hl-yellow)' },
  { id: 'hl-green', name: 'Verde', color: 'var(--hl-green)' },
  { id: 'hl-blue', name: 'Azul', color: 'var(--hl-blue)' },
  { id: 'hl-pink', name: 'Rosa', color: 'var(--hl-pink)' },
  { id: 'hl-purple', name: 'Roxo', color: 'var(--hl-purple)' },
  { id: 'hl-orange', name: 'Laranja', color: 'var(--hl-orange)' },
];

interface MobileEditorToolbarProps {
  editor: Editor | null;
  onTriggerSlashSheet: () => void;
  onOpenBlockActions?: () => void;
  onMoveBlockUp?: () => void;
  onMoveBlockDown?: () => void;
  onTriggerWikiLink: () => void;
  onTriggerImage: () => void;
  onTriggerAttachment: () => void;
  onDismissKeyboard?: () => void;
}

export const MobileEditorToolbar: React.FC<MobileEditorToolbarProps> = ({
  editor,
  onTriggerSlashSheet,
  onOpenBlockActions,
  onMoveBlockUp,
  onMoveBlockDown,
  onTriggerWikiLink,
  onTriggerImage,
  onTriggerAttachment,
  onDismissKeyboard,
}) => {
  const { isMobile, keyboardHeight } = useVirtualKeyboard();
  const [isFocused, setIsFocused] = useState(false);
  const [highlightPaletteOpen, setHighlightPaletteOpen] = useState(false);
  const [, setTick] = useState(0);
  const blurTimerRef = useRef<number | null>(null);

  // Track TipTap focus / selection changes
  useEffect(() => {
    if (!editor) return;
    const onFocus = () => {
      if (blurTimerRef.current) {
        window.clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      setIsFocused(true);
    };
    const onBlur = () => {
      if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = window.setTimeout(() => {
        if (!editor.isFocused) {
          setIsFocused(false);
          setHighlightPaletteOpen(false);
        }
      }, 150);
    };
    const onSelection = () => setTick((n) => n + 1);

    editor.on('focus', onFocus);
    editor.on('blur', onBlur);
    editor.on('selectionUpdate', onSelection);
    editor.on('transaction', onSelection);

    if (editor.isFocused) setIsFocused(true);

    return () => {
      if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
      editor.off('focus', onFocus);
      editor.off('blur', onBlur);
      editor.off('selectionUpdate', onSelection);
      editor.off('transaction', onSelection);
    };
  }, [editor]);

  // Auto-scroll active cursor line above the mobile toolbar when typing near the bottom
  useEffect(() => {
    if (!isMobile || !isFocused || !editor) return;
    const ensureCursorVisible = () => {
      try {
        const { from } = editor.state.selection;
        const coords = editor.view.coordsAtPos(from);
        const vv = window.visualViewport;
        const visibleHeight = vv ? vv.height : window.innerHeight - keyboardHeight;
        const toolbarReserve = 76;
        const safeBottom = visibleHeight - toolbarReserve;
        if (coords.bottom > safeBottom) {
          const domAtPos = editor.view.domAtPos(from).node;
          const el =
            domAtPos instanceof HTMLElement ? domAtPos : domAtPos.parentElement;
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } catch {
        // ignore transient position errors
      }
    };

    editor.on('selectionUpdate', ensureCursorVisible);
    const t = window.setTimeout(ensureCursorVisible, 120);
    return () => {
      window.clearTimeout(t);
      editor.off('selectionUpdate', ensureCursorVisible);
    };
  }, [editor, isMobile, isFocused, keyboardHeight]);

  if (!isMobile || !isFocused || !editor) return null;

  const btnClass = (active = false) =>
    `w-[40px] h-[40px] rounded-xl inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
        : 'text-[var(--text-primary)] active:bg-[var(--bg-hover)]'
    }`;

  const preventBlur = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
  };

  const handleIndent = () => {
    if (editor.isActive('taskItem')) {
      editor.chain().focus().sinkListItem('taskItem').run();
    } else {
      editor.chain().focus().sinkListItem('listItem').run();
    }
  };

  const handleOutdent = () => {
    if (editor.isActive('taskItem')) {
      editor.chain().focus().liftListItem('taskItem').run();
    } else {
      editor.chain().focus().liftListItem('listItem').run();
    }
  };

  const canIndent =
    editor.can().sinkListItem('listItem') || editor.can().sinkListItem('taskItem');
  const canOutdent =
    editor.can().liftListItem('listItem') || editor.can().liftListItem('taskItem');

  return (
    <div
      className="zurea-no-print md:hidden fixed left-0 right-0 z-50 border-t shadow-lg"
      style={{
        bottom:
          keyboardHeight > 0
            ? `${keyboardHeight}px`
            : 'env(safe-area-inset-bottom, 0px)',
        background: 'var(--toolbar-bg)',
        borderColor: 'var(--toolbar-border)',
      }}
      role="toolbar"
      aria-label="Formatação mobile do editor"
    >
      {/* Optional quick highlight palette strip */}
      {highlightPaletteOpen && (
        <div
          className="px-3 py-2 border-b flex items-center justify-between gap-2"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {QUICK_HIGHLIGHTS.map((hl) => (
              <button
                key={hl.id}
                type="button"
                onMouseDown={preventBlur}
                onClick={() => {
                  editor.chain().focus().setHighlight({ color: hl.color }).run();
                  setHighlightPaletteOpen(false);
                }}
                aria-label={`Marca-texto ${hl.name}`}
                className="w-8 h-8 rounded-full border border-black/15 dark:border-white/15 shrink-0 active:scale-95 transition-transform cursor-pointer"
                style={{ background: hl.color }}
              />
            ))}
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => {
                editor.chain().focus().unsetHighlight().run();
                setHighlightPaletteOpen(false);
              }}
              className="px-2.5 h-8 rounded-full text-[11.5px] font-medium text-[var(--text-secondary)] border shrink-0 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-1)' }}
            >
              Limpar
            </button>
          </div>
          <button
            type="button"
            onMouseDown={preventBlur}
            onClick={() => setHighlightPaletteOpen(false)}
            aria-label="Fechar paleta"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] shrink-0 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Single-row toolbar: Fixed Left (+, Undo, Redo) | Scrollable Middle | Fixed Right (Hide Keyboard) */}
      <div className="flex items-center h-12 px-1.5 gap-0.5">
        {/* Fixed Left Controls */}
        <div className="flex items-center gap-0.5 shrink-0 pr-1 border-r" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onMouseDown={preventBlur}
            onClick={onTriggerSlashSheet}
            aria-label="Inserir bloco"
            title="Inserir bloco (/)"
            className="w-[42px] h-[42px] rounded-xl inline-flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
            style={{
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <Plus size={21} strokeWidth={2.4} />
          </button>
          {onOpenBlockActions && (
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={onOpenBlockActions}
              aria-label="Ações do bloco"
              title="Ações do bloco (duplicar, converter, excluir)"
              className={btnClass(false)}
            >
              <GripVertical size={20} />
            </button>
          )}
          {onMoveBlockUp && (
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={onMoveBlockUp}
              aria-label="Mover bloco para cima"
              title="Mover bloco para cima"
              className={btnClass(false)}
            >
              <ArrowUp size={19} />
            </button>
          )}
          {onMoveBlockDown && (
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={onMoveBlockDown}
              aria-label="Mover bloco para baixo"
              title="Mover bloco para baixo"
              className={btnClass(false)}
            >
              <ArrowDown size={19} />
            </button>
          )}
          <button
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className={`${btnClass(false)} disabled:opacity-30`}
            aria-label="Desfazer"
          >
            <Undo2 size={17} />
          </button>
          <button
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className={`${btnClass(false)} disabled:opacity-30`}
            aria-label="Refazer"
          >
            <Redo2 size={17} />
          </button>
        </div>

        {/* Horizontally Scrollable Formatting Strip with subtle scroll fade */}
        <div className="relative flex-1 min-w-0 overflow-hidden">
          <div className="flex items-center gap-0.5 px-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              className={btnClass(editor.isActive('heading', { level: 1 }))}
              aria-label="Título 1"
            >
              <Heading1 size={18} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              className={btnClass(editor.isActive('heading', { level: 2 }))}
              aria-label="Título 2"
            >
              <Heading2 size={18} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              className={btnClass(editor.isActive('heading', { level: 3 }))}
              aria-label="Título 3"
            >
              <Heading3 size={18} />
            </button>

            <div className="w-px h-5 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={btnClass(editor.isActive('bold'))}
              aria-label="Negrito"
            >
              <Bold size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={btnClass(editor.isActive('italic'))}
              aria-label="Itálico"
            >
              <Italic size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              className={btnClass(editor.isActive('underline'))}
              aria-label="Sublinhado"
            >
              <UnderlineIcon size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleStrike().run()}
              className={btnClass(editor.isActive('strike'))}
              aria-label="Riscado"
            >
              <Strikethrough size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => setHighlightPaletteOpen((o) => !o)}
              className={btnClass(editor.isActive('highlight') || highlightPaletteOpen)}
              aria-label="Marca-texto"
            >
              <Highlighter size={17} />
            </button>

            <div className="w-px h-5 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
              className={btnClass(editor.isActive('taskList'))}
              aria-label="Checklist"
            >
              <CheckSquare size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              className={btnClass(editor.isActive('bulletList'))}
              aria-label="Lista com marcadores"
            >
              <List size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={handleIndent}
              disabled={!canIndent}
              className={`${btnClass(false)} disabled:opacity-30`}
              aria-label="Aumentar recuo"
            >
              <IndentIncrease size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={handleOutdent}
              disabled={!canOutdent}
              className={`${btnClass(false)} disabled:opacity-30`}
              aria-label="Diminuir recuo"
            >
              <IndentDecrease size={17} />
            </button>

            <div className="w-px h-5 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .insertContent([
                    {
                      type: 'callout',
                      attrs: { variant: 'info', icon: 'info' },
                      content: [{ type: 'paragraph' }],
                    },
                    { type: 'paragraph' },
                  ])
                  .run()
              }
              className={btnClass(editor.isActive('callout'))}
              aria-label="Callout"
            >
              <MessageSquareQuote size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .insertContent([
                    {
                      type: 'toggleBlock',
                      attrs: { open: true },
                      content: [
                        { type: 'toggleSummary', content: [{ type: 'text', text: 'Seção recolhível' }] },
                        { type: 'toggleContent', content: [{ type: 'paragraph' }] },
                      ],
                    },
                    { type: 'paragraph' },
                  ])
                  .run()
              }
              className={btnClass(editor.isActive('toggleBlock'))}
              aria-label="Toggle"
            >
              <ChevronRight size={18} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={onTriggerWikiLink}
              className={btnClass(false)}
              aria-label="Link interno [["
            >
              <span className="inline-flex items-center gap-0.5 text-[12px] font-mono font-semibold">
                <Link2 size={13} />
                [[
              </span>
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={onTriggerImage}
              className={btnClass(false)}
              aria-label="Inserir foto"
            >
              <ImageIcon size={17} />
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={onTriggerAttachment}
              className={btnClass(false)}
              aria-label="Inserir anexo"
            >
              <Paperclip size={17} />
            </button>
          </div>
          {/* Subtle right fade gradient indicating horizontal scroll */}
          <div
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-6"
            style={{
              background: 'linear-gradient(to left, var(--toolbar-bg), transparent)',
            }}
          />
        </div>

        {/* Fixed Right: Hide Keyboard */}
        <div className="shrink-0 pl-1 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onMouseDown={preventBlur}
            onClick={() => {
              setHighlightPaletteOpen(false);
              editor.commands.blur();
              setIsFocused(false);
              void hideVirtualKeyboard();
              onDismissKeyboard?.();
            }}
            className={btnClass(false)}
            aria-label="Esconder teclado"
            title="Esconder teclado"
          >
            <KeyboardOff size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};
