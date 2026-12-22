import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useEditor, EditorContent, BubbleMenu } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Image from '@tiptap/extension-image';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Code,
  Highlighter,
  Quote,
  CheckSquare,
  List,
  ListOrdered,
  Link2,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Minus,
  FileCode2,
  RemoveFormatting,
  Sparkles,
  Columns2,
  Columns3,
  LayoutGrid,
  Smile,
  Workflow,
  Sigma,
  Table2,
  AtSign,
  Database as DbIcon,
  FileText,
  Image as ImageIcon,
  Video,
  Paperclip,
  Globe,
  PlaySquare,
  Figma,
  MapPin,
  AppWindow,
  MessageSquareQuote,
  HardDrive,
  BarChart2,
  Share2,
  Trash2,
  Plus,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  ChevronDown,
  GripVertical,
  MessageSquare,
  SquarePen,
  FilePlus2,
  CreditCard,
  Lightbulb,
  AlertTriangle,
  ShieldAlert,
  Scale,
  BookOpen,
  Search,
  X,
} from 'lucide-react';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import {
  EDITOR_AI_ACTIONS,
  EditorAiActionDef,
  EditorAiActionId,
  richAiMarkdownToHtml,
  runEditorAiActionStream,
} from '../core/ai/aiService';
import { AiEditorPreviewCard } from './editor/AiEditorPreviewCard';
import { useDialog } from '../store/DialogContext';
import {
  CustomHeadingStyle,
  DEFAULT_CUSTOM_HEADINGS,
  DEFAULT_FONT_SIZES,
  DEFAULT_HIGHLIGHT_COLORS,
  DEFAULT_TEXT_COLORS,
} from '../types/workspace';
import {
  AttachmentNode,
  BlockEquationNode,
  CollapsibleHeadingExtension,
  ColumnNode,
  ColumnsNode,
  CommentMark,
  EmbedNode,
  FontSizeExtension,
  TextAlignExtension,
  normalizeEmbedUrl,
} from './editor/customNodes';
import { CalloutNode } from './editor/calloutNode';
import { ToggleBlockNode, ToggleContentNode, ToggleSummaryNode } from './editor/toggleNode';
import { PageCardNode } from './editor/pageCardNode';
import { DatabaseChartNode } from './editor/databaseChartNode';
import {
  WikiLinkNode,
  WikiLinkTargetType,
  normalizeWikiLookup,
} from './editor/wikiLinkNode';
import { BlockActionMenu } from './editor/BlockActionMenu';
import { InlineCommentsPopover } from './editor/InlineCommentsPopover';
import { MobileEditorToolbar } from './editor/MobileEditorToolbar';
import { FindReplaceBar } from './editor/FindReplaceBar';
import { MobileBottomSheet } from './MobileBottomSheet';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';
import { resolveEditorSettings } from '../utils/appearance';
import { saveAttachmentBlob } from '../store/attachmentsDb';
import { uid } from '../utils/id';

interface RichTextEditorProps {
  docKey: string;
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  /** When true (aiDisabled or Vault-locked note/space), completely blocks AI actions & buttons */
  aiBlocked?: boolean;
  onOpenMermaid?: () => void;
  onCreateSubDocument?: () => void;
}

interface SlashItem {
  id: string;
  group: string;
  label: string;
  keywords?: string;
  icon: React.ReactNode;
  command: () => void;
}

const EDITORIAL_HIGHLIGHTS = [
  { id: 'hl-yellow', name: 'Amarelo', color: 'var(--hl-yellow)' },
  { id: 'hl-green', name: 'Verde', color: 'var(--hl-green)' },
  { id: 'hl-blue', name: 'Azul', color: 'var(--hl-blue)' },
  { id: 'hl-pink', name: 'Rosa', color: 'var(--hl-pink)' },
  { id: 'hl-purple', name: 'Roxo', color: 'var(--hl-purple)' },
  { id: 'hl-orange', name: 'Laranja', color: 'var(--hl-orange)' },
];

const EDITORIAL_TEXT_COLORS = [
  { id: 'tc-slate', name: 'Cinza suave', color: '#64748b' },
  { id: 'tc-indigo', name: 'Índigo', color: '#6366f1' },
  { id: 'tc-emerald', name: 'Esmeralda', color: '#10b981' },
  { id: 'tc-amber', name: 'Âmbar', color: '#d97706' },
  { id: 'tc-rose', name: 'Terracota / Rosa', color: '#e11d48' },
  { id: 'tc-violet', name: 'Violeta', color: '#8b5cf6' },
];

const TEXT_COLORS: { name: string; color: string | null; swatch: string }[] = [
  { name: 'Default text', color: null, swatch: 'var(--text-primary)' },
  { name: 'Grey text', color: '#787774', swatch: '#787774' },
  { name: 'Yellow text', color: '#CA8A04', swatch: '#CA8A04' },
  { name: 'Green text', color: '#16A34A', swatch: '#16A34A' },
  { name: 'Aquamarine text', color: '#0D9488', swatch: '#0D9488' },
  { name: 'Aqua text', color: '#0891B2', swatch: '#0891B2' },
  { name: 'Blue text', color: '#2563EB', swatch: '#2563EB' },
  { name: 'Purple text', color: '#9333EA', swatch: '#9333EA' },
  { name: 'Pink text', color: '#DB2777', swatch: '#DB2777' },
  { name: 'Red text', color: '#DC2626', swatch: '#DC2626' },
];

const BG_COLORS: { name: string; color: string | null; swatch: string }[] = [
  { name: 'Default background', color: null, swatch: 'transparent' },
  { name: 'Grey background', color: 'rgba(120, 119, 116, 0.22)', swatch: '#9CA3AF' },
  { name: 'Yellow background', color: 'rgba(234, 179, 8, 0.26)', swatch: '#FACC15' },
  { name: 'Green background', color: 'rgba(34, 197, 94, 0.22)', swatch: '#4ADE80' },
  { name: 'Aquamarine background', color: 'rgba(20, 184, 166, 0.22)', swatch: '#2DD4BF' },
  { name: 'Aqua background', color: 'rgba(6, 182, 212, 0.22)', swatch: '#22D3EE' },
  { name: 'Blue background', color: 'rgba(59, 130, 246, 0.22)', swatch: '#60A5FA' },
  { name: 'Purple background', color: 'rgba(168, 85, 247, 0.22)', swatch: '#C084FC' },
  { name: 'Pink background', color: 'rgba(236, 72, 153, 0.22)', swatch: '#F472B6' },
  { name: 'Red background', color: 'rgba(239, 68, 68, 0.22)', swatch: '#F87171' },
];

const MobileSafeTaskItem = TaskItem.extend({
  addNodeView() {
    return ({ node, HTMLAttributes, getPos, editor }) => {
      let currentNode = node;
      const listItem = document.createElement('li');
      const checkboxWrapper = document.createElement('label');
      const checkboxStyler = document.createElement('span');
      const checkbox = document.createElement('input');
      const content = document.createElement('div');

      checkboxWrapper.contentEditable = 'false';
      checkboxWrapper.setAttribute('data-toggle-control', 'true');
      checkbox.type = 'checkbox';
      checkbox.tabIndex = -1;
      checkbox.checked = Boolean(currentNode.attrs.checked);

      let lastToggleTs = 0;
      const toggleChecked = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        if (!editor.isEditable) return;
        const now = Date.now();
        if (now - lastToggleTs < 260) return;
        lastToggleTs = now;

        const wasFocused = editor.isFocused;
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        if (typeof pos === 'number') {
          const nextChecked = !currentNode.attrs.checked;
          const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
            ...currentNode.attrs,
            checked: nextChecked,
          });
          editor.view.dispatch(tr);
        }

        if (!wasFocused) {
          const dom = editor.view.dom as HTMLElement;
          dom.blur();
          window.requestAnimationFrame(() => dom.blur());
        }
      };

      checkboxWrapper.addEventListener('touchstart', toggleChecked, { passive: false });
      checkboxWrapper.addEventListener('mousedown', toggleChecked);
      checkboxWrapper.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });

      Object.entries(this.options.HTMLAttributes).forEach(([key, value]) => {
        listItem.setAttribute(key, value);
      });
      Object.entries(HTMLAttributes).forEach(([key, value]) => {
        listItem.setAttribute(key, value);
      });
      listItem.dataset.type = 'taskItem';
      listItem.dataset.checked = String(Boolean(currentNode.attrs.checked));

      checkboxWrapper.append(checkbox, checkboxStyler);
      listItem.append(checkboxWrapper, content);

      return {
        dom: listItem,
        contentDOM: content,
        update: (updatedNode) => {
          if (updatedNode.type !== this.type) return false;
          currentNode = updatedNode;
          listItem.dataset.checked = String(Boolean(updatedNode.attrs.checked));
          checkbox.checked = Boolean(updatedNode.attrs.checked);
          return true;
        },
        stopEvent: (event) => {
          const target = event.target as HTMLElement | null;
          return Boolean(target && checkboxWrapper.contains(target));
        },
        ignoreMutation: (mutation) => {
          const target = mutation.target as HTMLElement | null;
          return Boolean(target && checkboxWrapper.contains(target));
        },
      };
    };
  },
});

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  docKey,
  content,
  onChange,
  placeholder = 'Digite "/" para comandos ou "[[" para mencionar documentos/entidades...',
  readOnly = false,
  aiBlocked = false,
  onOpenMermaid,
  onCreateSubDocument,
}) => {
  const docCommentsRaw = useKnowledgeStore((s) => s.comments[docKey]);
  const settings = useWorkspaceSyncStore((s) => s.settings);
  const createDocument = useKnowledgeStore((s) => s.createDocument);
  const createEntity = useDatabaseStore((s) => s.createEntity);
  const addCommentThreadRaw = useKnowledgeStore((s) => s.addCommentThread);
  const addCommentReplyRaw = useKnowledgeStore((s) => s.addCommentReply);
  const toggleResolveCommentThread = useKnowledgeStore((s) => s.toggleResolveCommentThread);
  const deleteCommentThread = useKnowledgeStore((s) => s.deleteCommentThread);

  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [findShowReplace, setFindShowReplace] = useState(false);
  const [slashActiveCat, setSlashActiveCat] = useState<string | null>(null);
  const [slashSubFocused, setSlashSubFocused] = useState(false);
  const [slashSubIndex, setSlashSubIndex] = useState(0);
  const [mobileExpandedSlashCat, setMobileExpandedSlashCat] = useState<string | null>(null);

  // Listen for Find & Replace trigger from Note "Mais opções" menu or Ctrl+F / Ctrl+H
  useEffect(() => {
    const handleOpenFind = (e: Event) => {
      const detail = (e as CustomEvent<{ replace?: boolean }>).detail;
      setFindReplaceOpen(true);
      if (detail?.replace !== undefined) {
        setFindShowReplace(Boolean(detail.replace));
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'h' || (key === 'f' && !e.shiftKey)) {
        // Intercept Ctrl+H always, and Ctrl+F when editor is focused
        const activeEl = document.activeElement;
        const insideEditor = Boolean(activeEl?.closest?.('.ProseMirror'));
        if (key === 'h' || insideEditor) {
          e.preventDefault();
          setFindReplaceOpen(true);
          if (key === 'h') setFindShowReplace(true);
        }
      }
    };
    window.addEventListener('zurea:open-find-replace', handleOpenFind);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('zurea:open-find-replace', handleOpenFind);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const addCommentThread = useCallback(
    (key: string, quote: string, firstText: string) =>
      addCommentThreadRaw(key, quote, firstText, useWorkspaceSyncStore.getState().workspaceName || 'Você'),
    [addCommentThreadRaw]
  );
  const addCommentReply = useCallback(
    (key: string, threadId: string, text: string) =>
      addCommentReplyRaw(key, threadId, text, useWorkspaceSyncStore.getState().workspaceName || 'Você'),
    [addCommentReplyRaw]
  );
  const { showPrompt, showSelect, showAlert } = useDialog();

  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    top: number;
    left: number;
    from: number;
  }>({ open: false, query: '', top: 0, left: 0, from: 0 });
  const [slashIndex, setSlashIndex] = useState(0);

  const [wikiState, setWikiState] = useState<{
    open: boolean;
    query: string;
    top: number;
    left: number;
    from: number;
  }>({ open: false, query: '', top: 0, left: 0, from: 0 });
  const [wikiIndex, setWikiIndex] = useState(0);
  const [bubblePopover, setBubblePopover] = useState<'heading' | 'size' | 'color' | 'highlight' | 'ai' | null>(null);
  const [pageCardPickerOpen, setPageCardPickerOpen] = useState(false);
  const [pageCardQuery, setPageCardQuery] = useState('');
  const lastHighlightColorRef = useRef<string>('var(--hl-yellow)');

  // Phase 1: Inline AI Preview / Streaming state (never overwrites text directly)
  const setRoute = useNavigationStore((s) => s.setRoute);
  const [aiSession, setAiSession] = useState<{
    action: EditorAiActionDef;
    originalText: string;
    from: number;
    to: number;
    hasSelection: boolean;
    generatedText: string;
    isStreaming: boolean;
    error: string | null;
  } | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, [docKey]);

  // Left-gutter Drag Handle + Block Action Menu state
  interface HoveredBlockInfo {
    index: number;
    pos: number;
    size: number;
    top: number;
    height: number;
    nodeType: string;
    isHeadingCollapsed?: boolean;
  }
  const [hoveredBlock, setHoveredBlock] = useState<HoveredBlockInfo | null>(null);
  const [blockMenu, setBlockMenu] = useState<(HoveredBlockInfo & { menuTop: number; menuLeft: number }) | null>(null);
  const [draggingBlockIdx, setDraggingBlockIdx] = useState<number | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{ targetIndex: number; top: number } | null>(null);

  // Inline Comments state
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsPos, setCommentsPos] = useState<{ top: number; left: number } | null>(null);
  const [pendingComment, setPendingComment] = useState<{ quote: string; from: number; to: number } | null>(null);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);

  const docComments = useMemo(() => docCommentsRaw ?? [], [docCommentsRaw]);
  const openCommentsCount = useMemo(() => docComments.filter((c) => !c.resolved).length, [docComments]);

  const { isMobile } = useVirtualKeyboard();
  const editorSettings = useMemo(() => resolveEditorSettings(settings), [settings]);
  const [mobileReadOnly, setMobileReadOnly] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 768 && editorSettings.openMobileInReadMode
  );
  const [mobileSlashQuery, setMobileSlashQuery] = useState('');
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);

  const highlightPalette = settings?.highlightColors ?? DEFAULT_HIGHLIGHT_COLORS;
  const textColorPalette = settings?.textColors ?? DEFAULT_TEXT_COLORS;
  const fontSizePalette = settings?.fontSizes ?? DEFAULT_FONT_SIZES;
  const customHeadings = settings?.customHeadingStyles ?? DEFAULT_CUSTOM_HEADINGS;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const slashListRef = useRef<HTMLDivElement | null>(null);
  const imageUploadInputRef = useRef<HTMLInputElement | null>(null);
  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const lastEmittedHtmlRef = useRef<string>(content);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
      }),
      Underline,
      TextStyle,
      FontSizeExtension,
      TextAlignExtension,
      Color,
      Highlight.configure({ multicolor: true }),
      Link.configure({ openOnClick: false }),
      TaskList,
      MobileSafeTaskItem.configure({ nested: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Image.configure({ allowBase64: true }),
      CalloutNode,
      ColumnNode,
      ColumnsNode,
      BlockEquationNode,
      EmbedNode,
      ToggleSummaryNode,
      ToggleContentNode,
      ToggleBlockNode,
      PageCardNode,
      DatabaseChartNode,
      AttachmentNode,
      CollapsibleHeadingExtension,
      CommentMark,
      WikiLinkNode,
      Placeholder.configure({ placeholder }),
    ],
    content,
    editorProps: {
      attributes: {
        class: 'zurea-editor min-h-[260px] pb-20',
      },
      handleDOMEvents: {
        touchstart: (_view, event) => {
          const target = event.target as HTMLElement | null;
          if (
            target?.closest?.(
              'li[data-type="taskItem"] > label, [data-toggle-control="true"], .zurea-heading-toggle-btn'
            )
          ) {
            return true;
          }
          return false;
        },
        mousedown: (_view, event) => {
          const target = event.target as HTMLElement | null;
          if (
            target?.closest?.(
              'li[data-type="taskItem"] > label, [data-toggle-control="true"], .zurea-heading-toggle-btn'
            )
          ) {
            return true;
          }
          return false;
        },
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      lastEmittedHtmlRef.current = html;
      onChangeRef.current(html);

      const { selection } = ed.state;
      const { $from } = selection;
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
      const rect = containerRef.current?.getBoundingClientRect();

      // 1. Detect [[ wiki-link trigger
      const wikiMatch = textBefore.match(/\[\[([^\]]*)$/);
      if (wikiMatch && selection.empty && rect) {
        const query = wikiMatch[1] ?? '';
        const from = selection.from - wikiMatch[0].length;
        const coords = ed.view.coordsAtPos(selection.from);
        setWikiState({
          open: true,
          query,
          top: coords.bottom - rect.top + 6,
          left: Math.max(0, Math.min(coords.left - rect.left, rect.width - 280)),
          from,
        });
        setWikiIndex(0);
        setSlashState((p) => (p.open ? { ...p, open: false } : p));
        return;
      } else {
        setWikiState((p) => (p.open ? { ...p, open: false } : p));
      }

      // 2. Detect / slash command trigger
      const match = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9À-ÿ\s-]*)$/);
      if (match && selection.empty && rect) {
        const query = match[1] ?? '';
        const slashOffset = match[0].startsWith('/') ? match[0].length : match[0].length - 1;
        const from = selection.from - slashOffset;
        const coords = ed.view.coordsAtPos(selection.from);
        setSlashState({
          open: true,
          query,
          top: coords.bottom - rect.top + 6,
          left: Math.max(0, Math.min(coords.left - rect.left, rect.width - 300)),
          from,
        });
        setSlashIndex(0);
      } else {
        setSlashState((prev) => (prev.open ? { ...prev, open: false } : prev));
      }
    },
  });

  useEffect(() => {
    if (!editor) return;
    lastEmittedHtmlRef.current = content;
    if (editor.getHTML() !== content) {
      editor.commands.setContent(content || '<p></p>', false);
    }
    setSlashState((prev) => ({ ...prev, open: false }));
    setWikiState((prev) => ({ ...prev, open: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, editor]);

  // Apply external/remote content updates (multi-device sync, version restore, undo/redo)
  // without resetting cursor position during local typing
  useEffect(() => {
    if (!editor) return;
    if (content === lastEmittedHtmlRef.current) return;
    const currentHtml = editor.getHTML();
    if (currentHtml !== content) {
      lastEmittedHtmlRef.current = content;
      editor.commands.setContent(content || '<p></p>', false);
    }
  }, [content, editor]);

  // Reset mobile read-mode whenever switching notes or toggling the editor preference
  useEffect(() => {
    setMobileReadOnly(isMobile && editorSettings.openMobileInReadMode);
  }, [docKey, isMobile, editorSettings.openMobileInReadMode]);

  // Keep TipTap editable flag synced with readOnly & mobileReadOnly
  useEffect(() => {
    if (!editor) return;
    const shouldBeEditable = !readOnly && (!isMobile || !mobileReadOnly);
    if (editor.isEditable !== shouldBeEditable) {
      editor.setEditable(shouldBeEditable);
    }
  }, [editor, isMobile, mobileReadOnly, readOnly]);

  const activateMobileEditing = useCallback(() => {
    if (!isMobile || !mobileReadOnly) return;
    setMobileReadOnly(false);
    window.requestAnimationFrame(() => {
      if (editor) {
        editor.setEditable(true);
        editor.commands.focus();
      }
    });
  }, [editor, isMobile, mobileReadOnly]);

  interface WikiCandidateItem {
    id: string;
    title: string;
    targetType: WikiLinkTargetType;
    badge: string;
    icon: string;
    isCreate?: boolean;
  }

  const wikiCandidates = useMemo((): WikiCandidateItem[] => {
    if (!wikiState.open) return [];
    const { documents, spaces } = useKnowledgeStore.getState();
    const { entities, databases } = useDatabaseStore.getState();
    const spaceById = new Map(spaces.map((sp) => [sp.id, sp]));
    const dbById = new Map(databases.map((db) => [db.id, db]));

    const rawQuery = wikiState.query.split('|')[0].trim();
    const q = normalizeWikiLookup(rawQuery);
    const list: WikiCandidateItem[] = [];
    let hasExactMatch = false;

    for (const d of documents) {
      if (d.deletedAt) continue;
      const normTitle = normalizeWikiLookup(d.title || '');
      if (q && normTitle === q) hasExactMatch = true;
      if (!q || normTitle.includes(q)) {
        const sp = d.spaceId ? spaceById.get(d.spaceId) : null;
        list.push({
          id: d.id,
          title: d.title || 'Sem título',
          targetType: 'document',
          badge: sp ? sp.name : d.isPrivate ? 'Privado' : 'Documento',
          icon: d.icon || '📄',
        });
      }
    }

    for (const e of entities) {
      if (e.deletedAt) continue;
      const normName = normalizeWikiLookup(e.name || '');
      if (q && normName === q) hasExactMatch = true;
      if (!q || normName.includes(q)) {
        const db = dbById.get(e.databaseId);
        list.push({
          id: e.id,
          title: e.name,
          targetType: 'entity',
          badge: db?.name ?? 'Entidade',
          icon: e.icon || '🔷',
        });
      }
    }

    const trimmedList = list.slice(0, 10);
    if (rawQuery && !hasExactMatch) {
      trimmedList.push({
        id: '__create_wiki_doc__',
        title: rawQuery,
        targetType: 'document',
        badge: 'Nova página',
        icon: '➕',
        isCreate: true,
      });
    }
    return trimmedList;
  }, [wikiState.open, wikiState.query]);

  const insertWikiLink = useCallback(
    (item: WikiCandidateItem) => {
      if (!editor) return;
      const from = wikiState.from;
      const to = editor.state.selection.from;
      const aliasPart = wikiState.query.includes('|')
        ? wikiState.query.split('|').slice(1).join('|').trim() || null
        : null;

      let targetId = item.id;
      let targetType: WikiLinkTargetType = item.targetType;
      let label = item.title;

      if (item.isCreate) {
        const knowledge = useKnowledgeStore.getState();
        const curDoc = knowledge.documents.find((d) => d.id === docKey);
        const targetSpaceId = curDoc ? curDoc.spaceId : null;
        const created = createDocument(targetSpaceId, item.title, '📄', null, {
          navigate: false,
        });
        targetId = created.id;
        targetType = 'document';
        label = created.title;
      }

      editor
        .chain()
        .focus()
        .deleteRange({ from, to })
        .insertContent([
          {
            type: 'wikiLink',
            attrs: {
              targetId,
              targetType,
              label,
              alias: aliasPart,
            },
          },
          { type: 'text', text: ' ' },
        ])
        .run();
      setWikiState((p) => ({ ...p, open: false }));
    },
    [editor, wikiState.from, wikiState.query, docKey, createDocument]
  );

  const runSlash = useCallback(
    (action: () => void) => {
      if (!editor) return;
      const { from } = slashState;
      const to = editor.state.selection.from;
      editor.chain().focus().deleteRange({ from, to }).run();
      action();
      setSlashState((prev) => ({ ...prev, open: false }));
    },
    [editor, slashState]
  );

  const insertColumns = useCallback(
    (count: 2 | 3 | 4) => {
      if (!editor) return;
      const cols = Array.from({ length: count }, (_, idx) => ({
        type: 'column',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: `Coluna ${idx + 1}` }] }],
      }));
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'columns',
            attrs: { count },
            content: cols,
          },
          { type: 'paragraph' },
        ])
        .run();
    },
    [editor]
  );

  const deleteAncestorNode = useCallback(
    (nodeName: string) => {
      if (!editor) return;
      const { $from } = editor.state.selection;
      for (let d = $from.depth; d > 0; d--) {
        if ($from.node(d).type.name === nodeName) {
          const from = $from.before(d);
          const to = $from.after(d);
          editor.chain().focus().deleteRange({ from, to }).run();
          return;
        }
      }
    },
    [editor]
  );

  const insertParagraphAfterAncestor = useCallback(
    (nodeName: string) => {
      if (!editor) return;
      const { $from } = editor.state.selection;
      for (let d = $from.depth; d > 0; d--) {
        if ($from.node(d).type.name === nodeName) {
          const pos = $from.after(d);
          editor.chain().focus().insertContentAt(pos, { type: 'paragraph' }).setTextSelection(pos + 1).run();
          return;
        }
      }
    },
    [editor]
  );

  const moveCurrentBlock = useCallback(
    (direction: 'up' | 'down') => {
      if (!editor) return;
      const { state: edState, view } = editor;
      const { doc, selection } = edState;
      const $from = selection.$from;
      if ($from.depth < 1) return;

      const idx = $from.index(0);
      const childCount = doc.childCount;
      if (direction === 'up' && idx <= 0) return;
      if (direction === 'down' && idx >= childCount - 1) return;

      const currentStart = $from.before(1);
      const currentNode = doc.child(idx);
      const currentEnd = currentStart + currentNode.nodeSize;

      const tr = edState.tr;
      if (direction === 'up') {
        const prevNode = doc.child(idx - 1);
        const prevStart = currentStart - prevNode.nodeSize;
        tr.delete(currentStart, currentEnd);
        tr.insert(prevStart, currentNode);
        view.dispatch(tr);
        editor.commands.focus(prevStart + 1);
      } else {
        const nextNode = doc.child(idx + 1);
        const nextEnd = currentEnd + nextNode.nodeSize;
        tr.delete(currentStart, currentEnd);
        const insertPos = nextEnd - currentNode.nodeSize;
        tr.insert(insertPos, currentNode);
        view.dispatch(tr);
        editor.commands.focus(insertPos + 1);
      }
    },
    [editor]
  );

  const applyCustomHeading = useCallback(
    (style: CustomHeadingStyle) => {
      if (!editor) return;
      let chain = editor.chain().focus().setHeading({ level: style.level });
      if (style.color) chain = chain.setColor(style.color);
      if (style.bgColor) chain = chain.setHighlight({ color: style.bgColor });
      if (style.fontSize) chain = chain.setFontSize(style.fontSize);
      if (style.bold) chain = chain.setBold();
      chain.run();
    },
    [editor]
  );

  // Alt + ArrowUp / ArrowDown to move current block up/down
  useEffect(() => {
    if (!editor) return;
    const onAltMove = (e: KeyboardEvent) => {
      if (!editor.isFocused) return;
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        moveCurrentBlock('up');
      } else if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        moveCurrentBlock('down');
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        if (editor.isFocused) {
          e.preventDefault();
          const color = lastHighlightColorRef.current || 'var(--hl-yellow)';
          editor.chain().focus().toggleHighlight({ color }).run();
        }
      }
    };
    window.addEventListener('keydown', onAltMove);
    return () => window.removeEventListener('keydown', onAltMove);
  }, [editor, moveCurrentBlock]);

  const convertSelectionToSubpage = useCallback(() => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to) return;
    const selectedText = editor.state.doc.textBetween(from, to, ' ').trim();
    if (!selectedText) return;
    const currentDoc = useKnowledgeStore.getState().documents.find((d) => d.id === docKey);
    const created = createDocument(
      currentDoc?.spaceId ?? null,
      selectedText,
      '📄',
      currentDoc?.id ?? null,
      { navigate: false }
    );
    editor
      .chain()
      .focus()
      .deleteRange({ from, to })
      .insertContent({
        type: 'wikiLink',
        attrs: {
          targetId: created.id,
          targetType: 'document',
          fallbackLabel: created.title,
          label: created.title,
          alias: null,
        },
      })
      .run();
  }, [editor, docKey, createDocument]);

  const insertNewSubpageCard = useCallback(async () => {
    if (!editor) return;
    const title = await showPrompt({
      title: 'Nova subpágina (Cartão)',
      message: 'Digite o título da subpágina que será criada e exibida como cartão:',
      placeholder: 'Ex: Resumo de Direito Constitucional',
      confirmLabel: 'Criar e inserir',
    });
    if (!title?.trim()) return;
    const currentDoc = useKnowledgeStore.getState().documents.find((d) => d.id === docKey);
    const created = createDocument(
      currentDoc?.spaceId ?? null,
      title.trim(),
      '📄',
      currentDoc?.id ?? null,
      { navigate: false }
    );
    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'pageCard',
          attrs: {
            targetId: created.id,
            targetType: 'document',
            fallbackTitle: created.title,
            cardStyle: 'detailed',
          },
        },
        { type: 'paragraph' },
      ])
      .run();
  }, [editor, docKey, createDocument, showPrompt]);

  const promptAndEmbed = useCallback(
    async (providerKey: string, label: string, placeholderUrl: string) => {
      if (!editor) return;
      const raw = await showPrompt({
        title: `Embutir ${label}`,
        message: `Cole o link de ${label} para incorporar diretamente no documento:`,
        placeholder: placeholderUrl,
        defaultValue: placeholderUrl,
        confirmLabel: 'Embutir',
      });
      if (!raw?.trim() || raw.trim() === 'https://') return;
      const src = normalizeEmbedUrl(providerKey, raw);
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'embed',
          attrs: { src, provider: label, height: 360 },
        })
        .run();
    },
    [editor, showPrompt]
  );

  const triggerEditorAiAction = useCallback(
    async (
      actionId: EditorAiActionId,
      overrideRange?: { from: number; to: number; originalText: string }
    ) => {
      if (!editor || aiBlocked) return;
      const actionDef = EDITOR_AI_ACTIONS.find((a) => a.id === actionId);
      if (!actionDef) return;

      aiAbortRef.current?.abort();
      const abortCtrl = new AbortController();
      aiAbortRef.current = abortCtrl;

      const { from: selFrom, to: selTo } = editor.state.selection;
      const from = overrideRange ? overrideRange.from : selFrom;
      const to = overrideRange ? overrideRange.to : selTo;
      const hasSelection = to > from;
      const originalText = overrideRange
        ? overrideRange.originalText
        : hasSelection
          ? editor.state.doc.textBetween(from, to, '\n')
          : '';
      const fullDocText = editor.state.doc.textBetween(
        0,
        Math.min(
          editor.state.doc.content.size,
          from > 0 && actionId === 'continue' ? from : editor.state.doc.content.size
        ),
        '\n'
      );

      setBubblePopover(null);
      setAiSession({
        action: actionDef,
        originalText,
        from,
        to,
        hasSelection,
        generatedText: '',
        isStreaming: true,
        error: null,
      });

      try {
        const final = await runEditorAiActionStream({
          actionId,
          selectedText: originalText,
          surroundingContext: fullDocText,
          privacyBlocked: aiBlocked,
          signal: abortCtrl.signal,
          onChunk: (_delta, accumulated) => {
            setAiSession((prev) => (prev ? { ...prev, generatedText: accumulated } : prev));
          },
        });
        setAiSession((prev) =>
          prev ? { ...prev, generatedText: final, isStreaming: false } : prev
        );
      } catch (err) {
        if (abortCtrl.signal.aborted) {
          setAiSession((prev) => (prev ? { ...prev, isStreaming: false } : prev));
          return;
        }
        const msg = err instanceof Error ? err.message : 'Erro ao gerar texto com IA.';
        setAiSession((prev) =>
          prev ? { ...prev, isStreaming: false, error: msg } : prev
        );
      }
    },
    [editor, aiBlocked]
  );

  const allSlashItems: SlashItem[] = useMemo(() => {
    if (!editor) return [];

    const aiSlashItems: SlashItem[] = aiBlocked
      ? []
      : EDITOR_AI_ACTIONS.map((a) => ({
          id: `ai-${a.id}`,
          group: '✨ Inteligência Artificial (IA)',
          label: `IA: ${a.label}`,
          keywords: `ia ai ${a.keywords}`,
          icon: <Sparkles size={15} style={{ color: 'var(--accent)' }} />,
          command: () => {
            void triggerEditorAiAction(a.id);
          },
        }));

    const customHeadingItems: SlashItem[] = customHeadings.map((ch) => ({
      id: `custom-h-${ch.id}`,
      group: 'Títulos (H1–H4)',
      label: `${ch.name} (H${ch.level})`,
      keywords: `titulo personalizado heading custom h${ch.level}`,
      icon: (
        <span
          className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold"
          style={{ color: ch.color, background: ch.bgColor || 'var(--bg-subtle)' }}
        >
          H{ch.level}
        </span>
      ),
      command: () => applyCustomHeading(ch),
    }));

    const items: SlashItem[] = [
      // 1. Inteligência Artificial
      ...aiSlashItems,

      // 2. Títulos (H1–H4 + Personalizados)
      {
        id: 'h1',
        group: 'Títulos (H1–H4)',
        label: 'Título 1 (H1)',
        keywords: 'titulo heading h1',
        icon: <Heading1 size={15} />,
        command: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        id: 'h2',
        group: 'Títulos (H1–H4)',
        label: 'Título 2 (H2)',
        keywords: 'titulo heading h2',
        icon: <Heading2 size={15} />,
        command: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: 'h3',
        group: 'Títulos (H1–H4)',
        label: 'Título 3 (H3)',
        keywords: 'titulo heading h3',
        icon: <Heading3 size={15} />,
        command: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        id: 'h4',
        group: 'Títulos (H1–H4)',
        label: 'Título 4 (H4)',
        keywords: 'titulo heading h4',
        icon: <Heading4 size={15} />,
        command: () => editor.chain().focus().toggleHeading({ level: 4 }).run(),
      },
      ...customHeadingItems,

      // 3. Texto & Listas
      {
        id: 'bullet',
        group: 'Texto & Listas',
        label: 'Lista com Marcadores',
        keywords: 'lista marcadores bulleted texto',
        icon: <List size={15} />,
        command: () => editor.chain().focus().toggleBulletList().run(),
      },
      {
        id: 'ordered',
        group: 'Texto & Listas',
        label: 'Lista Numerada',
        keywords: 'lista numerada ordered texto',
        icon: <ListOrdered size={15} />,
        command: () => editor.chain().focus().toggleOrderedList().run(),
      },
      {
        id: 'checklist',
        group: 'Texto & Listas',
        label: 'Lista de Tarefas (Checklist)',
        keywords: 'todo tarefa checkbox checklist texto',
        icon: <CheckSquare size={15} />,
        command: () => editor.chain().focus().toggleTaskList().run(),
      },
      {
        id: 'quote',
        group: 'Texto & Listas',
        label: 'Citação (Quote)',
        keywords: 'citacao blockquote quote texto',
        icon: <Quote size={15} />,
        command: () => editor.chain().focus().toggleBlockquote().run(),
      },
      {
        id: 'divider',
        group: 'Texto & Listas',
        label: 'Linha Divisória',
        keywords: 'linha divisoria hr divider texto',
        icon: <Minus size={15} />,
        command: () => editor.chain().focus().setHorizontalRule().run(),
      },
      {
        id: 'text-table',
        group: 'Texto & Listas',
        label: 'Tabela de Texto',
        keywords: 'tabela grid table texto',
        icon: <Table2 size={15} />,
        command: () =>
          editor
            .chain()
            .focus()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run(),
      },
      {
        id: 'code-block',
        group: 'Texto & Listas',
        label: 'Bloco de Código',
        keywords: 'codigo snippet code texto',
        icon: <FileCode2 size={15} />,
        command: () => editor.chain().focus().toggleCodeBlock().run(),
      },
      {
        id: 'code-mermaid',
        group: 'Texto & Listas',
        label: 'Diagrama Mermaid',
        keywords: 'diagrama flowchart mermaid codigo',
        icon: <Workflow size={15} />,
        command: () => {
          if (onOpenMermaid) {
            onOpenMermaid();
          } else {
            editor
              .chain()
              .focus()
              .insertContent('<pre><code>flowchart LR\n  A[Inicio] --&gt; B[Fim]</code></pre>')
              .run();
          }
        },
      },
      {
        id: 'inline-eq',
        group: 'Texto & Listas',
        label: 'Equação Inline',
        keywords: 'formula math latex equacao texto',
        icon: <Sigma size={15} />,
        command: async () => {
          const eq = await showPrompt({
            title: 'Equação Inline',
            placeholder: 'Ex: E = mc²',
            defaultValue: 'E = mc²',
            confirmLabel: 'Inserir',
          });
          if (eq) editor.chain().focus().insertContent(`<code>${eq}</code> `).run();
        },
      },
      {
        id: 'block-eq',
        group: 'Texto & Listas',
        label: 'Equação em Bloco',
        keywords: 'formula math latex equacao bloco texto',
        icon: <Sigma size={15} />,
        command: async () => {
          const eq = await showPrompt({
            title: 'Equação em Bloco',
            placeholder: 'Ex: ∑ xᵢ / n',
            defaultValue: 'E = mc²',
            confirmLabel: 'Inserir',
          });
          if (eq) {
            editor
              .chain()
              .focus()
              .insertContent({
                type: 'blockEquation',
                content: [{ type: 'text', text: eq }],
              })
              .run();
          }
        },
      },
      {
        id: 'emoji',
        group: 'Texto & Listas',
        label: 'Emoji',
        keywords: 'icone smile emoji texto',
        icon: <Smile size={15} />,
        command: async () => {
          const picked = await showPrompt({
            title: 'Inserir Emoji',
            placeholder: '🚀',
            defaultValue: '🚀',
            confirmLabel: 'Inserir',
          });
          if (picked) editor.chain().focus().insertContent(`${picked} `).run();
        },
      },

      // 4. Destaques, Callouts & Toggle
      {
        id: 'toggle-block',
        group: 'Destaques & Callouts',
        label: 'Toggle / Seção Recolhível',
        keywords: 'expandir recolher recolhivel detalhes acordeao toggle collapse',
        icon: <ChevronRight size={15} />,
        command: () =>
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'toggleBlock',
                attrs: { open: true },
                content: [
                  { type: 'toggleSummary', content: [{ type: 'text', text: 'Título da seção recolhível' }] },
                  { type: 'toggleContent', content: [{ type: 'paragraph' }] },
                ],
              },
              { type: 'paragraph' },
            ])
            .run(),
      },
      {
        id: 'callout',
        group: 'Destaques & Callouts',
        label: 'Callout — Informação',
        keywords: 'aviso destaque box callout info nota',
        icon: <MessageSquareQuote size={15} style={{ color: 'var(--callout-info-border)' }} />,
        command: () =>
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
            .run(),
      },
      {
        id: 'callout-tip',
        group: 'Destaques & Callouts',
        label: 'Callout — Dica / Insight',
        keywords: 'dica tip insight callout verde',
        icon: <Lightbulb size={15} style={{ color: 'var(--callout-tip-border)' }} />,
        command: () =>
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'callout',
                attrs: { variant: 'tip', icon: 'tip' },
                content: [{ type: 'paragraph' }],
              },
              { type: 'paragraph' },
            ])
            .run(),
      },
      {
        id: 'callout-warning',
        group: 'Destaques & Callouts',
        label: 'Callout — Atenção',
        keywords: 'atencao warning alerta cuidado callout amarelo',
        icon: <AlertTriangle size={15} style={{ color: 'var(--callout-warning-border)' }} />,
        command: () =>
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'callout',
                attrs: { variant: 'warning', icon: 'warning' },
                content: [{ type: 'paragraph' }],
              },
              { type: 'paragraph' },
            ])
            .run(),
      },
      {
        id: 'callout-danger',
        group: 'Destaques & Callouts',
        label: 'Callout — Crítico / Alerta',
        keywords: 'critico danger perigo erro alerta vermelho callout',
        icon: <ShieldAlert size={15} style={{ color: 'var(--callout-danger-border)' }} />,
        command: () =>
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'callout',
                attrs: { variant: 'danger', icon: 'danger' },
                content: [{ type: 'paragraph' }],
              },
              { type: 'paragraph' },
            ])
            .run(),
      },
      {
        id: 'callout-note',
        group: 'Destaques & Callouts',
        label: 'Callout — Resumo / Nota',
        keywords: 'resumo note citacao cinza callout',
        icon: <BookOpen size={15} style={{ color: 'var(--callout-note-border)' }} />,
        command: () =>
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'callout',
                attrs: { variant: 'note', icon: 'note' },
                content: [{ type: 'paragraph' }],
              },
              { type: 'paragraph' },
            ])
            .run(),
      },
      {
        id: 'callout-law',
        group: 'Destaques & Callouts',
        label: 'Callout — Norma / Artigo',
        keywords: 'norma lei artigo law jurisprudencia roxo indigo callout',
        icon: <Scale size={15} style={{ color: 'var(--callout-law-border)' }} />,
        command: () =>
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'callout',
                attrs: { variant: 'law', icon: 'law' },
                content: [{ type: 'paragraph' }],
              },
              { type: 'paragraph' },
            ])
            .run(),
      },

      // 5. Layout & Colunas
      {
        id: 'cols-2',
        group: 'Layout & Colunas',
        label: '2 Colunas',
        keywords: 'colunas columns layout 2',
        icon: <Columns2 size={15} />,
        command: () => insertColumns(2),
      },
      {
        id: 'cols-3',
        group: 'Layout & Colunas',
        label: '3 Colunas',
        keywords: 'colunas columns layout 3',
        icon: <Columns3 size={15} />,
        command: () => insertColumns(3),
      },
      {
        id: 'cols-4',
        group: 'Layout & Colunas',
        label: '4 Colunas',
        keywords: 'colunas columns layout 4',
        icon: <LayoutGrid size={15} />,
        command: () => insertColumns(4),
      },

      // 6. Páginas, Links & Bases
      {
        id: 'page-card-new',
        group: 'Páginas & Bases',
        label: 'Cartão de Subpágina (Criar nova)',
        keywords: 'subpagina cartao card pagina moc craft',
        icon: <CreditCard size={15} />,
        command: () => {
          insertNewSubpageCard();
        },
      },
      {
        id: 'page-card-existing',
        group: 'Páginas & Bases',
        label: 'Cartão de Página Existente',
        keywords: 'vincular cartao card link subpagina entidade',
        icon: <FilePlus2 size={15} />,
        command: () => {
          setPageCardQuery('');
          setPageCardPickerOpen(true);
        },
      },
      {
        id: 'database-chart',
        group: 'Páginas & Bases',
        label: 'Gráfico de Base de Dados',
        keywords: 'grafico chart barras linha rosca donut progresso kpi base database',
        icon: <Sigma size={15} style={{ color: 'var(--accent)' }} />,
        command: () => {
          const firstDb = useDatabaseStore.getState().databases[0];
          const firstSelect = firstDb?.fields.find((f) => f.type === 'select');
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'databaseChart',
                attrs: {
                  databaseId: firstDb?.id || '',
                  chartType: 'bar',
                  groupByPropertyId: firstSelect?.id || 'none',
                  metric: 'count',
                  title: firstDb ? `${firstDb.name}` : '',
                },
              },
              { type: 'paragraph' },
            ])
            .run();
        },
      },
      {
        id: 'mention-entity',
        group: 'Páginas & Bases',
        label: 'Vincular Nota ou Entidade ([[)',
        keywords: 'entidade link backlink [[ wikilink',
        icon: <DbIcon size={15} />,
        command: () => {
          editor.chain().focus().insertContent('[[').run();
        },
      },
      {
        id: 'mention-person',
        group: 'Páginas & Bases',
        label: 'Mencionar Pessoa (@)',
        keywords: 'pessoa usuario @ mention',
        icon: <AtSign size={15} />,
        command: async () => {
          const person = await showPrompt({
            title: 'Mencionar Pessoa',
            placeholder: 'Nome da pessoa...',
            defaultValue: 'Daniel',
            confirmLabel: 'Mencionar',
          });
          if (person?.trim()) {
            editor.chain().focus().insertContent(`<code>@${person.trim()}</code> `).run();
          }
        },
      },
      {
        id: 'document',
        group: 'Páginas & Bases',
        label: 'Criar Sub-documento',
        keywords: 'subdocumento pagina nested document',
        icon: <FileText size={15} />,
        command: async () => {
          if (onCreateSubDocument) {
            onCreateSubDocument();
          } else {
            const title = await showPrompt({
              title: 'Novo Documento',
              placeholder: 'Título do documento...',
              defaultValue: 'Sub-documento',
              confirmLabel: 'Criar',
            });
            if (title?.trim()) {
              createDocument(useKnowledgeStore.getState().spaces[0]?.id ?? null, title.trim());
            }
          }
        },
      },
      {
        id: 'embed-view',
        group: 'Páginas & Bases',
        label: 'Embutir View de Base',
        keywords: 'view database tabela board embed',
        icon: <Table2 size={15} />,
        command: async () => {
          const views = useDatabaseStore.getState().views;
          if (views.length === 0) return;
          const chosenId = await showSelect({
            title: 'Embutir View no Documento',
            message: 'Escolha uma View existente do seu workspace:',
            options: views.map((v) => ({
              value: v.id,
              label: v.name,
              subtitle: v.type.toUpperCase(),
            })),
          });
          const chosen = views.find((v) => v.id === chosenId);
          if (chosen) {
            editor
              .chain()
              .focus()
              .insertContent({
                type: 'callout',
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      {
                        type: 'text',
                        text: `📊 Embedded View: ${chosen.name} (${chosen.type.toUpperCase()})`,
                      },
                    ],
                  },
                ],
              })
              .run();
          }
        },
      },

      // 7. Mídia & Arquivos
      {
        id: 'image-upload',
        group: 'Mídia & Arquivos',
        label: 'Imagem (Enviar do PC / Celular)',
        keywords: 'imagem foto upload print png jpg evidencia midia',
        icon: <ImageIcon size={15} />,
        command: () => {
          imageUploadInputRef.current?.click();
        },
      },
      {
        id: 'pdf-upload',
        group: 'Mídia & Arquivos',
        label: 'PDF / Arquivo (com SHA-256)',
        keywords: 'pdf arquivo anexo evidencia inquerito documento upload midia',
        icon: <Paperclip size={15} />,
        command: () => {
          fileUploadInputRef.current?.click();
        },
      },
      {
        id: 'image',
        group: 'Mídia & Arquivos',
        label: 'Imagem por URL',
        keywords: 'foto imagem img url midia',
        icon: <ImageIcon size={15} />,
        command: async () => {
          const url = await showPrompt({
            title: 'Inserir Imagem',
            message: 'Cole a URL da imagem (PNG, JPG, WebP, GIF):',
            placeholder: 'https://...',
            defaultValue: 'https://',
            confirmLabel: 'Inserir',
          });
          if (url && url !== 'https://') {
            editor.chain().focus().setImage({ src: url }).run();
          }
        },
      },
      {
        id: 'video',
        group: 'Mídia & Arquivos',
        label: 'Vídeo',
        keywords: 'mp4 youtube vimeo video midia',
        icon: <Video size={15} />,
        command: () => promptAndEmbed('video', 'Video', 'https://www.youtube.com/watch?v='),
      },
      {
        id: 'file',
        group: 'Mídia & Arquivos',
        label: 'Referência rápida de Arquivo',
        keywords: 'anexo arquivo pdf file midia',
        icon: <Paperclip size={15} />,
        command: async () => {
          const name = await showPrompt({
            title: 'Anexar Referência de Arquivo',
            placeholder: 'documento.pdf',
            defaultValue: 'documento.pdf',
            confirmLabel: 'Inserir',
          });
          if (name?.trim()) {
            editor.chain().focus().insertContent(`<code>📎 ${name.trim()}</code> `).run();
          }
        },
      },

      // 8. Embeds & Apps
      {
        id: 'embed',
        group: 'Embeds & Apps',
        label: 'Embed (URL)',
        keywords: 'iframe url site embed',
        icon: <Globe size={15} />,
        command: () => promptAndEmbed('generic', 'Embed', 'https://'),
      },
      {
        id: 'youtube',
        group: 'Embeds & Apps',
        label: 'YouTube',
        keywords: 'video yt youtube embed',
        icon: <PlaySquare size={15} className="text-red-500" />,
        command: () => promptAndEmbed('youtube', 'YouTube', 'https://www.youtube.com/watch?v='),
      },
      {
        id: 'loom',
        group: 'Embeds & Apps',
        label: 'Loom',
        keywords: 'video gravacao loom embed',
        icon: <Video size={15} className="text-indigo-500" />,
        command: () => promptAndEmbed('loom', 'Loom', 'https://www.loom.com/share/'),
      },
      {
        id: 'figma',
        group: 'Embeds & Apps',
        label: 'Figma',
        keywords: 'design prototipo ui figma embed',
        icon: <Figma size={15} className="text-purple-500" />,
        command: () => promptAndEmbed('figma', 'Figma', 'https://www.figma.com/file/'),
      },
      {
        id: 'miro',
        group: 'Embeds & Apps',
        label: 'Miro',
        keywords: 'whiteboard quadro miro embed',
        icon: <Share2 size={15} className="text-amber-500" />,
        command: () => promptAndEmbed('miro', 'Miro', 'https://miro.com/app/live-embed/'),
      },
      {
        id: 'gmap',
        group: 'Embeds & Apps',
        label: 'Google Maps',
        keywords: 'mapa localizacao maps embed',
        icon: <MapPin size={15} className="text-emerald-500" />,
        command: () => promptAndEmbed('gmap', 'Google Map', 'São Paulo, Brazil'),
      },
      {
        id: 'tweet',
        group: 'Embeds & Apps',
        label: 'Tweet / X',
        keywords: 'x twitter post embed',
        icon: <Globe size={15} className="text-sky-500" />,
        command: () => promptAndEmbed('tweet', 'Tweet', 'https://x.com/'),
      },
      {
        id: 'mixpanel',
        group: 'Embeds & Apps',
        label: 'Mixpanel',
        keywords: 'analytics metricas mixpanel embed',
        icon: <BarChart2 size={15} className="text-violet-500" />,
        command: () => promptAndEmbed('mixpanel', 'Mixpanel', 'https://mixpanel.com/'),
      },
      {
        id: 'gdrive',
        group: 'Embeds & Apps',
        label: 'Google Drive',
        keywords: 'docs sheets slides drive embed',
        icon: <HardDrive size={15} className="text-blue-500" />,
        command: () => promptAndEmbed('gdrive', 'Google Drive', 'https://drive.google.com/file/d/'),
      },
      {
        id: 'app',
        group: 'Embeds & Apps',
        label: 'Web App',
        keywords: 'webapp custom embed',
        icon: <AppWindow size={15} />,
        command: () => promptAndEmbed('app', 'App', 'https://'),
      },
    ];

    // 9. Cor do Texto
    for (const tc of TEXT_COLORS) {
      items.push({
        id: `color-${tc.name}`,
        group: 'Cor do Texto',
        label: tc.name,
        keywords: 'cor texto color',
        icon: (
          <span
            className="w-5 h-5 rounded border border-[var(--border-subtle)] flex items-center justify-center text-[11px] font-bold"
            style={{ color: tc.swatch }}
          >
            A
          </span>
        ),
        command: () => {
          if (tc.color) editor.chain().focus().setColor(tc.color).run();
          else editor.chain().focus().unsetColor().run();
        },
      });
    }

    // 10. Cor de Fundo / Destaque
    for (const bg of BG_COLORS) {
      items.push({
        id: `bg-${bg.name}`,
        group: 'Cor de Fundo',
        label: bg.name,
        keywords: 'cor fundo highlight background marca texto',
        icon: (
          <span
            className="w-5 h-5 rounded border border-[var(--border-subtle)] flex items-center justify-center text-[11px] font-bold"
            style={{ background: bg.swatch === 'transparent' ? 'var(--bg-canvas)' : bg.swatch }}
          >
            A
          </span>
        ),
        command: () => {
          if (bg.color) editor.chain().focus().setHighlight({ color: bg.color }).run();
          else editor.chain().focus().unsetHighlight().run();
        },
      });
    }

    return items;
  }, [
    editor,
    insertColumns,
    promptAndEmbed,
    onOpenMermaid,
    onCreateSubDocument,
    createDocument,
    showPrompt,
    showSelect,
    customHeadings,
    applyCustomHeading,
  ]);

  const filteredSlashItems = useMemo(() => {
    const q = slashState.query.trim().toLowerCase();
    if (!q) return allSlashItems;
    return allSlashItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.keywords?.toLowerCase().includes(q) ?? false)
    );
  }, [allSlashItems, slashState.query]);

  interface SlashCategory {
    id: string;
    label: string;
    icon: React.ReactNode;
    items: SlashItem[];
  }

  const slashCategories = useMemo<SlashCategory[]>(() => {
    const defs: Array<{ id: string; label: string; groups: string[]; icon: React.ReactNode }> = [
      {
        id: 'ask-ia',
        label: 'Ask IA',
        groups: ['✨ Inteligência Artificial (IA)'],
        icon: <Sparkles size={15} style={{ color: 'var(--accent)' }} />,
      },
      {
        id: 'headings',
        label: 'Títulos (H1–H4)',
        groups: ['Títulos (H1–H4)'],
        icon: <Heading1 size={15} />,
      },
      {
        id: 'text',
        label: 'Texto & Listas',
        groups: ['Texto & Listas'],
        icon: <List size={15} />,
      },
      {
        id: 'callouts',
        label: 'Destaques & Callouts',
        groups: ['Destaques & Callouts'],
        icon: <Lightbulb size={15} />,
      },
      {
        id: 'layout',
        label: 'Layout & Colunas',
        groups: ['Layout & Colunas'],
        icon: <Columns2 size={15} />,
      },
      {
        id: 'pages',
        label: 'Páginas & Bases',
        groups: ['Páginas & Bases'],
        icon: <FilePlus2 size={15} />,
      },
      {
        id: 'media',
        label: 'Mídia & Arquivos',
        groups: ['Mídia & Arquivos'],
        icon: <ImageIcon size={15} />,
      },
      {
        id: 'embeds',
        label: 'Embeds & Apps',
        groups: ['Embeds & Apps'],
        icon: <Globe size={15} />,
      },
      {
        id: 'colors',
        label: 'Cores',
        groups: ['Cor do Texto', 'Cor de Fundo'],
        icon: <Highlighter size={15} />,
      },
    ];

    return defs
      .map((d) => ({
        id: d.id,
        label: d.label,
        icon: d.icon,
        items: allSlashItems.filter((it) => d.groups.includes(it.group)),
      }))
      .filter((c) => c.items.length > 0);
  }, [allSlashItems]);

  const isSlashSearchMode = slashState.query.trim().length > 0;
  const activeSlashCategoryObj = useMemo(
    () => slashCategories.find((c) => c.id === slashActiveCat) ?? null,
    [slashCategories, slashActiveCat]
  );

  // Reset submenu state whenever slash menu opens/closes or switches to search mode
  useEffect(() => {
    if (!slashState.open) {
      setSlashActiveCat(null);
      setSlashSubFocused(false);
      setSlashSubIndex(0);
      setMobileExpandedSlashCat(null);
    } else if (!isSlashSearchMode && slashCategories.length > 0) {
      setSlashIndex(0);
      setSlashActiveCat(null);
      setSlashSubFocused(false);
      setSlashSubIndex(0);
    }
  }, [slashState.open, isSlashSearchMode, slashCategories.length]);

  // Close Slash / Wiki menus when clicking outside
  useEffect(() => {
    if (!slashState.open && !wikiState.open) return;
    const onPointerDown = (e: MouseEvent | PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (slashState.open && !isMobile && !target?.closest?.('[data-slash-menu="true"]')) {
        setSlashState((p) => (p.open ? { ...p, open: false } : p));
      }
      if (wikiState.open && !target?.closest?.('[data-wiki-menu="true"]')) {
        setWikiState((p) => (p.open ? { ...p, open: false } : p));
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [slashState.open, wikiState.open, isMobile]);

  // Keep active slash item scrolled into view
  useEffect(() => {
    if (!slashState.open || !slashListRef.current) return;
    const activeEl = slashListRef.current.querySelector(`[data-slash-idx="${slashIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [slashIndex, slashState.open]);

  // Keyboard navigation for Slash and Wiki menus
  useEffect(() => {
    if (!slashState.open && !wikiState.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (wikiState.open) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setWikiState((p) => ({ ...p, open: false }));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setWikiIndex((i) => (wikiCandidates.length ? (i + 1) % wikiCandidates.length : 0));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setWikiIndex((i) =>
            wikiCandidates.length ? (i - 1 + wikiCandidates.length) % wikiCandidates.length : 0
          );
        } else if (e.key === 'Enter' && wikiCandidates[wikiIndex]) {
          e.preventDefault();
          insertWikiLink(wikiCandidates[wikiIndex]);
        }
        return;
      }

      if (slashState.open) {
        if (!isSlashSearchMode && !isMobile) {
          // Categorized hover/submenu mode
          if (e.key === 'Escape') {
            e.preventDefault();
            if (slashSubFocused) {
              setSlashSubFocused(false);
            } else {
              setSlashState((p) => ({ ...p, open: false }));
            }
          } else if (e.key === 'ArrowLeft') {
            if (slashSubFocused) {
              e.preventDefault();
              setSlashSubFocused(false);
            }
          } else if (e.key === 'ArrowRight') {
            const cat = slashCategories[slashIndex];
            if (cat) {
              e.preventDefault();
              setSlashActiveCat(cat.id);
              setSlashSubFocused(true);
              setSlashSubIndex(0);
            }
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (slashSubFocused && activeSlashCategoryObj) {
              setSlashSubIndex((i) => (i + 1) % activeSlashCategoryObj.items.length);
            } else {
              setSlashIndex((i) => {
                const next = slashCategories.length ? (i + 1) % slashCategories.length : 0;
                const nextCat = slashCategories[next];
                if (nextCat && slashActiveCat) setSlashActiveCat(nextCat.id);
                return next;
              });
            }
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (slashSubFocused && activeSlashCategoryObj) {
              setSlashSubIndex(
                (i) => (i - 1 + activeSlashCategoryObj.items.length) % activeSlashCategoryObj.items.length
              );
            } else {
              setSlashIndex((i) => {
                const prev = slashCategories.length
                  ? (i - 1 + slashCategories.length) % slashCategories.length
                  : 0;
                const prevCat = slashCategories[prev];
                if (prevCat && slashActiveCat) setSlashActiveCat(prevCat.id);
                return prev;
              });
            }
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (slashSubFocused && activeSlashCategoryObj?.items[slashSubIndex]) {
              runSlash(activeSlashCategoryObj.items[slashSubIndex].command);
            } else if (slashCategories[slashIndex]) {
              setSlashActiveCat(slashCategories[slashIndex].id);
              setSlashSubFocused(true);
              setSlashSubIndex(0);
            }
          }
          return;
        }

        // Search/filtered flat mode
        if (e.key === 'Escape') {
          e.preventDefault();
          setSlashState((p) => ({ ...p, open: false }));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSlashIndex((i) =>
            filteredSlashItems.length ? (i + 1) % filteredSlashItems.length : 0
          );
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSlashIndex((i) =>
            filteredSlashItems.length
              ? (i - 1 + filteredSlashItems.length) % filteredSlashItems.length
              : 0
          );
        } else if (e.key === 'Enter' && filteredSlashItems[slashIndex]) {
          e.preventDefault();
          runSlash(filteredSlashItems[slashIndex].command);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    slashState.open,
    isSlashSearchMode,
    isMobile,
    slashCategories,
    slashActiveCat,
    activeSlashCategoryObj,
    slashSubFocused,
    slashSubIndex,
    filteredSlashItems,
    slashIndex,
    runSlash,
    wikiState.open,
    wikiCandidates,
    wikiIndex,
    insertWikiLink,
  ]);

  // Ctrl+D shortcut to duplicate the current top-level block under the cursor
  useEffect(() => {
    const onDuplicateShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'd') {
        if (!editor || !editor.isFocused) return;
        const { $from } = editor.state.selection;
        const depth = Math.min($from.depth, 1);
        if (depth < 1) return;
        const pos = $from.before(depth);
        const node = editor.state.doc.nodeAt(pos);
        if (!node) return;
        e.preventDefault();
        const insertPos = pos + node.nodeSize;
        const tr = editor.state.tr.insert(insertPos, node.copy(node.content));
        editor.view.dispatch(tr);
      }
    };
    window.addEventListener('keydown', onDuplicateShortcut);
    return () => window.removeEventListener('keydown', onDuplicateShortcut);
  }, [editor]);

  // Ctrl+Alt+M shortcut to open Inline Comment on current selection or block
  useEffect(() => {
    const onCommentShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'm') {
        if (!editor || !editor.isFocused) return;
        e.preventDefault();
        const { from, to } = editor.state.selection;
        let quote = '';
        let rFrom = from;
        let rTo = to;
        if (from !== to) {
          quote = editor.state.doc.textBetween(from, to, ' ');
        } else {
          const $from = editor.state.selection.$from;
          const depth = $from.depth >= 1 ? 1 : 0;
          if (depth >= 1) {
            rFrom = $from.start(1);
            rTo = $from.end(1);
            quote = editor.state.doc.textBetween(rFrom, rTo, ' ');
          }
        }
        const coords = editor.view.coordsAtPos(rFrom);
        setPendingComment({ quote: quote.trim() || 'Bloco comentado', from: rFrom, to: rTo });
        setActiveCommentId(null);
        setCommentsPos({ top: coords.bottom + 8, left: coords.left });
        setCommentsOpen(true);
      }
    };
    window.addEventListener('keydown', onCommentShortcut);
    return () => window.removeEventListener('keydown', onCommentShortcut);
  }, [editor]);

  // Helper: get all visible top-level blocks with their DOM rects
  const getTopLevelBlocks = useCallback(() => {
    if (!editor || !containerRef.current) return [];
    const containerRect = containerRef.current.getBoundingClientRect();
    const list: {
      index: number;
      pos: number;
      size: number;
      top: number;
      height: number;
      clientTop: number;
      clientBottom: number;
      nodeType: string;
      isHeadingCollapsed?: boolean;
    }[] = [];
    let pos = 0;
    let index = 0;
    editor.state.doc.forEach((node) => {
      const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
      if (dom && dom.getBoundingClientRect && !dom.classList?.contains('zurea-folded-hidden')) {
        const r = dom.getBoundingClientRect();
        if (r.height > 0) {
          list.push({
            index,
            pos,
            size: node.nodeSize,
            top: r.top - containerRect.top,
            height: r.height,
            clientTop: r.top,
            clientBottom: r.bottom,
            nodeType: node.type.name,
            isHeadingCollapsed: node.type.name === 'heading' ? Boolean(node.attrs.collapsed) : undefined,
          });
        }
      }
      pos += node.nodeSize;
      index += 1;
    });
    return list;
  }, [editor]);

  const handleContainerMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!editor || blockMenu || draggingBlockIdx !== null) return;
      const blocks = getTopLevelBlocks();
      const match = blocks.find((b) => e.clientY >= b.clientTop - 4 && e.clientY <= b.clientBottom + 4);
      if (match) {
        setHoveredBlock((prev) =>
          prev && prev.pos === match.pos && Math.abs(prev.top - match.top) < 1
            ? prev
            : {
                index: match.index,
                pos: match.pos,
                size: match.size,
                top: match.top,
                height: match.height,
                nodeType: match.nodeType,
                isHeadingCollapsed: match.isHeadingCollapsed,
              }
        );
      }
    },
    [editor, blockMenu, draggingBlockIdx, getTopLevelBlocks]
  );

  // On mobile / touch, keep the enlarged ⋮⋮ handle aligned to the active block automatically
  useEffect(() => {
    if (!editor || !isMobile) return;
    const syncActiveBlockHandle = () => {
      if (blockMenu || draggingBlockIdx !== null) return;
      const { $from } = editor.state.selection;
      if ($from.depth < 1) return;
      const topPos = $from.before(1);
      const blocks = getTopLevelBlocks();
      const match = blocks.find((b) => b.pos === topPos);
      if (match) {
        setHoveredBlock((prev) =>
          prev && prev.pos === match.pos && Math.abs(prev.top - match.top) < 1
            ? prev
            : {
                index: match.index,
                pos: match.pos,
                size: match.size,
                top: match.top,
                height: match.height,
                nodeType: match.nodeType,
                isHeadingCollapsed: match.isHeadingCollapsed,
              }
        );
      }
    };
    editor.on('selectionUpdate', syncActiveBlockHandle);
    editor.on('focus', syncActiveBlockHandle);
    return () => {
      editor.off('selectionUpdate', syncActiveBlockHandle);
      editor.off('focus', syncActiveBlockHandle);
    };
  }, [editor, isMobile, blockMenu, draggingBlockIdx, getTopLevelBlocks]);

  const moveBlockToIndex = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (!editor) return;
      const { doc } = editor.state;
      if (fromIdx < 0 || fromIdx >= doc.childCount) return;
      if (toIdx < 0 || toIdx > doc.childCount) return;
      if (fromIdx === toIdx || fromIdx + 1 === toIdx) return;

      let fromPos = 0;
      for (let i = 0; i < fromIdx; i++) fromPos += doc.child(i).nodeSize;
      const node = doc.child(fromIdx);

      let insertPos = 0;
      for (let i = 0; i < toIdx; i++) insertPos += doc.child(i).nodeSize;

      const tr = editor.state.tr;
      if (toIdx > fromIdx) {
        tr.insert(insertPos, node);
        tr.delete(fromPos, fromPos + node.nodeSize);
      } else {
        tr.delete(fromPos, fromPos + node.nodeSize);
        tr.insert(insertPos, node);
      }
      editor.view.dispatch(tr.scrollIntoView());
    },
    [editor]
  );

  const handleContainerDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (draggingBlockIdx === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const blocks = getTopLevelBlocks();
      if (blocks.length === 0) return;

      let targetIndex = blocks[blocks.length - 1].index + 1;
      let lineTop = blocks[blocks.length - 1].top + blocks[blocks.length - 1].height + 2;

      for (const b of blocks) {
        const mid = (b.clientTop + b.clientBottom) / 2;
        if (e.clientY < mid) {
          targetIndex = b.index;
          lineTop = b.top - 2;
          break;
        }
      }
      setDropIndicator({ targetIndex, top: lineTop });
    },
    [draggingBlockIdx, getTopLevelBlocks]
  );

  const insertImageFile = useCallback(
    (file: File) => {
      if (!editor) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (dataUrl) {
          editor.chain().focus().setImage({ src: dataUrl, alt: file.name }).run();
        }
      };
      reader.readAsDataURL(file);
    },
    [editor]
  );

  const insertAttachmentFile = useCallback(
    async (file: File) => {
      if (!editor) return;
      if (file.type.startsWith('image/')) {
        insertImageFile(file);
        return;
      }
      const attachId = uid('ev');
      const meta = await saveAttachmentBlob(attachId, file);
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'attachment',
            attrs: {
              attachId,
              fileName: file.name,
              mimeType: meta.mimeType,
              sizeBytes: meta.sizeBytes,
              sha256: meta.sha256,
            },
          },
          { type: 'paragraph' },
        ])
        .run();
    },
    [editor, insertImageFile]
  );

  const handleContainerDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      // 1. Handle external file drop (Image / PDF / Audio / Video) into the note!
      if (draggingBlockIdx === null && e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        for (const file of Array.from(e.dataTransfer.files)) {
          await insertAttachmentFile(file);
        }
        return;
      }
      if (draggingBlockIdx === null) return;
      e.preventDefault();
      if (dropIndicator) {
        moveBlockToIndex(draggingBlockIdx, dropIndicator.targetIndex);
      }
      setDraggingBlockIdx(null);
      setDropIndicator(null);
    },
    [draggingBlockIdx, dropIndicator, moveBlockToIndex, insertAttachmentFile]
  );

  const handleContainerPaste = useCallback(
    async (e: React.ClipboardEvent<HTMLDivElement>) => {
      const files = e.clipboardData?.files;
      if (!files || files.length === 0) return;
      const imageOrPdf = Array.from(files).filter(
        (f) => f.type.startsWith('image/') || f.type === 'application/pdf'
      );
      if (imageOrPdf.length === 0) return;
      e.preventDefault();
      for (const file of imageOrPdf) {
        await insertAttachmentFile(file);
      }
    },
    [insertAttachmentFile]
  );

  const createEntityFromText = useCallback(
    async (rawText: string) => {
      const databases = useDatabaseStore.getState().databases;
      if (databases.length === 0) {
        await showAlert({
          title: 'Nenhum Banco de Dados',
          message: 'Crie um Banco de Dados em algum Espaço primeiro para transformar blocos em entidades.',
        });
        return;
      }
      const cleanTitle = rawText.trim().slice(0, 120) || 'Nova Entidade';
      const dbId = await showSelect({
        title: 'Criar Entidade a partir do texto',
        message: `Escolha em qual Banco de Dados criar "${cleanTitle}":`,
        options: databases.map((db) => ({
          value: db.id,
          label: `${db.icon || '🗄️'} ${db.name}`,
        })),
      });
      if (!dbId) return;
      const created = createEntity(dbId, cleanTitle);
      const db = databases.find((d) => d.id === dbId);
      await showAlert({
        title: 'Entidade criada!',
        message: `"${created.name}" foi adicionada ao banco "${db?.name ?? 'Database'}". Você pode mencioná-la com [[${created.name}]].`,
      });
    },
    [showSelect, showAlert, createEntity]
  );

  const openCommentForRange = useCallback(
    (from: number, to: number, clientTop?: number, clientLeft?: number) => {
      if (!editor) return;
      const quote = editor.state.doc.textBetween(from, to, ' ').trim() || 'Bloco comentado';
      const coords = editor.view.coordsAtPos(from);
      setPendingComment({ quote, from, to });
      setActiveCommentId(null);
      setCommentsPos({
        top: clientTop ?? coords.bottom + 8,
        left: clientLeft ?? coords.left,
      });
      setCommentsOpen(true);
    },
    [editor]
  );

  const handleCreateCommentThread = useCallback(
    (quote: string, text: string) => {
      if (!editor || !pendingComment) return;
      const thread = addCommentThread(docKey, quote, text);
      if (pendingComment.from < pendingComment.to) {
        editor
          .chain()
          .focus()
          .setTextSelection({ from: pendingComment.from, to: pendingComment.to })
          .setMark('comment', { commentId: thread.id })
          .setTextSelection(pendingComment.to)
          .run();
      }
      setPendingComment(null);
      setActiveCommentId(thread.id);
    },
    [editor, pendingComment, addCommentThread, docKey]
  );

  const handleEditorClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const markEl = target?.closest?.('[data-comment-id]') as HTMLElement | null;
    if (markEl) {
      const cid = markEl.getAttribute('data-comment-id');
      if (cid) {
        const r = markEl.getBoundingClientRect();
        setActiveCommentId(cid);
        setPendingComment(null);
        setCommentsPos({ top: r.bottom + 8, left: r.left });
        setCommentsOpen(true);
      }
    }
  }, []);

  if (!editor) return null;

  const setLink = async () => {
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = await showPrompt({
      title: 'Inserir Link',
      placeholder: 'https://...',
      defaultValue: prev ?? 'https://',
      confirmLabel: 'Aplicar',
    });
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  const btnClass = (active: boolean) =>
    `p-1.5 rounded transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--accent-soft)] text-[var(--text-active)]'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
    }`;

  // Group filtered slash items for section headers
  let lastGroup = '';

  const inTable = editor.isActive('table');
  const inColumns = editor.isActive('columns');
  const inCallout = editor.isActive('callout');
  const inEquation = editor.isActive('blockEquation');

  // Block menu action handlers operating on blockMenu.pos
  const selectBlockInnerRange = (pos: number, size: number) => {
    const from = Math.min(pos + 1, editor.state.doc.content.size);
    const to = Math.max(from, Math.min(pos + size - 1, editor.state.doc.content.size));
    editor.chain().focus().setTextSelection({ from, to }).run();
    return { from, to };
  };

  const handleBlockTurnInto = (
    target:
      | 'paragraph'
      | 'h1'
      | 'h2'
      | 'h3'
      | 'h4'
      | 'bulletList'
      | 'orderedList'
      | 'taskList'
      | 'blockquote'
      | 'callout'
      | 'codeBlock'
      | 'toggleBlock'
  ) => {
    if (!blockMenu) return;
    const { from, to } = selectBlockInnerRange(blockMenu.pos, blockMenu.size);
    const txt = editor.state.doc.textBetween(from, to, ' ');
    if (target === 'paragraph') editor.chain().focus().setParagraph().run();
    else if (target === 'h1') editor.chain().focus().setHeading({ level: 1 }).run();
    else if (target === 'h2') editor.chain().focus().setHeading({ level: 2 }).run();
    else if (target === 'h3') editor.chain().focus().setHeading({ level: 3 }).run();
    else if (target === 'h4') editor.chain().focus().setHeading({ level: 4 }).run();
    else if (target === 'bulletList') editor.chain().focus().toggleBulletList().run();
    else if (target === 'orderedList') editor.chain().focus().toggleOrderedList().run();
    else if (target === 'taskList') editor.chain().focus().toggleTaskList().run();
    else if (target === 'blockquote') editor.chain().focus().toggleBlockquote().run();
    else if (target === 'codeBlock') editor.chain().focus().toggleCodeBlock().run();
    else if (target === 'callout') {
      editor
        .chain()
        .focus()
        .deleteRange({ from: blockMenu.pos, to: blockMenu.pos + blockMenu.size })
        .insertContentAt(blockMenu.pos, {
          type: 'callout',
          content: [{ type: 'paragraph', content: txt ? [{ type: 'text', text: txt }] : [] }],
        })
        .run();
    } else if (target === 'toggleBlock') {
      editor
        .chain()
        .focus()
        .deleteRange({ from: blockMenu.pos, to: blockMenu.pos + blockMenu.size })
        .insertContentAt(blockMenu.pos, {
          type: 'toggleBlock',
          attrs: { open: true },
          content: [
            { type: 'toggleSummary', content: [{ type: 'text', text: txt || 'Seção recolhível' }] },
            { type: 'toggleContent', content: [{ type: 'paragraph' }] },
          ],
        })
        .run();
    }
  };

  const handleBlockDuplicate = () => {
    if (!blockMenu) return;
    const node = editor.state.doc.nodeAt(blockMenu.pos);
    if (!node) return;
    const tr = editor.state.tr.insert(blockMenu.pos + node.nodeSize, node.copy(node.content));
    editor.view.dispatch(tr.scrollIntoView());
  };

  const handleBlockDelete = () => {
    if (!blockMenu) return;
    const node = editor.state.doc.nodeAt(blockMenu.pos);
    if (!node) return;
    const tr = editor.state.tr.delete(blockMenu.pos, blockMenu.pos + node.nodeSize);
    editor.view.dispatch(tr);
  };

  const handleBlockToggleCollapse = () => {
    if (!blockMenu) return;
    const node = editor.state.doc.nodeAt(blockMenu.pos);
    if (!node || node.type.name !== 'heading') return;
    const tr = editor.state.tr.setNodeMarkup(blockMenu.pos, undefined, {
      ...node.attrs,
      collapsed: !node.attrs.collapsed,
    });
    editor.view.dispatch(tr);
  };

  const handleBlockToggleTaskDone = () => {
    if (!blockMenu) return;
    const tr = editor.state.tr;
    let toggled = false;
    editor.state.doc.nodesBetween(blockMenu.pos, blockMenu.pos + blockMenu.size, (n, p) => {
      if (n.type.name === 'taskItem') {
        tr.setNodeMarkup(p, undefined, { ...n.attrs, checked: !n.attrs.checked });
        toggled = true;
      }
    });
    if (toggled) editor.view.dispatch(tr);
  };

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseMove={handleContainerMouseMove}
      onMouseLeave={() => {
        if (!blockMenu && draggingBlockIdx === null) setHoveredBlock(null);
      }}
      onDragOver={(e) => {
        if (draggingBlockIdx === null && e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          return;
        }
        handleContainerDragOver(e);
      }}
      onDrop={handleContainerDrop}
      onPaste={handleContainerPaste}
      onClick={handleEditorClick}
    >
      {/* Persistent hidden file inputs in DOM (reliable user-activation on Chrome/Edge/Mobile) */}
      <input
        ref={imageUploadInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files) {
            for (const f of Array.from(files)) insertImageFile(f);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={fileUploadInputRef}
        type="file"
        accept=".pdf,image/*,audio/*,video/*,.doc,.docx,.xls,.xlsx,.csv,.txt,.md"
        multiple
        className="hidden"
        onChange={async (e) => {
          const files = e.target.files;
          if (files) {
            for (const f of Array.from(files)) {
              await insertAttachmentFile(f);
            }
          }
          e.target.value = '';
        }}
      />

      {/* Quick Media / Comments Action Bar (Desktop only — mobile uses MobileEditorToolbar & Slash Sheet) */}
      <div className="hidden md:flex flex-wrap items-center justify-end gap-1.5 mb-2 pl-9">
        <button
          type="button"
          onClick={() => imageUploadInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          title="Inserir imagem do dispositivo (ou arraste / Ctrl+V)"
        >
          <ImageIcon size={12} /> + Imagem
        </button>
        <button
          type="button"
          onClick={() => fileUploadInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          title="Anexar PDF, áudio, vídeo ou documento com visualizador embutido e SHA-256"
        >
          <Paperclip size={12} /> + PDF / Arquivo
        </button>
        {docComments.length > 0 && (
          <button
            type="button"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setPendingComment(null);
              setCommentsPos({ top: r.bottom + 6, left: r.right - 410 });
              setCommentsOpen((o) => !o);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{
              background: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <MessageSquare size={12} style={{ color: 'var(--accent)' }} />
            <span>
              {openCommentsCount} {openCommentsCount === 1 ? 'comentário' : 'comentários'}
            </span>
          </button>
        )}
      </div>

      {/* Active block highlight overlay when ⋮⋮ menu is open */}
      {blockMenu && (
        <div
          className="pointer-events-none absolute left-7 right-0 rounded-md z-0 transition-all"
          style={{
            top: blockMenu.top - 2,
            height: blockMenu.height + 4,
            background: 'rgba(200, 109, 32, 0.14)',
          }}
        />
      )}

      {/* Drag & drop insertion line */}
      {dropIndicator && (
        <div
          className="pointer-events-none absolute left-7 right-0 h-0.5 rounded-full z-30"
          style={{
            top: dropIndicator.top,
            background: 'var(--accent)',
          }}
        />
      )}

      {/* Left-gutter ⋮⋮ Drag & Block Menu Handle */}
      {(hoveredBlock || blockMenu) && (() => {
        const active = blockMenu ?? hoveredBlock!;
        // On mobile, headings already show the enlarged expand/collapse chevron in the left gutter
        if (isMobile && active.nodeType === 'heading' && !blockMenu) return null;
        return (
          <button
            type="button"
            draggable
            onDragStart={(e) => {
              setBlockMenu(null);
              setDraggingBlockIdx(active.index);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(active.index));
            }}
            onDragEnd={() => {
              setDraggingBlockIdx(null);
              setDropIndicator(null);
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              if (blockMenu && blockMenu.pos === active.pos) {
                setBlockMenu(null);
              } else {
                const safeLeft =
                  typeof window !== 'undefined' && window.innerWidth < 768
                    ? Math.max(8, Math.min(r.right + 6, window.innerWidth - 260))
                    : r.left - 248 > 8
                      ? r.left - 248
                      : r.right + 8;
                setBlockMenu({
                  ...active,
                  menuTop: Math.max(56, Math.min(r.top, window.innerHeight - 360)),
                  menuLeft: safeLeft,
                });
              }
            }}
            title="Arraste para mover o bloco • Clique para abrir ações"
            aria-label="Mover bloco ou abrir ações do bloco"
            className="zurea-drag-handle absolute left-0.5 z-20 w-8 h-9 md:w-5 md:h-6 rounded-lg md:rounded flex items-center justify-center text-[var(--text-secondary)] md:text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] cursor-grab active:cursor-grabbing transition-opacity touch-manipulation"
            style={{ top: Math.max(0, active.top + 2) }}
          >
            <GripVertical className="w-5 h-5 md:w-3.5 md:h-3.5" />
          </button>
        );
      })()}

      {/* Persistent wrapper prevents React insertBefore conflicts with TipTap's BubbleMenu portal */}
      <div>
      {(inTable || inColumns || inCallout || inEquation) && (
        <div
          className="sticky top-0 z-20 mb-3 px-2.5 py-1.5 rounded-xl border flex flex-wrap items-center gap-1.5 text-[12px]"
          style={{
            background: 'var(--toolbar-bg)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          {inTable && (
            <>
              <span className="font-semibold text-[var(--text-secondary)] mr-1">Tabela:</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
              >
                <Plus size={12} /> Linha
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteRow().run()}
                className="px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              >
                - Linha
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
              >
                <Plus size={12} /> Coluna
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteColumn().run()}
                className="px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              >
                - Coluna
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertParagraphAfterAncestor('table')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              >
                <CornerDownLeft size={12} /> Linha abaixo
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-red-500 hover:bg-red-500/10 font-medium cursor-pointer"
              >
                <Trash2 size={12} /> Apagar Tabela
              </button>
            </>
          )}

          {!inTable && inColumns && (
            <>
              <span className="font-semibold text-[var(--text-secondary)] mr-1">Colunas:</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertParagraphAfterAncestor('columns')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
              >
                <CornerDownLeft size={12} /> Escrever abaixo
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => deleteAncestorNode('columns')}
                className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-red-500 hover:bg-red-500/10 font-medium cursor-pointer"
              >
                <Trash2 size={12} /> Apagar Colunas
              </button>
            </>
          )}

          {!inTable && !inColumns && inCallout && (
            <>
              <span className="font-semibold text-[var(--text-secondary)] mr-1">Callout:</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertParagraphAfterAncestor('callout')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
              >
                <CornerDownLeft size={12} /> Escrever abaixo
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => deleteAncestorNode('callout')}
                className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-red-500 hover:bg-red-500/10 font-medium cursor-pointer"
              >
                <Trash2 size={12} /> Apagar Callout
              </button>
            </>
          )}

          {!inTable && !inColumns && !inCallout && inEquation && (
            <>
              <span className="font-semibold text-[var(--text-secondary)] mr-1">Equação:</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertParagraphAfterAncestor('blockEquation')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
              >
                <CornerDownLeft size={12} /> Escrever abaixo
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => deleteAncestorNode('blockEquation')}
                className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-red-500 hover:bg-red-500/10 font-medium cursor-pointer"
              >
                <Trash2 size={12} /> Apagar Equação
              </button>
            </>
          )}
        </div>
      )}
      </div>
      <div>
      <BubbleMenu
        editor={editor}
        shouldShow={({ editor: ed, state }) => {
          if (typeof window !== 'undefined' && window.innerWidth < 768) return false;
          if (state.selection.empty) return false;
          if (ed.isActive('codeBlock')) return false;
          return true;
        }}
        tippyOptions={{ duration: 120, placement: 'top', maxWidth: 'none', zIndex: 40 }}
      >
        <div
          className="w-max max-w-[92vw] flex flex-wrap items-center gap-0.5 px-1.5 py-1 rounded-xl border backdrop-blur-md"
          style={{
            background: 'color-mix(in srgb, var(--toolbar-bg) 86%, transparent)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          {/* Hover "Transformar em" Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setBubblePopover('heading')}
            onMouseLeave={() => setBubblePopover((p) => (p === 'heading' ? null : p))}
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setBubblePopover((p) => (p === 'heading' ? null : 'heading'))}
              className={`${btnClass(editor.isActive('heading'))} inline-flex items-center gap-0.5 text-[12px] font-semibold px-2`}
              title="Transformar bloco em..."
            >
              <span>
                {editor.isActive('heading', { level: 1 })
                  ? 'H1'
                  : editor.isActive('heading', { level: 2 })
                    ? 'H2'
                    : editor.isActive('heading', { level: 3 })
                      ? 'H3'
                      : editor.isActive('heading', { level: 4 })
                        ? 'H4'
                        : editor.isActive('blockquote')
                          ? 'Citação'
                          : editor.isActive('callout')
                            ? 'Callout'
                            : editor.isActive('toggleBlock')
                              ? 'Toggle'
                              : 'Texto'}
              </span>
              <ChevronDown size={11} />
            </button>

            {bubblePopover === 'heading' && (
              <div className="absolute left-0 top-full pt-1.5 z-50">
                <div
                  className="p-1.5 rounded-xl border w-56 space-y-0.5 max-h-80 overflow-y-auto backdrop-blur-md"
                  style={{
                    background: 'color-mix(in srgb, var(--toolbar-bg) 94%, transparent)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Transformar em
                  </div>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editor.chain().focus().setParagraph().run();
                      setBubblePopover(null);
                    }}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <span>Parágrafo</span>
                    <span className="text-[10.5px] font-mono text-[var(--text-muted)]">P</span>
                  </button>
                  {([1, 2, 3] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        editor.chain().focus().toggleHeading({ level: lvl }).run();
                        setBubblePopover(null);
                      }}
                      className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md cursor-pointer ${
                        editor.isActive('heading', { level: lvl })
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span
                        className="font-bold"
                        style={{ fontSize: lvl === 1 ? '14.5px' : lvl === 2 ? '13.5px' : '12.5px' }}
                      >
                        Título {lvl}
                      </span>
                      <span className="text-[10.5px] font-mono text-[var(--text-muted)]">H{lvl}</span>
                    </button>
                  ))}

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editor.chain().focus().toggleBulletList().run();
                      setBubblePopover(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <List size={13} className="text-[var(--text-muted)]" /> Lista com marcadores
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editor.chain().focus().toggleTaskList().run();
                      setBubblePopover(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <CheckSquare size={13} className="text-[var(--text-muted)]" /> Lista de tarefas
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editor.chain().focus().toggleBlockquote().run();
                      setBubblePopover(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Quote size={13} className="text-[var(--text-muted)]" /> Citação
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const { from, to } = editor.state.selection;
                      const txt = editor.state.doc.textBetween(from, to, ' ').trim();
                      editor
                        .chain()
                        .focus()
                        .insertContent({
                          type: 'callout',
                          attrs: { variant: 'info', icon: 'info' },
                          content: [
                            { type: 'paragraph', content: txt ? [{ type: 'text', text: txt }] : [] },
                          ],
                        })
                        .run();
                      setBubblePopover(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <MessageSquareQuote size={13} className="text-[var(--text-muted)]" /> Callout
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const { from, to } = editor.state.selection;
                      const txt = editor.state.doc.textBetween(from, to, ' ').trim();
                      editor
                        .chain()
                        .focus()
                        .insertContent({
                          type: 'toggleBlock',
                          attrs: { open: true },
                          content: [
                            {
                              type: 'toggleSummary',
                              content: [{ type: 'text', text: txt || 'Seção recolhível' }],
                            },
                            { type: 'toggleContent', content: [{ type: 'paragraph' }] },
                          ],
                        })
                        .run();
                      setBubblePopover(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ChevronRight size={13} className="text-[var(--text-muted)]" /> Seção recolhível (Toggle)
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editor.chain().focus().toggleCodeBlock().run();
                      setBubblePopover(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <FileCode2 size={13} className="text-[var(--text-muted)]" /> Bloco de código
                  </button>

                  {customHeadings.length > 0 && (
                    <>
                      <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
                      <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Personalizados
                      </div>
                      {customHeadings.map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            applyCustomHeading(ch);
                            setBubblePopover(null);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-[12px] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <span
                            className="px-1.5 py-0.5 rounded font-semibold truncate"
                            style={{ color: ch.color, background: ch.bgColor || 'transparent' }}
                          >
                            {ch.name}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                            H{ch.level}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="w-px h-4 mx-0.5 bg-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnClass(editor.isActive('bold'))}
            title="Negrito"
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnClass(editor.isActive('italic'))}
            title="Itálico"
          >
            <Italic size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={btnClass(editor.isActive('underline'))}
            title="Sublinhado"
          >
            <UnderlineIcon size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={btnClass(editor.isActive('strike'))}
            title="Tachado"
          >
            <Strikethrough size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleCode().run()}
            className={btnClass(editor.isActive('code'))}
            title="Código inline"
          >
            <Code size={14} />
          </button>

          <div className="w-px h-4 mx-0.5 bg-[var(--border-subtle)]" />

          {/* Hover Font Size Picker */}
          <div
            className="relative"
            onMouseEnter={() => setBubblePopover('size')}
            onMouseLeave={() => setBubblePopover((p) => (p === 'size' ? null : p))}
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setBubblePopover((p) => (p === 'size' ? null : 'size'))}
              className={`${btnClass(Boolean(editor.getAttributes('textStyle').fontSize))} text-[11.5px] font-semibold px-1.5 min-w-[34px]`}
              title="Tamanho da fonte (passe o mouse)"
            >
              {editor.getAttributes('textStyle').fontSize || 'Tam'}
            </button>
            {bubblePopover === 'size' && (
              <div className="absolute left-0 top-full pt-1.5 z-50">
                <div
                  className="p-1.5 rounded-xl border min-w-[110px] space-y-0.5"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editor.chain().focus().unsetFontSize().run();
                      setBubblePopover(null);
                    }}
                    className="w-full text-left px-2 py-1 rounded-md text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Padrão
                  </button>
                  {fontSizePalette.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        editor.chain().focus().setFontSize(sz).run();
                        setBubblePopover(null);
                      }}
                      className={`w-full text-left px-2 py-1 rounded-md text-[12px] cursor-pointer ${
                        editor.getAttributes('textStyle').fontSize === sz
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Hover Text Color Picker */}
          <div
            className="relative"
            onMouseEnter={() => setBubblePopover('color')}
            onMouseLeave={() => setBubblePopover((p) => (p === 'color' ? null : p))}
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setBubblePopover((p) => (p === 'color' ? null : 'color'))}
              className={`${btnClass(Boolean(editor.getAttributes('textStyle').color))} text-[12.5px] font-bold px-1.5`}
              title="Cor da fonte (passe o mouse)"
              style={{
                color: (editor.getAttributes('textStyle').color as string) || undefined,
              }}
            >
              A
            </button>
            {bubblePopover === 'color' && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full pt-1.5 z-50">
                <div
                  className="p-2 rounded-xl border w-48 space-y-2"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Cor da fonte
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      title="Cor padrão"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        editor.chain().focus().unsetColor().run();
                        setBubblePopover(null);
                      }}
                      className="w-7 h-7 rounded-md border flex items-center justify-center text-[11px] font-bold text-[var(--text-primary)] hover:scale-105 transition-transform cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      A
                    </button>
                    {textColorPalette.map((tc) => (
                      <button
                        key={tc.id}
                        type="button"
                        title={tc.name}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          editor.chain().focus().setColor(tc.color).run();
                          setBubblePopover(null);
                        }}
                        className="w-7 h-7 rounded-md border flex items-center justify-center text-[12px] font-bold hover:scale-105 transition-transform cursor-pointer"
                        style={{
                          color: tc.color,
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-canvas)',
                        }}
                      >
                        A
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Unified Calibrated Highlight & Text Color Popover */}
          <div
            className="relative"
            onMouseEnter={() => setBubblePopover('highlight')}
            onMouseLeave={() => setBubblePopover((p) => (p === 'highlight' ? null : p))}
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const color = lastHighlightColorRef.current || 'var(--hl-yellow)';
                editor.chain().focus().toggleHighlight({ color }).run();
              }}
              className={btnClass(editor.isActive('highlight'))}
              title="Marca-texto (Ctrl+Shift+H) • Passe o mouse para cores"
            >
              <Highlighter size={14} />
            </button>
            {bubblePopover === 'highlight' && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full pt-1.5 z-50">
                <div
                  className="p-2.5 rounded-xl border w-56 space-y-2.5 backdrop-blur-md"
                  style={{
                    background: 'color-mix(in srgb, var(--toolbar-bg) 95%, transparent)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Marca-texto
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        editor.chain().focus().unsetHighlight().run();
                        setBubblePopover(null);
                      }}
                      className="text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                    >
                      Limpar
                    </button>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {EDITORIAL_HIGHLIGHTS.map((hl) => (
                      <button
                        key={hl.id}
                        type="button"
                        title={hl.name}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          lastHighlightColorRef.current = hl.color;
                          editor.chain().focus().setHighlight({ color: hl.color }).run();
                          setBubblePopover(null);
                        }}
                        className="w-7 h-7 rounded-full border border-black/15 dark:border-white/15 hover:scale-110 transition-transform cursor-pointer"
                        style={{ background: hl.color }}
                      />
                    ))}
                  </div>

                  <div className="border-t pt-2 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Cor do texto
                      </span>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          editor.chain().focus().unsetColor().run();
                          setBubblePopover(null);
                        }}
                        className="text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                      >
                        Remover cor
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {EDITORIAL_TEXT_COLORS.map((tc) => (
                        <button
                          key={tc.id}
                          type="button"
                          title={tc.name}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            editor.chain().focus().setColor(tc.color).run();
                            setBubblePopover(null);
                          }}
                          className="w-7 h-7 rounded-full border flex items-center justify-center text-[12px] font-bold hover:scale-110 transition-transform cursor-pointer"
                          style={{
                            color: tc.color,
                            borderColor: 'var(--border-subtle)',
                            background: 'var(--bg-canvas)',
                          }}
                        >
                          A
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="w-px h-4 mx-0.5 bg-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={setLink}
            className={btnClass(editor.isActive('link'))}
            title="Inserir link externo"
          >
            <Link2 size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={convertSelectionToSubpage}
            className={btnClass(false)}
            title="Transformar seleção em Subpágina / Link [[...]]"
          >
            <FilePlus2 size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const { from, to } = editor.state.selection;
              const txt = editor.state.doc.textBetween(from, to, ' ');
              createEntityFromText(txt);
            }}
            className={btnClass(false)}
            title="Criar Entidade a partir do texto selecionado"
          >
            <SquarePen size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const { from, to } = editor.state.selection;
              openCommentForRange(from, to);
            }}
            className={btnClass(editor.isActive('comment'))}
            title="Comentar texto selecionado (Ctrl + Alt + M)"
          >
            <MessageSquare size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
            className={btnClass(false)}
            title="Limpar formatação"
          >
            <RemoveFormatting size={14} />
          </button>
          {/* Floating ✨ IA Dropdown inside BubbleMenu (disabled when aiBlocked) */}
          {!aiBlocked && (
            <>
              <div className="w-px h-4 mx-0.5 bg-[var(--border-subtle)]" />
              <div className="relative">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setBubblePopover((p) => (p === 'ai' ? null : 'ai'))}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                    bubblePopover === 'ai'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--accent)] hover:bg-[var(--bg-hover)]'
                  }`}
                  title="Ações de IA sobre o texto selecionado"
                >
                  <Sparkles size={13} />
                  <span>IA</span>
                </button>
                {bubblePopover === 'ai' && (
                  <div
                    data-zurea-popover="open"
                    className="zurea-popover-enter absolute left-0 top-full mt-1.5 z-50 w-64 max-h-80 overflow-y-auto p-1.5 rounded-2xl border shadow-xl text-[12px]"
                    style={{
                      background: 'var(--toolbar-bg)',
                      borderColor: 'var(--toolbar-border)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    {(['Organizar', 'Resumo', 'Reescrita', 'Converter', 'Escrita'] as const).map(
                      (grp) => (
                        <div key={grp} className="mb-1 last:mb-0">
                          <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            {grp}
                          </div>
                          {EDITOR_AI_ACTIONS.filter((a) => a.group === grp).map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => void triggerEditorAiAction(act.id)}
                              className="w-full px-2 py-1.5 rounded-lg text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <Sparkles size={12} style={{ color: 'var(--accent)' }} className="shrink-0" />
                              <span className="truncate">{act.label}</span>
                            </button>
                          ))}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            </>
          )}
          <div className="w-px h-4 mx-0.5 bg-[var(--border-subtle)]" />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => moveCurrentBlock('up')}
            className={btnClass(false)}
            title="Mover bloco para cima (Alt + ↑)"
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => moveCurrentBlock('down')}
            className={btnClass(false)}
            title="Mover bloco para baixo (Alt + ↓)"
          >
            <ArrowDown size={13} />
          </button>
        </div>
      </BubbleMenu>
      </div>

      {/* Discreet Mobile Read-Mode Edit Pill (avoids accidental keyboard popups while reading) */}
      {isMobile && mobileReadOnly && (
        <div className="zurea-no-print md:hidden mb-2 flex items-center justify-end">
          <button
            type="button"
            onClick={activateMobileEditing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium border active:scale-95 transition-transform cursor-pointer"
            style={{
              background: 'var(--surface-1)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <SquarePen size={13} style={{ color: 'var(--accent)' }} />
            <span>Editar nota</span>
          </button>
        </div>
      )}

      {aiSession && (
        <div className="sticky top-2 z-30">
          <AiEditorPreviewCard
            action={aiSession.action}
            originalText={aiSession.originalText}
            generatedText={aiSession.generatedText}
            isStreaming={aiSession.isStreaming}
            error={aiSession.error}
            hasSelection={aiSession.hasSelection}
            onStop={() => {
              aiAbortRef.current?.abort();
              setAiSession((prev) => (prev ? { ...prev, isStreaming: false } : prev));
            }}
            onReplace={() => {
              if (!editor || !aiSession.generatedText.trim()) return;
              const html = richAiMarkdownToHtml(aiSession.generatedText);
              const safeFrom = Math.min(aiSession.from, editor.state.doc.content.size);
              const safeTo = Math.min(aiSession.to, editor.state.doc.content.size);
              editor
                .chain()
                .focus()
                .insertContentAt({ from: safeFrom, to: safeTo }, html)
                .run();
              setAiSession(null);
            }}
            onInsertBelow={() => {
              if (!editor || !aiSession.generatedText.trim()) return;
              const html = richAiMarkdownToHtml(aiSession.generatedText);
              const insertPos = Math.min(
                aiSession.hasSelection ? aiSession.to : editor.state.selection.to,
                editor.state.doc.content.size
              );
              editor.chain().focus().insertContentAt(insertPos, `<p></p>${html}`).run();
              setAiSession(null);
            }}
            onInsertTop={() => {
              if (!editor || !aiSession.generatedText.trim()) return;
              const html = richAiMarkdownToHtml(aiSession.generatedText);
              editor.chain().focus().insertContentAt(0, `${html}<hr />`).run();
              setAiSession(null);
            }}
            onRetry={() => {
              void triggerEditorAiAction(aiSession.action.id, {
                from: aiSession.from,
                to: aiSession.to,
                originalText: aiSession.originalText,
              });
            }}
            onDiscard={() => {
              aiAbortRef.current?.abort();
              setAiSession(null);
            }}
            onOpenSettings={() => {
              aiAbortRef.current?.abort();
              setAiSession(null);
              setRoute({ page: 'settings', tab: 'ai' });
            }}
          />
        </div>
      )}

      <div
        onTouchStart={(e) => {
          if (!isMobile || !mobileReadOnly || e.touches.length !== 1) return;
          tapStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!isMobile || !mobileReadOnly || !tapStartRef.current) return;
          const start = tapStartRef.current;
          tapStartRef.current = null;
          const t = e.changedTouches[0];
          if (!t) return;
          const target = e.target as HTMLElement | null;
          // Do not trigger edit mode when tapping interactive controls (links, checkboxes, toggles)
          if (target?.closest?.('a, button, input, label, [data-toggle-control="true"], .zurea-wiki-link')) {
            return;
          }
          const moved = Math.hypot(t.clientX - start.x, t.clientY - start.y);
          if (moved < 10) {
            activateMobileEditing();
          }
        }}
      >
        <FindReplaceBar
          editor={editor}
          open={findReplaceOpen}
          showReplace={findShowReplace}
          onToggleReplace={() => setFindShowReplace((v) => !v)}
          onClose={() => setFindReplaceOpen(false)}
        />
        <EditorContent editor={editor} />
      </div>

      {/* Fibery-style ⋮⋮ Block Action Menu */}
      {blockMenu && (
        <BlockActionMenu
          top={blockMenu.menuTop}
          left={blockMenu.menuLeft}
          nodeType={blockMenu.nodeType}
          isHeadingCollapsed={blockMenu.isHeadingCollapsed}
          textColors={textColorPalette}
          highlightColors={highlightPalette}
          onClose={() => setBlockMenu(null)}
          onTurnInto={handleBlockTurnInto}
          onCreateEntity={() => {
            const { from, to } = selectBlockInnerRange(blockMenu.pos, blockMenu.size);
            const txt = editor.state.doc.textBetween(from, to, ' ');
            createEntityFromText(txt);
          }}
          onSetTextColor={(color) => {
            selectBlockInnerRange(blockMenu.pos, blockMenu.size);
            if (color) editor.chain().focus().setColor(color).run();
            else editor.chain().focus().unsetColor().run();
          }}
          onSetHighlightColor={(color) => {
            selectBlockInnerRange(blockMenu.pos, blockMenu.size);
            if (color) editor.chain().focus().setHighlight({ color }).run();
            else editor.chain().focus().unsetHighlight().run();
          }}
          onSetTextAlign={(align) => {
            selectBlockInnerRange(blockMenu.pos, blockMenu.size);
            editor.chain().focus().setTextAlign(align).run();
          }}
          onToggleHeadingCollapse={
            blockMenu.nodeType === 'heading' ? handleBlockToggleCollapse : undefined
          }
          onToggleTaskDone={
            blockMenu.nodeType === 'taskList' ? handleBlockToggleTaskDone : undefined
          }
          onMoveBlock={(dir) => {
            const targetIdx = dir === 'up' ? blockMenu.index - 1 : blockMenu.index + 2;
            moveBlockToIndex(blockMenu.index, targetIdx);
          }}
          onDuplicate={handleBlockDuplicate}
          onCopy={() => {
            const txt = editor.state.doc.textBetween(
              blockMenu.pos,
              blockMenu.pos + blockMenu.size,
              '\n'
            );
            navigator.clipboard?.writeText(txt).catch(() => {});
          }}
          onCopyLink={() => {
            const url = `${window.location.origin}${window.location.pathname}#block-${docKey}-${blockMenu.index}`;
            navigator.clipboard?.writeText(url).catch(() => {});
          }}
          onComment={() => {
            const from = Math.min(blockMenu.pos + 1, editor.state.doc.content.size);
            const to = Math.max(from, Math.min(blockMenu.pos + blockMenu.size - 1, editor.state.doc.content.size));
            openCommentForRange(from, to, blockMenu.menuTop, blockMenu.menuLeft);
          }}
          onDelete={handleBlockDelete}
        />
      )}

      {/* Fibery-style Inline Comments Popover */}
      {commentsOpen && (
        <InlineCommentsPopover
          threads={docComments}
          pendingQuote={pendingComment?.quote ?? null}
          activeThreadId={activeCommentId}
          top={commentsPos?.top}
          left={commentsPos?.left}
          onClose={() => {
            setCommentsOpen(false);
            setPendingComment(null);
          }}
          onCreateThread={handleCreateCommentThread}
          onAddReply={(threadId, text) => addCommentReply(docKey, threadId, text)}
          onToggleResolve={(threadId) => toggleResolveCommentThread(docKey, threadId)}
          onDeleteThread={(threadId) => deleteCommentThread(docKey, threadId)}
        />
      )}

      {/* [[ Wiki-Link Autocomplete Popover */}
      {wikiState.open && wikiCandidates.length > 0 && (
        <div
          data-wiki-menu="true"
          className="absolute z-30 w-72 py-1.5 rounded-xl border overflow-hidden"
          style={{
            top: wikiState.top,
            left: wikiState.left,
            background: 'var(--toolbar-bg)',
            borderColor: 'var(--toolbar-border)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <Sparkles size={11} style={{ color: 'var(--accent)' }} />
            Link bidirecional [[...]]
          </div>
          <div className="max-h-60 overflow-y-auto px-1">
            {wikiCandidates.map((item, idx) => (
              <button
                key={`${item.targetType}-${item.id}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertWikiLink(item);
                }}
                onMouseEnter={() => setWikiIndex(idx)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                  idx === wikiIndex
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  <span className="text-[13px] font-medium truncate">
                    {item.isCreate ? `+ Criar nova nota "${item.title}"` : item.title}
                  </span>
                </span>
                <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] shrink-0 max-w-[96px] truncate">
                  {item.badge}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Full / Slash Command Menu (Desktop hover-submenu when browsing; flat list when typing filter) */}
      {slashState.open && !isMobile && filteredSlashItems.length > 0 && (() => {
        const containerWidth = containerRef.current?.clientWidth ?? 800;
        const flipSubmenuLeft = slashState.left + 256 + 272 > containerWidth;
        return (
          <div
            data-slash-menu="true"
            className="absolute z-30"
            style={{
              top: slashState.top,
              left: slashState.left,
            }}
          >
            {!isSlashSearchMode ? (
              <div className="relative flex items-start">
                {/* Root Category List */}
                <div
                  className="w-60 py-1.5 rounded-xl border"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center justify-between">
                    <span>Inserir bloco</span>
                    <span className="font-normal normal-case opacity-75">Passe o mouse</span>
                  </div>
                  <div ref={slashListRef} className="max-h-80 overflow-y-auto px-1.5 space-y-0.5">
                    {slashCategories.map((cat, idx) => {
                      const isActive = slashActiveCat === cat.id || (!slashActiveCat && idx === slashIndex);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          data-slash-idx={idx}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => {
                            setSlashIndex(idx);
                            setSlashActiveCat(cat.id);
                            setSlashSubFocused(false);
                            setSlashSubIndex(0);
                          }}
                          onClick={() => {
                            setSlashIndex(idx);
                            setSlashActiveCat(cat.id);
                            setSlashSubFocused(true);
                            setSlashSubIndex(0);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-secondary)] shrink-0">
                              {cat.icon}
                            </span>
                            <span className="text-[13px] truncate">{cat.label}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0 text-[var(--text-muted)]">
                            <span className="text-[10.5px] tabular-nums opacity-70">{cat.items.length}</span>
                            <ChevronRight size={14} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hover Flyout Submenu */}
                {activeSlashCategoryObj && (
                  <div
                    className={`absolute top-0 w-64 py-1.5 rounded-xl border ${
                      flipSubmenuLeft ? 'right-full mr-1.5' : 'left-full ml-1.5'
                    }`}
                    style={{
                      background: 'var(--toolbar-bg)',
                      borderColor: 'var(--toolbar-border)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    <div className="px-2.5 pt-1 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {activeSlashCategoryObj.label}
                    </div>
                    <div className="max-h-80 overflow-y-auto px-1.5 space-y-0.5">
                      {(() => {
                        let lastSubGroup = '';
                        const showSubGroupHeaders = activeSlashCategoryObj.id === 'colors';
                        return activeSlashCategoryObj.items.map((item, subIdx) => {
                          const showHeader = showSubGroupHeaders && item.group !== lastSubGroup;
                          lastSubGroup = item.group;
                          const highlighted = slashSubFocused && subIdx === slashSubIndex;
                          return (
                            <React.Fragment key={item.id}>
                              {showHeader && (
                                <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                  {item.group}
                                </div>
                              )}
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() => {
                                  setSlashSubFocused(true);
                                  setSlashSubIndex(subIdx);
                                }}
                                onClick={() => runSlash(item.command)}
                                className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                                  highlighted
                                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <span className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-secondary)] shrink-0">
                                  {item.icon}
                                </span>
                                <span className="text-[13px] truncate">{item.label}</span>
                              </button>
                            </React.Fragment>
                          );
                        });
                      })()}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Filtered Search Results */
              <div
                className="w-72 py-1.5 rounded-xl border overflow-hidden"
                style={{
                  background: 'var(--toolbar-bg)',
                  borderColor: 'var(--toolbar-border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div ref={slashListRef} className="max-h-80 overflow-y-auto px-1.5">
                  {filteredSlashItems.map((item, idx) => {
                    const showGroupHeader = item.group !== lastGroup;
                    lastGroup = item.group;
                    return (
                      <React.Fragment key={item.id}>
                        {showGroupHeader && (
                          <div className="px-2 pt-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            {item.group}
                          </div>
                        )}
                        <button
                          type="button"
                          data-slash-idx={idx}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => runSlash(item.command)}
                          onMouseEnter={() => setSlashIndex(idx)}
                          className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                            idx === slashIndex
                              ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <span className="w-6 h-6 flex items-center justify-center rounded text-[var(--text-secondary)] shrink-0">
                            {item.icon}
                          </span>
                          <span className="text-[13px] truncate">{item.label}</span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Mobile Slash Menu Bottom Sheet (accordion categories when browsing; direct results when searching) */}
      <MobileBottomSheet
        open={slashState.open && isMobile}
        onClose={() => {
          setSlashState((p) => ({ ...p, open: false }));
          setMobileSlashQuery('');
          setMobileExpandedSlashCat(null);
        }}
        title="Inserir bloco"
        maxHeight="76dvh"
      >
        {(() => {
          const q = (mobileSlashQuery || slashState.query).trim().toLowerCase();
          const items = allSlashItems.filter(
            (it) =>
              !q ||
              it.label.toLowerCase().includes(q) ||
              (it.keywords ?? '').toLowerCase().includes(q) ||
              it.group.toLowerCase().includes(q)
          );
          const categories = Array.from(new Set(items.map((it) => it.group)));
          return (
            <div className="space-y-3">
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
              >
                <Search size={15} className="text-[var(--text-muted)] shrink-0" />
                <input
                  type="search"
                  value={mobileSlashQuery}
                  onChange={(e) => setMobileSlashQuery(e.target.value)}
                  placeholder="Filtrar blocos (IA, H1, lista, callout, cor...)"
                  className="flex-1 bg-transparent outline-none text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              {!q ? (
                <div className="space-y-1.5">
                  {slashCategories.map((cat) => {
                    const expanded = mobileExpandedSlashCat === cat.id;
                    return (
                      <div
                        key={cat.id}
                        className="rounded-2xl border overflow-hidden"
                        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setMobileExpandedSlashCat((prev) => (prev === cat.id ? null : cat.id))
                          }
                          className="w-full min-h-[46px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left active:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-canvas)] text-[var(--accent)] shrink-0">
                              {cat.icon}
                            </span>
                            <span className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                              {cat.label}
                            </span>
                          </span>
                          <span className="flex items-center gap-1.5 text-[var(--text-muted)] shrink-0">
                            <span className="text-[11.5px] tabular-nums">{cat.items.length}</span>
                            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </span>
                        </button>

                        {expanded && (
                          <div
                            className="p-2 pt-1.5 grid grid-cols-2 gap-1.5 border-t"
                            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                          >
                            {cat.items.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setMobileSlashQuery('');
                                  setMobileExpandedSlashCat(null);
                                  runSlash(item.command);
                                }}
                                className="min-h-[44px] flex items-center gap-2 px-2.5 py-2 rounded-xl text-left active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                                style={{ background: 'var(--surface-1)' }}
                              >
                                <span className="w-6 h-6 flex items-center justify-center rounded-lg text-[var(--accent)] shrink-0">
                                  {item.icon}
                                </span>
                                <span className="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
                                  {item.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : items.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
                  Nenhum bloco encontrado para &ldquo;{q}&rdquo;.
                </p>
              ) : (
                categories.map((cat) => {
                  const catItems = items.filter((it) => it.group === cat);
                  if (catItems.length === 0) return null;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {cat}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {catItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setMobileSlashQuery('');
                              setMobileExpandedSlashCat(null);
                              runSlash(item.command);
                            }}
                            className="min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-left active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                            style={{ background: 'var(--surface-1)' }}
                          >
                            <span className="w-6 h-6 flex items-center justify-center rounded-lg text-[var(--accent)] shrink-0">
                              {item.icon}
                            </span>
                            <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                              {item.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          );
        })()}
      </MobileBottomSheet>

      {/* PageCard Existing Target Picker Modal */}
      {pageCardPickerOpen && (() => {
        const docs = useKnowledgeStore.getState().documents.filter((d) => !d.deletedAt && d.id !== docKey);
        const ents = useDatabaseStore.getState().entities.filter((e) => !e.deletedAt);
        const spaces = useKnowledgeStore.getState().spaces;
        const dbs = useDatabaseStore.getState().databases;
        const q = normalizeWikiLookup(pageCardQuery);
        const candidates = [
          ...docs.map((d) => ({
            id: d.id,
            type: 'document' as const,
            title: d.title || 'Sem título',
            icon: d.icon || '📄',
            badge: d.spaceId ? spaces.find((s) => s.id === d.spaceId)?.name ?? 'Espaço' : 'Privado',
          })),
          ...ents.map((e) => ({
            id: e.id,
            type: 'entity' as const,
            title: e.name || 'Sem nome',
            icon: e.icon || '🗂️',
            badge: dbs.find((b) => b.id === e.databaseId)?.name ?? 'Base',
          })),
        ].filter((item) => !q || normalizeWikiLookup(item.title).includes(q));

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setPageCardPickerOpen(false);
            }}
          >
            <div
              className="w-full max-w-md rounded-2xl border overflow-hidden"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <div
                className="flex items-center gap-2 px-3.5 py-2.5 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Search size={15} className="text-[var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={pageCardQuery}
                  onChange={(e) => setPageCardQuery(e.target.value)}
                  placeholder="Buscar página ou entidade para inserir cartão..."
                  className="flex-1 bg-transparent outline-none text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setPageCardPickerOpen(false)}
                  className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                {candidates.length === 0 ? (
                  <div className="px-3 py-6 text-center text-[12.5px] text-[var(--text-muted)]">
                    Nenhuma página ou entidade encontrada.
                  </div>
                ) : (
                  candidates.slice(0, 30).map((item) => (
                    <button
                      key={`${item.type}-${item.id}`}
                      type="button"
                      onClick={() => {
                        editor
                          .chain()
                          .focus()
                          .insertContent([
                            {
                              type: 'pageCard',
                              attrs: {
                                targetId: item.id,
                                targetType: item.type,
                                fallbackTitle: item.title,
                                cardStyle: 'detailed',
                              },
                            },
                            { type: 'paragraph' },
                          ])
                          .run();
                        setPageCardPickerOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[15px] shrink-0">{item.icon}</span>
                        <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                          {item.title}
                        </span>
                      </div>
                      <span
                        className="text-[10.5px] px-2 py-0.5 rounded-full shrink-0"
                        style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                      >
                        {item.badge}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mobile formatting toolbar positioned above virtual keyboard via visualViewport + Capacitor Keyboard */}
      <MobileEditorToolbar
        editor={editor}
        onTriggerSlashSheet={() => {
          if (!editor) return;
          setMobileSlashQuery('');
          setSlashState({
            open: true,
            query: '',
            top: 0,
            left: 0,
            from: editor.state.selection.from,
          });
        }}
        onOpenBlockActions={() => {
          if (!editor) return;
          const { $from } = editor.state.selection;
          if ($from.depth < 1) return;
          const topPos = $from.before(1);
          const blocks = getTopLevelBlocks();
          const match = blocks.find((b) => b.pos === topPos);
          if (!match) return;
          setBlockMenu({
            index: match.index,
            pos: match.pos,
            size: match.size,
            top: match.top,
            height: match.height,
            nodeType: match.nodeType,
            isHeadingCollapsed: match.isHeadingCollapsed,
            menuTop: Math.max(64, Math.min(match.clientTop, window.innerHeight - 380)),
            menuLeft: Math.max(12, Math.min(28, window.innerWidth - 260)),
          });
        }}
        onMoveBlockUp={() => {
          if (!editor) return;
          const { $from } = editor.state.selection;
          if ($from.depth < 1) return;
          const topPos = $from.before(1);
          const blocks = getTopLevelBlocks();
          const match = blocks.find((b) => b.pos === topPos);
          if (match && match.index > 0) {
            moveBlockToIndex(match.index, match.index - 1);
          }
        }}
        onMoveBlockDown={() => {
          if (!editor) return;
          const { $from } = editor.state.selection;
          if ($from.depth < 1) return;
          const topPos = $from.before(1);
          const blocks = getTopLevelBlocks();
          const match = blocks.find((b) => b.pos === topPos);
          if (match && match.index < blocks.length - 1) {
            moveBlockToIndex(match.index, match.index + 2);
          }
        }}
        onTriggerWikiLink={() => {
          editor?.chain().focus().insertContent('[[').run();
        }}
        onTriggerImage={() => {
          imageUploadInputRef.current?.click();
        }}
        onTriggerAttachment={() => {
          fileUploadInputRef.current?.click();
        }}
        onDismissKeyboard={() => {
          if (editorSettings.openMobileInReadMode) {
            setMobileReadOnly(true);
          }
        }}
      />
    </div>
  );
};
