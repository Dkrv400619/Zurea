import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Editor } from '@tiptap/react';
import {
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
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
  ListOrdered,
  MessageSquareQuote,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Paperclip,
  Plus,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { hideVirtualKeyboard, useVirtualKeyboard } from '../../hooks/useVirtualKeyboard';
import { useWorkspace } from '../../store/WorkspaceContext';
import {
  DEFAULT_MOBILE_TOOLBAR_ITEMS,
  MOBILE_TOOLBAR_ITEM_CATALOG,
  resolveEditorSettings,
} from '../../utils/appearance';
import { MobileToolbarItemId, MobileToolbarPosition } from '../../types/workspace';
import { useOverlayBackHandler } from '../../core/navigation/overlayHistory';

const QUICK_HIGHLIGHTS = [
  { id: 'hl-yellow', name: 'Amarelo', color: 'var(--hl-yellow)' },
  { id: 'hl-green', name: 'Verde', color: 'var(--hl-green)' },
  { id: 'hl-blue', name: 'Azul', color: 'var(--hl-blue)' },
  { id: 'hl-pink', name: 'Rosa', color: 'var(--hl-pink)' },
  { id: 'hl-purple', name: 'Roxo', color: 'var(--hl-purple)' },
  { id: 'hl-orange', name: 'Laranja', color: 'var(--hl-orange)' },
];

const POSITION_OPTIONS: {
  id: MobileToolbarPosition;
  label: string;
  shortDesc: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'keyboard',
    label: 'Colado ao teclado',
    shortDesc: 'Horizontal acima do teclado',
    icon: <PanelBottom size={18} />,
  },
  {
    id: 'top',
    label: 'No topo',
    shortDesc: 'Barra fixa abaixo do título',
    icon: <PanelTop size={18} />,
  },
  {
    id: 'side-right',
    label: 'Lateral direita',
    shortDesc: 'Vertical na borda direita',
    icon: <PanelRight size={18} />,
  },
  {
    id: 'side-left',
    label: 'Lateral esquerda',
    shortDesc: 'Vertical na borda esquerda',
    icon: <PanelLeft size={18} />,
  },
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
  const { state, updateSettings } = useWorkspace();
  const editorSettings = useMemo(() => resolveEditorSettings(state?.settings), [state?.settings]);
  const position: MobileToolbarPosition = editorSettings.mobileToolbarPosition ?? 'keyboard';
  const activeItems: MobileToolbarItemId[] =
    editorSettings.mobileToolbarItems ?? DEFAULT_MOBILE_TOOLBAR_ITEMS;

  const [isFocused, setIsFocused] = useState(false);
  const [highlightPaletteOpen, setHighlightPaletteOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [, setTick] = useState(0);
  const blurTimerRef = useRef<number | null>(null);

  useOverlayBackHandler(customizerOpen, () => setCustomizerOpen(false));

  const saveToolbarPrefs = (patch: {
    mobileToolbarPosition?: MobileToolbarPosition;
    mobileToolbarItems?: MobileToolbarItemId[];
  }) => {
    updateSettings({
      editor: {
        ...editorSettings,
        ...patch,
      },
    });
  };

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
        if (!editor.isFocused && !customizerOpen) {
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
  }, [editor, customizerOpen]);

  // Auto-scroll active cursor line above the mobile toolbar when typing near the bottom
  useEffect(() => {
    if (!isMobile || !isFocused || !editor || position !== 'keyboard') return;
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
          const el = domAtPos instanceof HTMLElement ? domAtPos : domAtPos.parentElement;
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
  }, [editor, isMobile, isFocused, keyboardHeight, position]);

  const isVertical = position === 'side-right' || position === 'side-left';
  const showToolbar =
    isMobile &&
    Boolean(editor) &&
    (position === 'keyboard' ? isFocused || customizerOpen : editor!.isEditable || isFocused || customizerOpen);

  if (!showToolbar || !editor) return null;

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

  const renderToolButton = (itemId: MobileToolbarItemId): React.ReactNode => {
    switch (itemId) {
      case 'slash':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={onTriggerSlashSheet}
            aria-label="Inserir bloco"
            title="Inserir bloco (/)"
            className="w-[40px] h-[40px] rounded-xl inline-flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Plus size={20} strokeWidth={2.4} />
          </button>
        );
      case 'blockActions':
        if (!onOpenBlockActions) return null;
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={onOpenBlockActions}
            aria-label="Ações do bloco"
            title="Ações do bloco"
            className={btnClass(false)}
          >
            <GripVertical size={19} />
          </button>
        );
      case 'moveUp':
        if (!onMoveBlockUp) return null;
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={onMoveBlockUp}
            aria-label="Mover bloco para cima"
            title="Mover bloco para cima"
            className={btnClass(false)}
          >
            <ArrowUp size={18} />
          </button>
        );
      case 'moveDown':
        if (!onMoveBlockDown) return null;
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={onMoveBlockDown}
            aria-label="Mover bloco para baixo"
            title="Mover bloco para baixo"
            className={btnClass(false)}
          >
            <ArrowDown size={18} />
          </button>
        );
      case 'undo':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className={`${btnClass(false)} disabled:opacity-30`}
            aria-label="Desfazer"
          >
            <Undo2 size={17} />
          </button>
        );
      case 'redo':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className={`${btnClass(false)} disabled:opacity-30`}
            aria-label="Refazer"
          >
            <Redo2 size={17} />
          </button>
        );
      case 'h1':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={btnClass(editor.isActive('heading', { level: 1 }))}
            aria-label="Título 1"
          >
            <Heading1 size={18} />
          </button>
        );
      case 'h2':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={btnClass(editor.isActive('heading', { level: 2 }))}
            aria-label="Título 2"
          >
            <Heading2 size={18} />
          </button>
        );
      case 'h3':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={btnClass(editor.isActive('heading', { level: 3 }))}
            aria-label="Título 3"
          >
            <Heading3 size={18} />
          </button>
        );
      case 'bold':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnClass(editor.isActive('bold'))}
            aria-label="Negrito"
          >
            <Bold size={17} />
          </button>
        );
      case 'italic':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnClass(editor.isActive('italic'))}
            aria-label="Itálico"
          >
            <Italic size={17} />
          </button>
        );
      case 'underline':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={btnClass(editor.isActive('underline'))}
            aria-label="Sublinhado"
          >
            <UnderlineIcon size={17} />
          </button>
        );
      case 'strike':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={btnClass(editor.isActive('strike'))}
            aria-label="Riscado"
          >
            <Strikethrough size={17} />
          </button>
        );
      case 'highlight':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => setHighlightPaletteOpen((o) => !o)}
            className={btnClass(editor.isActive('highlight') || highlightPaletteOpen)}
            aria-label="Marca-texto"
          >
            <Highlighter size={17} />
          </button>
        );
      case 'checklist':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={btnClass(editor.isActive('taskList'))}
            aria-label="Checklist"
          >
            <CheckSquare size={17} />
          </button>
        );
      case 'bulletList':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnClass(editor.isActive('bulletList'))}
            aria-label="Lista com marcadores"
          >
            <List size={17} />
          </button>
        );
      case 'orderedList':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnClass(editor.isActive('orderedList'))}
            aria-label="Lista numerada"
          >
            <ListOrdered size={17} />
          </button>
        );
      case 'indent':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={handleIndent}
            disabled={!canIndent}
            className={`${btnClass(false)} disabled:opacity-30`}
            aria-label="Aumentar recuo"
          >
            <IndentIncrease size={17} />
          </button>
        );
      case 'outdent':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={handleOutdent}
            disabled={!canOutdent}
            className={`${btnClass(false)} disabled:opacity-30`}
            aria-label="Diminuir recuo"
          >
            <IndentDecrease size={17} />
          </button>
        );
      case 'callout':
        return (
          <button
            key={itemId}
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
        );
      case 'toggle':
        return (
          <button
            key={itemId}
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
        );
      case 'wikilink':
        return (
          <button
            key={itemId}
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
        );
      case 'image':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={onTriggerImage}
            className={btnClass(false)}
            aria-label="Inserir foto"
          >
            <ImageIcon size={17} />
          </button>
        );
      case 'attachment':
        return (
          <button
            key={itemId}
            type="button"
            onMouseDown={preventBlur}
            onClick={onTriggerAttachment}
            className={btnClass(false)}
            aria-label="Inserir anexo"
          >
            <Paperclip size={17} />
          </button>
        );
      case 'hideKeyboard':
        return (
          <button
            key={itemId}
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
        );
      default:
        return null;
    }
  };

  const toggleItemInToolbar = (id: MobileToolbarItemId) => {
    const exists = activeItems.includes(id);
    if (exists) {
      if (activeItems.length <= 2) return; // keep at least 2 tools
      saveToolbarPrefs({ mobileToolbarItems: activeItems.filter((x) => x !== id) });
    } else {
      saveToolbarPrefs({ mobileToolbarItems: [...activeItems, id] });
    }
  };

  const moveItemOrder = (id: MobileToolbarItemId, dir: -1 | 1) => {
    const idx = activeItems.indexOf(id);
    if (idx < 0) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= activeItems.length) return;
    const copy = [...activeItems];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    saveToolbarPrefs({ mobileToolbarItems: copy });
  };

  const highlightStrip = highlightPaletteOpen && (
    <div
      className={
        isVertical
          ? 'fixed left-3 right-3 z-[60] px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 shadow-lg'
          : 'px-3 py-2 border-b flex items-center justify-between gap-2'
      }
      style={{
        ...(isVertical
          ? { bottom: keyboardHeight > 0 ? `${keyboardHeight + 12}px` : '76px' }
          : {}),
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
  );

  // Separate hideKeyboard to always pin at end on horizontal layouts if enabled
  const hasHideKeyboard = activeItems.includes('hideKeyboard');
  const mainTools = activeItems.filter((id) => id !== 'hideKeyboard');

  const containerStyle: React.CSSProperties =
    position === 'top'
      ? {
          top: 'calc(var(--safe-top, 0px) + 52px)',
          left: 0,
          right: 0,
          background: 'var(--toolbar-bg)',
          borderColor: 'var(--toolbar-border)',
        }
      : position === 'side-right'
        ? {
            right: 'max(6px, env(safe-area-inset-right, 0px))',
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'var(--toolbar-bg)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }
        : position === 'side-left'
          ? {
              left: 'max(6px, env(safe-area-inset-left, 0px))',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'var(--toolbar-bg)',
              borderColor: 'var(--toolbar-border)',
              boxShadow: 'var(--shadow-float)',
            }
          : {
              bottom:
                keyboardHeight > 0
                  ? `${keyboardHeight}px`
                  : 'calc(63px + env(safe-area-inset-bottom, 0px))',
              left: 0,
              right: 0,
              background: 'var(--toolbar-bg)',
              borderColor: 'var(--toolbar-border)',
            };

  const toolbarEl = (
    <>
      {isVertical && highlightStrip}
      <div
        data-mobile-toolbar-pos={position}
        className={
          isVertical
            ? 'zurea-no-print md:hidden fixed z-50 w-[48px] max-h-[62dvh] rounded-2xl border flex flex-col items-center py-1.5 gap-0.5'
            : position === 'top'
              ? 'zurea-no-print md:hidden fixed z-50 border-b shadow-sm'
              : 'zurea-no-print md:hidden fixed z-50 border-t shadow-lg'
        }
        style={containerStyle}
        role="toolbar"
        aria-label="Formatação mobile do editor"
      >
        {position === 'keyboard' && highlightStrip}

        {isVertical ? (
          <>
            <div className="flex-1 w-full overflow-y-auto no-scrollbar flex flex-col items-center gap-0.5 px-1">
              {mainTools.map((id) => renderToolButton(id))}
              {hasHideKeyboard && renderToolButton('hideKeyboard')}
            </div>
            <div className="w-7 h-px my-0.5 shrink-0" style={{ background: 'var(--border-subtle)' }} />
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => setCustomizerOpen(true)}
              className={btnClass(customizerOpen)}
              aria-label="Personalizar barra de ferramentas"
              title="Personalizar barra de ferramentas"
            >
              <SlidersHorizontal size={17} />
            </button>
          </>
        ) : (
          <div className="flex items-center h-12 px-1.5 gap-0.5">
            <div className="relative flex-1 min-w-0 overflow-hidden">
              <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar pr-4">
                {mainTools.map((id) => renderToolButton(id))}
              </div>
              <div
                className="pointer-events-none absolute top-0 right-0 bottom-0 w-5"
                style={{
                  background: 'linear-gradient(to left, var(--toolbar-bg), transparent)',
                }}
              />
            </div>

            <div
              className="flex items-center gap-0.5 shrink-0 pl-1 border-l"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onMouseDown={preventBlur}
                onClick={() => setCustomizerOpen(true)}
                className={btnClass(customizerOpen)}
                aria-label="Personalizar barra de ferramentas"
                title="Personalizar barra de ferramentas"
              >
                <SlidersHorizontal size={17} />
              </button>
              {hasHideKeyboard && renderToolButton('hideKeyboard')}
            </div>
          </div>
        )}

        {position === 'top' && highlightStrip}
      </div>

      {/* Bottom Sheet: Personalizar Barra de Ferramentas Mobile */}
      {customizerOpen && (
        <div
          className="fixed inset-0 z-[95] bg-black/50 backdrop-blur-[1px] flex items-end"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCustomizerOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Personalizar barra de ferramentas"
            data-toolbar-customizer="true"
            className="w-full max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div
              className="sticky top-0 z-10 px-4 py-3 border-b flex items-center justify-between"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
                  Barra de ferramentas
                </h2>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Escolha a posição e os botões visíveis no editor mobile
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                aria-label="Fechar personalização"
                className="w-10 h-10 -mr-1 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-5">
              {/* Position selector */}
              <div className="space-y-2">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Posição da barra
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {POSITION_OPTIONS.map((opt) => {
                    const selected = position === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => saveToolbarPrefs({ mobileToolbarPosition: opt.id })}
                        className="p-3 rounded-xl border text-left transition-colors flex items-start gap-2.5 min-h-[56px] cursor-pointer"
                        style={{
                          background: selected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          borderColor: selected ? 'var(--accent)' : 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span
                          className="mt-0.5 shrink-0"
                          style={{ color: selected ? 'var(--accent)' : 'var(--text-secondary)' }}
                        >
                          {opt.icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold leading-tight">
                            {opt.label}
                          </span>
                          <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                            {opt.shortDesc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active items order + toggle */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Botões e ordem ({activeItems.length})
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      saveToolbarPrefs({
                        mobileToolbarPosition: 'keyboard',
                        mobileToolbarItems: [...DEFAULT_MOBILE_TOOLBAR_ITEMS],
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <RotateCcw size={12} /> Restaurar padrão
                  </button>
                </div>

                <div className="space-y-1.5">
                  {/* Active items first in exact order */}
                  {activeItems.map((id, idx) => {
                    const meta = MOBILE_TOOLBAR_ITEM_CATALOG.find((c) => c.id === id);
                    if (!meta) return null;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border"
                        style={{
                          background: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleItemInToolbar(id)}
                          className="flex items-center gap-2.5 min-h-[40px] flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <span
                            className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 text-white"
                            style={{ background: 'var(--accent)' }}
                          >
                            <Check size={13} strokeWidth={3} />
                          </span>
                          <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                            {meta.label}
                          </span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveItemOrder(id, -1)}
                            aria-label={`Subir ${meta.label}`}
                            className="w-9 h-9 rounded-lg border flex items-center justify-center text-[var(--text-secondary)] disabled:opacity-30 cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeItems.length - 1}
                            onClick={() => moveItemOrder(id, 1)}
                            aria-label={`Descer ${meta.label}`}
                            className="w-9 h-9 rounded-lg border flex items-center justify-center text-[var(--text-secondary)] disabled:opacity-30 cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <ArrowDown size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Inactive items available to add */}
                  {MOBILE_TOOLBAR_ITEM_CATALOG.filter((c) => !activeItems.includes(c.id)).map(
                    (meta) => (
                      <button
                        key={meta.id}
                        type="button"
                        onClick={() => toggleItemInToolbar(meta.id)}
                        className="w-full flex items-center gap-2.5 px-3 py-1.5 min-h-[44px] rounded-xl border text-left opacity-70 hover:opacity-100 cursor-pointer"
                        style={{
                          background: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span
                          className="w-5 h-5 rounded-md border shrink-0"
                          style={{ borderColor: 'var(--border-strong)' }}
                        />
                        <span className="text-[13.5px] text-[var(--text-secondary)] truncate">
                          {meta.label}
                        </span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (typeof document !== 'undefined') {
    return createPortal(toolbarEl, document.body);
  }
  return toolbarEl;
};
