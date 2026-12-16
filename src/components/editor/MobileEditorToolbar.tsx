import React, { useEffect, useRef, useState } from 'react';
import { Editor } from '@tiptap/react';
import {
  Bold,
  CheckSquare,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Italic,
  KeyboardOff,
  Link2,
  List,
  MessageSquareQuote,
  Paperclip,
  Redo2,
  ChevronRight,
  Undo2,
} from 'lucide-react';

interface MobileEditorToolbarProps {
  editor: Editor | null;
  onTriggerWikiLink: () => void;
  onTriggerImage: () => void;
  onTriggerAttachment: () => void;
}

export const MobileEditorToolbar: React.FC<MobileEditorToolbarProps> = ({
  editor,
  onTriggerWikiLink,
  onTriggerImage,
  onTriggerAttachment,
}) => {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isFocused, setIsFocused] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [, setTick] = useState(0);
  const blurTimerRef = useRef<number | null>(null);

  // Track mobile viewport (< 768px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener?.('change', update);
    return () => mql.removeEventListener?.('change', update);
  }, []);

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
      // Short grace delay so tapping a toolbar button doesn't unmount before click fires
      if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = window.setTimeout(() => {
        if (!editor.isFocused) setIsFocused(false);
      }, 140);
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

  // Track virtual keyboard position via window.visualViewport
  useEffect(() => {
    if (!isMobile || !isFocused || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) {
      setKeyboardOffset(0);
      return;
    }

    const updateViewport = () => {
      const offset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
      setKeyboardOffset(offset);
    };

    updateViewport();
    vv.addEventListener('resize', updateViewport);
    vv.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      vv.removeEventListener('resize', updateViewport);
      vv.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [isMobile, isFocused]);

  if (!isMobile || !isFocused || !editor) return null;

  const btnClass = (active = false) =>
    `min-w-[40px] min-h-[40px] px-2 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
        : 'text-[var(--text-primary)] active:bg-[var(--bg-hover)]'
    }`;

  const preventBlur = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
  };

  return (
    <div
      className="md:hidden fixed left-0 right-0 z-50 border-t shadow-lg"
      style={{
        bottom:
          keyboardOffset > 0
            ? `${keyboardOffset}px`
            : 'env(safe-area-inset-bottom, 0px)',
        background: 'var(--toolbar-bg)',
        borderColor: 'var(--toolbar-border)',
      }}
      role="toolbar"
      aria-label="Formatação mobile do editor"
    >
      <div className="flex items-center gap-1 px-2 py-1.5 overflow-x-auto no-scrollbar">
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

        <div className="w-px h-6 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={btnClass(editor.isActive('bold'))}
          aria-label="Negrito"
        >
          <Bold size={18} />
        </button>
        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={btnClass(editor.isActive('italic'))}
          aria-label="Itálico"
        >
          <Italic size={18} />
        </button>
        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() =>
            editor.chain().focus().toggleHighlight({ color: 'var(--hl-yellow)' }).run()
          }
          className={btnClass(editor.isActive('highlight'))}
          aria-label="Marca-texto"
          title="Marca-texto"
        >
          <Highlighter size={17} />
        </button>

        <div className="w-px h-6 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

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
          aria-label="Inserir Callout"
          title="Callout"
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
          aria-label="Inserir Toggle"
          title="Seção recolhível (Toggle)"
        >
          <ChevronRight size={18} />
        </button>

        <div className="w-px h-6 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          className={btnClass(editor.isActive('taskList'))}
          aria-label="Lista de tarefas"
        >
          <CheckSquare size={18} />
        </button>
        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={btnClass(editor.isActive('bulletList'))}
          aria-label="Lista com marcadores"
        >
          <List size={18} />
        </button>

        <div className="w-px h-6 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={onTriggerWikiLink}
          className={btnClass(false)}
          aria-label="Inserir link interno"
          title="Link interno [["
        >
          <span className="inline-flex items-center gap-0.5 text-[13px] font-mono font-semibold">
            <Link2 size={14} />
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
          <ImageIcon size={18} />
        </button>
        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={onTriggerAttachment}
          className={btnClass(false)}
          aria-label="Inserir anexo"
        >
          <Paperclip size={18} />
        </button>

        <div className="w-px h-6 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          className={`${btnClass(false)} disabled:opacity-35`}
          aria-label="Desfazer"
        >
          <Undo2 size={17} />
        </button>
        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          className={`${btnClass(false)} disabled:opacity-35`}
          aria-label="Refazer"
        >
          <Redo2 size={17} />
        </button>

        <div className="w-px h-6 shrink-0 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={() => {
            editor.commands.blur();
            setIsFocused(false);
          }}
          className={btnClass(false)}
          aria-label="Recolher teclado"
          title="Recolher teclado"
        >
          <KeyboardOff size={18} />
        </button>
      </div>
    </div>
  );
};
