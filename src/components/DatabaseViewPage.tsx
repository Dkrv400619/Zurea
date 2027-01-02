import React, { useState, useMemo } from 'react';
import {
  Table2,
  Kanban,
  List,
  Calendar as CalendarIcon,
  GanttChart,
  LayoutGrid,
  Rss,
  ClipboardList,
  Plus,
  Search,
  Star,
  Trash2,
  Database as DbIcon,
  ArrowUpDown,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Columns2,
  CheckCircle2,
  Sigma,
  Palette,
  SlidersHorizontal,
  ListFilter,
  Zap,
  Smile,
  Image as ImageIcon,
  X,
  AlertTriangle,
  CheckSquare,
  FileText,
  Folder,
  Target,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useDialog } from '../store/DialogContext';
import { translate } from '../utils/i18n';
import {
  DEFAULT_FONT_SIZES,
  DEFAULT_HIGHLIGHT_COLORS,
  DEFAULT_TEXT_COLORS,
  Entity,
  FieldValue,
  ViewType,
} from '../types/workspace';
import { evaluateFormulaDetailed } from '../utils/formulas';
import { evaluateRollup } from '../core/database/rollupEngine';
import { sanitizeHtml } from '../core/security/sanitize';
import { stripHtml } from '../utils/backlinks';
import { formatRelativeDate } from '../utils/id';
import {
  CoverBanner,
  CoverPickerPopover,
  IconPickerPopover,
  isCoverImageUrl,
  PropertyTypeIcon,
} from './NotionMediaPickers';
import { ViewCustomizePanel } from './ViewCustomizePanel';
import { EntityDetailPage } from './EntityDetailPage';
import { DatabaseTemplateModal } from './DatabaseTemplateModal';
import { CalendarView } from './database/CalendarView';
import { TimelineView } from './database/TimelineView';
import { MobileBottomSheet } from './MobileBottomSheet';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';
import { useOverlayBackHandler } from '../core/navigation/overlayHistory';
import { useRouteScrollRestoration, useRouteViewState } from '../core/navigation/routeViewState';
import { EmptyState } from './StateFeedback';

export const DatabaseViewPage: React.FC<{ viewId: string; isSecondary?: boolean }> = ({
  viewId,
  isSecondary,
}) => {
  const setRoute = useNavigationStore((s) => s.setRoute);
  const openInSplit = useNavigationStore((s) => s.openInSplit);

  const view = useDatabaseStore((s) => s.views.find((v) => v.id === viewId) ?? null);
  const views = useDatabaseStore((s) => s.views);
  const databases = useDatabaseStore((s) => s.databases);
  const allEntities = useDatabaseStore((s) => s.entities);
  const createView = useDatabaseStore((s) => s.createView);
  const updateView = useDatabaseStore((s) => s.updateView);
  const duplicateView = useDatabaseStore((s) => s.duplicateView);
  const deleteView = useDatabaseStore((s) => s.deleteView);
  const createEntity = useDatabaseStore((s) => s.createEntity);
  const createEntityFromTemplate = useDatabaseStore((s) => s.createEntityFromTemplate);
  const updateEntity = useDatabaseStore((s) => s.updateEntity);
  const setEntityFieldValue = useDatabaseStore((s) => s.setEntityFieldValue);
  const deleteEntity = useDatabaseStore((s) => s.deleteEntity);
  const importCsvIntoDatabase = useDatabaseStore((s) => s.importCsvIntoDatabase);

  const spaces = useKnowledgeStore((s) => s.spaces);
  const customTemplates = useKnowledgeStore((s) => s.customTemplates);
  const fav = useKnowledgeStore((s) =>
    s.favorites.some((f) => f.kind === 'view' && f.id === viewId)
  );
  const toggleFavorite = useKnowledgeStore((s) => s.toggleFavorite);

  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const settings = useWorkspaceSyncStore((s) => s.settings);
  const updateSettings = useWorkspaceSyncStore((s) => s.updateSettings);
  const { showAlert, showConfirm, showPrompt } = useDialog();
  const { isMobile } = useVirtualKeyboard();

  const csvInputRef = React.useRef<HTMLInputElement | null>(null);
  const [timelineOffsetDays, setTimelineOffsetDays] = useState(-5);
  const [rowStyleMenu, setRowStyleMenu] = useState<{
    entityId: string;
    top: number;
    left: number;
  } | null>(null);

  const routeKey = `#/view/${viewId}`;
  const bodyScrollRef = React.useRef<HTMLDivElement | null>(null);
  useRouteScrollRestoration(bodyScrollRef, routeKey);

  const [filterText, setFilterText] = useRouteViewState<string>(routeKey, 'filterText', '');
  const [searchOpen, setSearchOpen] = useState(() => Boolean(filterText));
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [sortPopoverOpen, setSortPopoverOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [showViewIconPicker, setShowViewIconPicker] = useState(false);
  const [showViewCoverPicker, setShowViewCoverPicker] = useState(false);
  const [peekEntityId, setPeekEntityId] = useState<string | null>(null);

  // Back button closes Side-Peek or Templates modal cleanly instead of leaving the view
  useOverlayBackHandler(Boolean(peekEntityId), () => setPeekEntityId(null));
  useOverlayBackHandler(templatesModalOpen, () => setTemplatesModalOpen(false));
  const [newRowName, setNewRowName] = useState('');
  const [tableScrollTop, setTableScrollTop] = useState(0);
  const [addingInCol, setAddingInCol] = useState<string | null>(null);
  const [colNewTitle, setColNewTitle] = useState('');
  const [dragEntityId, setDragEntityId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  // Calendar state
  const [calCursor, setCalCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  // Form view state
  const [formName, setFormName] = useState('');
  const [formValues, setFormValues] = useState<Record<string, FieldValue>>({});
  const [formSubmitted, setFormSubmitted] = useState(false);

  const db = view ? databases.find((d) => d.id === view.databaseId) ?? null : null;

  const entities = useMemo(() => {
    if (!initialized || !db || !view) return [];
    let list = allEntities.filter((e) => e.databaseId === db.id && !e.deletedAt);

    // Search text filter
    if (filterText.trim()) {
      const q = filterText.trim().toLowerCase();
      list = list.filter((e) => e.name.toLowerCase().includes(q));
    }

    // Property filter
    if (view.filterFieldId) {
      const op = view.filterOperator ?? 'equals';
      const fv = (view.filterValue ?? '').toLowerCase();
      const field = db.fields.find((f) => f.id === view.filterFieldId);
      list = list.filter((e) => {
        const raw = view.filterFieldId === '__name' ? e.name : e.values[view.filterFieldId!];
        const isEmpty =
          raw === null ||
          raw === undefined ||
          raw === '' ||
          (Array.isArray(raw) && raw.length === 0);
        if (op === 'is_empty') return isEmpty;
        if (op === 'is_not_empty') return !isEmpty;
        if (!fv) return true;
        if (field?.type === 'select' || field?.type === 'multi-select') {
          const vals = Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
          const match = vals.includes(view.filterValue ?? '');
          return op === 'not_equals' ? !match : match;
        }
        const str = String(raw ?? '').toLowerCase();
        if (op === 'equals') return str === fv;
        if (op === 'not_equals') return str !== fv;
        return str.includes(fv);
      });
    }

    // Sorting
    if (view.sortFieldId) {
      const dir = view.sortDirection === 'desc' ? -1 : 1;
      list = [...list].sort((a, b) => {
        if (view.sortFieldId === '__name') {
          return a.name.localeCompare(b.name) * dir;
        }
        if (view.sortFieldId === '__updatedAt') {
          return a.updatedAt.localeCompare(b.updatedAt) * dir;
        }
        const va = a.values[view.sortFieldId!];
        const vb = b.values[view.sortFieldId!];
        if (typeof va === 'number' && typeof vb === 'number') {
          return (va - vb) * dir;
        }
        return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
      });
    } else if (view.type === 'feed') {
      list = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return list;
  }, [initialized, allEntities, db, filterText, view]);

  // Calendar grid helper (always before early returns)
  const calendarDays = useMemo(() => {
    const first = new Date(calCursor.year, calCursor.month, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(calCursor.year, calCursor.month + 1, 0).getDate();
    const cells: { dateStr: string | null; day: number | null }[] = [];
    for (let i = 0; i < startDay; i++) cells.push({ dateStr: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(calCursor.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateStr: `${calCursor.year}-${mm}-${dd}`, day: d });
    }
    return cells;
  }, [calCursor]);

  // Timeline / Gantt days window (28 days)
  const timelineDays = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    base.setDate(base.getDate() + timelineOffsetDays);
    return Array.from({ length: 28 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return {
        dateStr: d.toISOString().slice(0, 10),
        dayNum: d.getDate(),
        weekday: d.toLocaleDateString('pt-BR', { weekday: 'narrow' }),
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
        isToday: d.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10),
      };
    });
  }, [timelineOffsetDays]);

  if (!initialized) return null;
  if (!view) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        View não encontrada.
      </div>
    );
  }
  if (!db) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        O database vinculado a esta view foi removido.
      </div>
    );
  }

  const space = spaces.find((s) => s.id === view.spaceId);
  const lang = settings?.language ?? 'pt';
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  const highlightPalette = settings?.highlightColors ?? DEFAULT_HIGHLIGHT_COLORS;
  const textColorPalette = settings?.textColors ?? DEFAULT_TEXT_COLORS;
  const fontSizePalette = settings?.fontSizes ?? DEFAULT_FONT_SIZES;
  const tableFontSize = settings?.tableFontSize ?? '14px';

  const hiddenFieldIds = view.hiddenFieldIds ?? [];
  const visibleFields = db.fields.filter((f) => !hiddenFieldIds.includes(f.id));
  const siblingViews = views.filter((v) => v.databaseId === db.id);
  const openPagesIn = view.openPagesIn ?? 'side-peek';
  const showPageIcon = view.showPageIcon ?? true;
  const cardPreview = view.cardPreview ?? 'cover';
  const cardSize = view.cardSize ?? 'medium';
  const hasActiveFilter = Boolean(view.filterFieldId);
  const hasActiveSort = Boolean(view.sortFieldId);

  const openEntity = (entityId: string) => {
    // On mobile, always navigate to the dedicated Entity route so Back works cleanly
    if (openPagesIn === 'side-peek' && !isSecondary && !isMobile) {
      setPeekEntityId(entityId);
    } else {
      setRoute({ page: 'entity', id: entityId });
    }
  };

  const selectFields = db.fields.filter((f) => f.type === 'select');
  const dateFields = db.fields.filter((f) => f.type === 'date');
  const groupField =
    selectFields.find((f) => f.id === view.groupByFieldId) ?? selectFields[0] ?? null;
  const dateField =
    dateFields.find((f) => f.id === view.dateFieldId) ?? dateFields[0] ?? null;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRowName.trim()) return;
    const defaults: Record<string, string> = {};
    if (selectFields[0]?.options?.[0]) {
      defaults[selectFields[0].id] = selectFields[0].options[0].id;
    }
    createEntity(db.id, newRowName.trim(), defaults);
    setNewRowName('');
  };

  const handleCreateAndOpen = (skipDefaultTemplate = false) => {
    const defaults: Record<string, string> = {};
    const hasDefaultTpl = !skipDefaultTemplate && Boolean(db.templates?.some((t) => t.isDefault));
    if (!hasDefaultTpl && selectFields[0]?.options?.[0]) {
      defaults[selectFields[0].id] = selectFields[0].options[0].id;
    }
    const created = createEntity(db.id, hasDefaultTpl ? '' : 'Sem título', defaults, {
      skipDefaultTemplate,
    });
    openEntity(created.id);
  };

  const handleColAdd = (e: React.FormEvent, optId: string | null) => {
    e.preventDefault();
    if (!colNewTitle.trim() || !groupField) return;
    createEntity(db.id, colNewTitle.trim(), optId ? { [groupField.id]: optId } : {});
    setColNewTitle('');
    setAddingInCol(null);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    createEntity(db.id, formName.trim(), formValues);
    setFormName('');
    setFormValues({});
    setFormSubmitted(true);
    window.setTimeout(() => setFormSubmitted(false), 3000);
  };

  const monthLabel = new Date(calCursor.year, calCursor.month, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  const getViewTypeIcon = (type: ViewType, size = 14) => {
    switch (type) {
      case 'table':
        return <Table2 size={size} />;
      case 'board':
        return <Kanban size={size} />;
      case 'list':
        return <List size={size} />;
      case 'calendar':
        return <CalendarIcon size={size} />;
      case 'timeline':
        return <GanttChart size={size} />;
      case 'gallery':
        return <LayoutGrid size={size} />;
      case 'feed':
        return <Rss size={size} />;
      case 'form':
        return <ClipboardList size={size} />;
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const count = importCsvIntoDatabase(db.id, reader.result);
        await showAlert({
          title: count > 0 ? 'CSV importado com sucesso!' : 'Nenhum registro encontrado',
          message:
            count > 0
              ? `${count} registros foram importados no database "${db.name}".`
              : 'Verifique se o arquivo CSV contém cabeçalho e linhas de dados.',
          variant: count > 0 ? 'success' : 'error',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDeleteCurrentView = async () => {
    const ok = await showConfirm({
      title: 'Excluir View',
      message: `Deseja excluir a view "${view.name}"?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (ok) deleteView(view.id);
  };

  const renderRollupBadge = (ent: Entity, f: (typeof db.fields)[number], compact = false) => {
    const r = evaluateRollup(ent, f, db, databases, allEntities);
    if (compact && r.kind === 'empty') return null;
    if (r.kind === 'percent') {
      const pct = Math.max(0, Math.min(100, r.percentValue ?? 0));
      return (
        <span key={f.id} className="inline-flex items-center gap-1.5">
          <span
            className={`${compact ? 'w-12 h-1.5' : 'w-16 h-1.5'} rounded-full overflow-hidden inline-block`}
            style={{ background: 'var(--bg-subtle)' }}
          >
            <span
              className="block h-full rounded-full"
              style={{ width: `${pct}%`, background: 'var(--accent)' }}
            />
          </span>
          <span className="text-[11.5px] font-mono font-medium text-[var(--text-primary)]">
            {r.formatted}
          </span>
        </span>
      );
    }
    return (
      <span
        key={f.id}
        className={`inline-flex px-2 py-0.5 rounded text-[11.5px] font-mono ${
          r.kind === 'error'
            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
        }`}
      >
        {r.formatted}
      </span>
    );
  };

  const renderIconOrEmoji = (raw: string | undefined, size = 22) => {
    const val = (raw || '').trim();
    if (!val) return <DbIcon size={size} style={{ color: 'var(--accent)' }} />;
    if (/^[a-z0-9-]+$/i.test(val)) {
      const slug = val.toLowerCase();
      const props = { size, style: { color: 'var(--accent)' } };
      if (slug.includes('check')) return <CheckSquare {...props} />;
      if (slug.includes('calendar')) return <CalendarIcon {...props} />;
      if (slug.includes('table')) return <Table2 {...props} />;
      if (slug.includes('kanban') || slug.includes('board')) return <Kanban {...props} />;
      if (slug.includes('list')) return <List {...props} />;
      if (slug.includes('folder')) return <Folder {...props} />;
      if (slug.includes('target')) return <Target {...props} />;
      if (slug.includes('book')) return <BookOpen {...props} />;
      if (slug.includes('sparkle')) return <Sparkles {...props} />;
      if (slug.includes('file') || slug.includes('doc')) return <FileText {...props} />;
      return <DbIcon {...props} />;
    }
    return <span>{val}</span>;
  };

  const formatDatePtBr = (raw: string) => {
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : raw;
  };

  const formatTagLabel = (label: string) => {
    const trimmed = label.trim();
    // Soften long ALL-CAPS labels (e.g. "LÍNGUA PORTUGUESA") to Title Case for calmer cards
    if (trimmed.length > 4 && trimmed === trimmed.toUpperCase() && /[A-ZÀ-Ý]/.test(trimmed)) {
      const lower = trimmed.toLowerCase();
      const minor = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'por', 'com', 'no', 'na']);
      return lower
        .split(/\s+/)
        .map((w, idx) =>
          idx > 0 && minor.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)
        )
        .join(' ');
    }
    return trimmed;
  };

  const isNeutralSelectColor = (color?: string) => {
    const c = (color || '').toLowerCase();
    return !c || c === '#64748b' || c === '#94a3b8' || c === '#6b7280' || c === '#71717a' || c === '#78716c';
  };

  const renderFormulaBadge = (ent: Entity, f: (typeof db.fields)[number], compact = false) => {
    const res = evaluateFormulaDetailed(f.formulaExpression, ent, db, {
      allDatabases: databases,
      allEntities,
    });
    if (compact && (!res.value || res.value === '—')) return null;
    if (res.isError) {
      if (compact) {
        return (
          <span
            key={f.id}
            title={`${f.name}: ${res.value}`}
            aria-label={`${f.name}: ${res.value}`}
            className="inline-flex items-center text-amber-500/70 hover:text-amber-500"
          >
            <AlertTriangle size={12} />
          </span>
        );
      }
      return (
        <span
          key={f.id}
          title={res.value}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-amber-500/10 text-amber-600 dark:text-amber-400"
        >
          <AlertTriangle size={11} />
          <span>Erro na fórmula</span>
        </span>
      );
    }
    return (
      <span
        key={f.id}
        className="inline-flex px-2 py-0.5 rounded text-[11.5px] font-mono bg-[var(--bg-subtle)] text-[var(--text-primary)]"
      >
        {res.value}
      </span>
    );
  };

  const renderCompactFieldBadge = (ent: Entity, f: (typeof db.fields)[number]) => {
    if (f.type === 'formula') {
      return renderFormulaBadge(ent, f, true);
    }
    if (f.type === 'rollup') {
      return renderRollupBadge(ent, f, true);
    }
    const v = ent.values[f.id];
    if (v === null || v === undefined || v === '') return null;
    if (f.type === 'select' && typeof v === 'string') {
      const opt = f.options?.find((o) => o.id === v);
      if (!opt) return null;
      return (
        <span
          key={f.id}
          className="px-2 py-0.5 rounded-[5px] text-[11px] font-medium"
          style={{ background: `${opt.color}22`, color: opt.color }}
        >
          {opt.label}
        </span>
      );
    }
    if (f.type === 'multi-select' && Array.isArray(v) && v.length > 0) {
      return (
        <React.Fragment key={f.id}>
          {v.map((oid) => {
            const opt = f.options?.find((o) => o.id === oid);
            if (!opt) return null;
            return (
              <span
                key={oid}
                className="px-2 py-0.5 rounded-[5px] text-[11px] font-medium"
                style={{ background: `${opt.color}22`, color: opt.color }}
              >
                {opt.label}
              </span>
            );
          })}
        </React.Fragment>
      );
    }
    if (f.type === 'date' && typeof v === 'string') {
      return (
        <span
          key={f.id}
          className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]"
        >
          <CalendarIcon size={11} />
          {v}
        </span>
      );
    }
    if (f.type === 'checkbox') {
      return (
        <span key={f.id} className="text-[11px] text-[var(--text-muted)]">
          {Boolean(v) ? '☑' : '☐'} {f.name}
        </span>
      );
    }
    if (f.type === 'number' || f.type === 'text') {
      return (
        <span key={f.id} className="text-[11.5px] text-[var(--text-secondary)] truncate max-w-[140px]">
          {String(v)}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)] relative">
      {/* Hidden CSV Input */}
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleCsvFile}
        className="hidden"
      />

      {/* Scrollable Notion View Body (Full-width for data views, compact header) */}
      <div ref={bodyScrollRef} className="flex-1 overflow-y-auto">
        {/* Optional View Cover Banner */}
        {view.coverUrl && (
          <CoverBanner
            coverUrl={view.coverUrl}
            heightClass="h-32 sm:h-40"
            onChangeCover={() => setShowViewCoverPicker(true)}
            onRemoveCover={() => updateView(view.id, { coverUrl: undefined })}
          />
        )}

        <div
          className={
            view.type === 'list' || view.type === 'feed' || view.type === 'form'
              ? 'safe-area-x sm:px-6 pt-3 sm:pt-4 pb-24 md:pb-8 max-w-4xl mx-auto'
              : 'w-full px-3 sm:px-5 pt-2.5 sm:pt-3 pb-24 md:pb-6'
          }
        >
          {/* Compact Title Row (icon + editable title + hover media actions + desktop quick controls) */}
          <div className="group/title flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setShowViewIconPicker(true)}
                title="Alterar ícone"
                className="w-8 h-8 rounded-lg hover:bg-[var(--bg-hover)] inline-flex items-center justify-center text-xl leading-none cursor-pointer shrink-0"
              >
                {renderIconOrEmoji(view.icon || db.icon, 20)}
              </button>
              <input
                type="text"
                value={view.name}
                onChange={(e) => updateView(view.id, { name: e.target.value })}
                placeholder="Sem título"
                className="text-lg sm:text-[22px] font-bold tracking-tight bg-transparent outline-none text-[var(--text-primary)] flex-1 min-w-0"
              />
              {!view.coverUrl && (
                <button
                  type="button"
                  onClick={() => setShowViewCoverPicker(true)}
                  className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] text-[var(--text-muted)] opacity-0 group-hover/title:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] transition-opacity cursor-pointer shrink-0"
                >
                  <ImageIcon size={12} />
                  Capa
                </button>
              )}
            </div>

            <div className="hidden md:flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setRoute({ page: 'database', id: db.id, tab: 'fields' })}
                className="inline-flex items-center gap-1 text-[11.5px] px-2 py-1 rounded-md cursor-pointer hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                title="Configurar Fields, Relations, Automations & Buttons"
              >
                <DbIcon size={12} style={{ color: db.color }} />
                <span>Schema</span>
              </button>
              {!isSecondary && (
                <button
                  type="button"
                  onClick={() => openInSplit({ page: 'view', id: view.id })}
                  title="Abrir no painel lateral"
                  className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                >
                  <Columns2 size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleFavorite({ kind: 'view', id: view.id })}
                title="Favoritar"
                className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              >
                <Star size={15} className={fav ? 'text-amber-500 fill-amber-500' : ''} />
              </button>
              <button
                type="button"
                onClick={() => setCustomizeOpen((v) => !v)}
                title="Personalizar visualização"
                className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
                  customizeOpen ? 'bg-[var(--bg-active)] text-[var(--text-active)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                <SlidersHorizontal size={15} />
              </button>
            </div>
          </div>

          {/* NOTION VIEW TABS + RIGHT ACTION TOOLBAR */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {/* Left: Database View Tabs + Add View */}
            <div className="flex items-center gap-1 overflow-x-auto">
              {siblingViews.map((sv) => {
                const isActive = sv.id === view.id;
                return (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => setRoute({ page: 'view', id: sv.id })}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12.5px] transition-colors shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {getViewTypeIcon(sv.type, 13)}
                    <span>{sv.name}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() =>
                  createView(
                    view.spaceId,
                    db.id,
                    `Nova visualização`,
                    view.type === 'gallery' ? 'table' : 'gallery'
                  )
                }
                title="Adicionar nova visualização"
                className="p-1.5 rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <Plus size={14} />
              </button>
            </div>

            {/* Right: Notion Icon Toolbar + Blue/Accent 'Novo v' Button */}
            <div className="flex items-center gap-1 relative">
              {view.type !== 'form' && (
                <>
                  {/* Filter Button */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterPopoverOpen((v) => !v);
                        setSortPopoverOpen(false);
                        setNewMenuOpen(false);
                      }}
                      title="Filtrar"
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        hasActiveFilter || filterPopoverOpen
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <ListFilter size={15} />
                    </button>

                    {filterPopoverOpen && !isMobile && (
                      <div
                        className="absolute right-0 top-9 z-30 w-72 p-3 rounded-xl border space-y-2.5 text-[12.5px]"
                        style={{
                          background: 'var(--toolbar-bg)',
                          borderColor: 'var(--toolbar-border)',
                          boxShadow: 'var(--shadow-float)',
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[var(--text-primary)]">Filtrar</span>
                          {hasActiveFilter && (
                            <button
                              type="button"
                              onClick={() =>
                                updateView(view.id, {
                                  filterFieldId: undefined,
                                  filterOperator: undefined,
                                  filterValue: undefined,
                                })
                              }
                              className="text-[11.5px] text-red-500 hover:underline cursor-pointer"
                            >
                              Limpar
                            </button>
                          )}
                        </div>

                        <select
                          value={view.filterFieldId ?? ''}
                          onChange={(e) =>
                            updateView(view.id, {
                              filterFieldId: e.target.value || undefined,
                              filterOperator: view.filterOperator ?? 'contains',
                              filterValue: '',
                            })
                          }
                          className="w-full px-2 py-1.5 rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <option value="">Selecionar propriedade...</option>
                          <option value="__name">Nome</option>
                          {db.fields.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>

                        {view.filterFieldId && (
                          <>
                            <select
                              value={view.filterOperator ?? 'contains'}
                              onChange={(e) =>
                                updateView(view.id, {
                                  filterOperator: e.target.value as
                                    | 'equals'
                                    | 'not_equals'
                                    | 'contains'
                                    | 'is_empty'
                                    | 'is_not_empty',
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <option value="contains">Contém</option>
                              <option value="equals">É igual a</option>
                              <option value="not_equals">Diferente de</option>
                              <option value="is_not_empty">Não está vazio</option>
                              <option value="is_empty">Está vazio</option>
                            </select>

                            {view.filterOperator !== 'is_empty' &&
                              view.filterOperator !== 'is_not_empty' && (() => {
                                const ff = db.fields.find((f) => f.id === view.filterFieldId);
                                if (ff && (ff.type === 'select' || ff.type === 'multi-select')) {
                                  return (
                                    <select
                                      value={view.filterValue ?? ''}
                                      onChange={(e) =>
                                        updateView(view.id, { filterValue: e.target.value })
                                      }
                                      className="w-full px-2 py-1.5 rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                                      style={{ borderColor: 'var(--border-subtle)' }}
                                    >
                                      <option value="">Qualquer valor</option>
                                      {(ff.options ?? []).map((opt) => (
                                        <option key={opt.id} value={opt.id}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  );
                                }
                                return (
                                  <input
                                    type="text"
                                    value={view.filterValue ?? ''}
                                    onChange={(e) =>
                                      updateView(view.id, { filterValue: e.target.value })
                                    }
                                    placeholder="Valor..."
                                    className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  />
                                );
                              })()}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Sort Button */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setSortPopoverOpen((v) => !v);
                        setFilterPopoverOpen(false);
                        setNewMenuOpen(false);
                      }}
                      title="Ordenar"
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        hasActiveSort || sortPopoverOpen
                          ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <ArrowUpDown size={15} />
                    </button>

                    {sortPopoverOpen && !isMobile && (
                      <div
                        className="absolute right-0 top-9 z-30 w-64 p-3 rounded-xl border space-y-2.5 text-[12.5px]"
                        style={{
                          background: 'var(--toolbar-bg)',
                          borderColor: 'var(--toolbar-border)',
                          boxShadow: 'var(--shadow-float)',
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[var(--text-primary)]">Ordenar</span>
                          {hasActiveSort && (
                            <button
                              type="button"
                              onClick={() =>
                                updateView(view.id, {
                                  sortFieldId: undefined,
                                  sortDirection: undefined,
                                })
                              }
                              className="text-[11.5px] text-red-500 hover:underline cursor-pointer"
                            >
                              Limpar
                            </button>
                          )}
                        </div>

                        <select
                          value={view.sortFieldId ?? ''}
                          onChange={(e) =>
                            updateView(view.id, {
                              sortFieldId: e.target.value || undefined,
                              sortDirection: view.sortDirection ?? 'asc',
                            })
                          }
                          className="w-full px-2 py-1.5 rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <option value="">Sem ordenação</option>
                          <option value="__name">Nome</option>
                          <option value="__updatedAt">Última edição</option>
                          {db.fields.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>

                        {view.sortFieldId && (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateView(view.id, { sortDirection: 'asc' })}
                              className={`py-1 rounded-md border text-[12px] cursor-pointer ${
                                (view.sortDirection ?? 'asc') === 'asc'
                                  ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              Crescente ↑
                            </button>
                            <button
                              type="button"
                              onClick={() => updateView(view.id, { sortDirection: 'desc' })}
                              className={`py-1 rounded-md border text-[12px] cursor-pointer ${
                                view.sortDirection === 'desc'
                                  ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)] font-medium'
                                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              Decrescente ↓
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Automations Button (Lightning icon like Notion) */}
                  <button
                    type="button"
                    onClick={() => setRoute({ page: 'database', id: db.id, tab: 'automations' })}
                    title="Automações do database"
                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Zap size={15} />
                  </button>

                  {/* Collapsible Search */}
                  {searchOpen ? (
                    <div className="relative flex items-center">
                      <Search
                        size={13}
                        className="absolute left-2 text-[var(--text-muted)] pointer-events-none"
                      />
                      <input
                        type="text"
                        value={filterText}
                        onChange={(e) => setFilterText(e.target.value)}
                        placeholder="Buscar..."
                        autoFocus
                        className="w-36 sm:w-44 pl-7 pr-6 py-1 text-[12.5px] rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setFilterText('');
                          setSearchOpen(false);
                        }}
                        className="absolute right-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      title="Buscar nesta visualização"
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Search size={15} />
                    </button>
                  )}

                  {/* Customize View Sliders Button (like Notion screenshot 2!) */}
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizeOpen((v) => !v);
                      setFilterPopoverOpen(false);
                      setSortPopoverOpen(false);
                    }}
                    title="Personalizar visualização"
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      customizeOpen
                        ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <SlidersHorizontal size={15} />
                  </button>
                </>
              )}

              {/* Split "Novo v" Button */}
              <div className="relative inline-flex items-stretch min-h-[48px] md:min-h-0 md:h-9 ml-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCreateAndOpen(false)}
                  className="inline-flex items-center justify-center px-4 md:px-3 min-h-[48px] md:min-h-0 rounded-l-[var(--ds-radius-control)] text-[0.875rem] leading-none font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
                >
                  Novo
                </button>
                <button
                  type="button"
                  onClick={() => setNewMenuOpen((v) => !v)}
                  className="inline-flex items-center justify-center min-w-[44px] md:min-w-0 md:w-8 min-h-[48px] md:min-h-0 rounded-r-[var(--ds-radius-control)] border-l border-white/25 hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
                  title="Modelos e opções de criação"
                  aria-label="Mais opções de criação"
                >
                  <ChevronDown size={16} />
                </button>

                {newMenuOpen && (
                  <div
                    className="absolute right-0 top-9 z-30 w-64 p-1.5 rounded-xl border text-[12.5px] space-y-0.5"
                    style={{
                      background: 'var(--toolbar-bg)',
                      borderColor: 'var(--toolbar-border)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setNewMenuOpen(false);
                        handleCreateAndOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer flex items-center gap-2"
                    >
                      <Plus size={13} />
                      Nova página vazia
                    </button>

                    {(db.templates ?? []).length > 0 && (
                      <>
                        <div className="px-2.5 pt-1.5 pb-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Templates desta base
                        </div>
                        {(db.templates ?? []).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              setNewMenuOpen(false);
                              const ent = createEntityFromTemplate(db.id, tpl.id);
                              if (ent) openEntity(ent.id);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer flex items-center justify-between gap-2"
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
                        ))}
                      </>
                    )}

                    {(customTemplates ?? []).length > 0 && (
                      <>
                        <div className="px-2.5 pt-1.5 pb-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Templates globais
                        </div>
                        {(customTemplates ?? []).slice(0, 3).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              setNewMenuOpen(false);
                              const ent = createEntity(db.id, tpl.name, {}, {
                                skipDefaultTemplate: true,
                                content: tpl.content,
                                icon: tpl.icon,
                              });
                              openEntity(ent.id);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer flex items-center gap-2 truncate"
                          >
                            <span>{tpl.icon || '📄'}</span>
                            <span className="truncate">{tpl.name}</span>
                          </button>
                        ))}
                      </>
                    )}

                    <div className="h-px my-1" style={{ background: 'var(--border-subtle)' }} />
                    <button
                      type="button"
                      onClick={() => {
                        setNewMenuOpen(false);
                        setTemplatesModalOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] text-[var(--accent)] font-medium cursor-pointer"
                    >
                      Gerenciar templates desta base
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 1. TABLE VIEW (with automatic windowed virtualization for 80+ rows) */}
          {view.type === 'table' && (() => {
            const VIRTUALIZE_THRESHOLD = 80;
            const ROW_HEIGHT = 44;
            const OVERSCAN = 12;
            const isVirtualized = entities.length > VIRTUALIZE_THRESHOLD;
            const startIdx = isVirtualized
              ? Math.max(0, Math.floor(tableScrollTop / ROW_HEIGHT) - OVERSCAN)
              : 0;
            const endIdx = isVirtualized
              ? Math.min(entities.length, startIdx + Math.ceil(720 / ROW_HEIGHT) + OVERSCAN * 2)
              : entities.length;
            const visibleEntities = isVirtualized ? entities.slice(startIdx, endIdx) : entities;
            const topSpacerPx = isVirtualized ? startIdx * ROW_HEIGHT : 0;
            const bottomSpacerPx = isVirtualized
              ? Math.max(0, (entities.length - endIdx) * ROW_HEIGHT)
              : 0;
            const totalCols = visibleFields.length + 2;

            return (
            <>
              {/* Mobile Responsive Card List (replaces cramped horizontal table on < 768px) */}
              <div className="md:hidden space-y-3">
                {entities.length === 0 ? (
                  <EmptyState
                    title="Nenhum registro encontrado"
                    description={
                      filterText.trim()
                        ? 'Tente limpar a busca ou alterar os filtros aplicados.'
                        : 'Adicione o primeiro item desta base abaixo.'
                    }
                    actionLabel="Novo registro"
                    onAction={() => handleCreateAndOpen(false)}
                  />
                ) : (
                  <div className="space-y-3">
                    {entities.map((ent) => (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => openEntity(ent.id)}
                        className="w-full min-h-[64px] p-4 rounded-[var(--ds-radius-card)] border text-left space-y-2.5 hover:border-[var(--accent)] active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        style={{
                          background: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {showPageIcon && ent.icon && (
                              <span className="text-base shrink-0">{ent.icon}</span>
                            )}
                            <span className="text-[1rem] font-semibold text-[var(--text-primary)] leading-snug break-words">
                              {ent.name || 'Sem título'}
                            </span>
                          </div>
                          <ChevronRight size={18} className="text-[var(--text-muted)] shrink-0 mt-0.5" />
                        </div>

                        {visibleFields.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {visibleFields.slice(0, 5).map((f) => renderCompactFieldBadge(ent, f))}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleQuickAdd} className="pt-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={newRowName}
                    onChange={(e) => setNewRowName(e.target.value)}
                    placeholder={`Adicionar em ${db.name}...`}
                    aria-label={`Novo item em ${db.name}`}
                    className="flex-1 min-w-0 min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                  <button
                    type="submit"
                    disabled={!newRowName.trim()}
                    className="min-h-[48px] min-w-[48px] px-4 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer disabled:opacity-45 shrink-0"
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--accent-foreground, #ffffff)',
                    }}
                  >
                    Adicionar
                  </button>
                </form>
              </div>

              {/* Desktop / Tablet Full Virtualized Table */}
              <div
                onScroll={
                  isVirtualized
                    ? (e) => setTableScrollTop(e.currentTarget.scrollTop)
                    : undefined
                }
                className={`hidden md:block rounded-[var(--ds-radius-card)] border overflow-x-auto ${
                  isVirtualized ? 'max-h-[72vh] overflow-y-auto' : ''
                }`}
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
              <table
                className="w-full text-left border-collapse"
                style={{ fontSize: tableFontSize }}
              >
                <thead className={isVirtualized ? 'sticky top-0 z-10' : undefined}>
                  <tr
                    className="border-b text-[12px] text-[var(--text-secondary)]"
                    style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  >
                    <th className="py-2.5 px-3 font-medium min-w-[230px]">Nome</th>
                    {visibleFields.map((f) => (
                      <th key={f.id} className="py-2.5 px-3 font-medium min-w-[130px]">
                        <span className="inline-flex items-center gap-1.5">
                          <PropertyTypeIcon type={f.type} size={12} className="text-[var(--text-muted)]" />
                          {f.name}
                        </span>
                      </th>
                    ))}
                    <th className="py-2.5 px-2 w-20" />
                  </tr>
                </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {topSpacerPx > 0 && (
                  <tr aria-hidden="true">
                    <td colSpan={totalCols} style={{ height: topSpacerPx, padding: 0, border: 0 }} />
                  </tr>
                )}
                {visibleEntities.map((ent) => {
                  const rowBg = typeof ent.values.__rowBg === 'string' ? ent.values.__rowBg : undefined;
                  const rowColor = typeof ent.values.__rowColor === 'string' ? ent.values.__rowColor : undefined;
                  return (
                  <tr
                    key={ent.id}
                    className="hover:bg-[var(--bg-hover)]/60 transition-colors group"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: rowBg,
                      color: rowColor,
                    }}
                  >
                    <td className={`py-2 px-3 ${view.wrapColumns ? 'whitespace-normal' : 'whitespace-nowrap'}`}>
                      <div className="flex items-center gap-2">
                        {showPageIcon && ent.icon && <span className="text-[14px] shrink-0">{ent.icon}</span>}
                        <input
                          type="text"
                          value={ent.name}
                          onChange={(e) => updateEntity(ent.id, { name: e.target.value })}
                          className="flex-1 min-w-0 bg-transparent outline-none font-medium"
                          style={{ color: rowColor ?? (rowBg ? '#1f1d1b' : 'var(--text-primary)') }}
                        />
                        <button
                          onClick={() => openEntity(ent.id)}
                          className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-opacity shrink-0"
                        >
                          <ExternalLink size={11} />
                          Abrir
                        </button>
                      </div>
                    </td>

                    {visibleFields.map((f) => {
                      const val = ent.values[f.id];
                      return (
                        <td key={f.id} className="py-2 px-3">
                          {f.type === 'formula' && renderFormulaBadge(ent, f, false)}
                          {f.type === 'rollup' && renderRollupBadge(ent, f, false)}
                          {f.type === 'text' && (
                            <input
                              type="text"
                              value={typeof val === 'string' ? val : ''}
                              onChange={(e) => setEntityFieldValue(ent.id, f.id, e.target.value)}
                              placeholder="—"
                              className="w-full bg-transparent outline-none text-[var(--text-secondary)]"
                            />
                          )}
                          {f.type === 'number' && (
                            <input
                              type="number"
                              value={typeof val === 'number' ? val : ''}
                              onChange={(e) =>
                                setEntityFieldValue(
                                  ent.id,
                                  f.id,
                                  e.target.value === '' ? null : Number(e.target.value)
                                )
                              }
                              placeholder="—"
                              className="w-24 bg-transparent outline-none text-[var(--text-secondary)]"
                            />
                          )}
                          {f.type === 'checkbox' && (
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => setEntityFieldValue(ent.id, f.id, e.target.checked)}
                              className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                            />
                          )}
                          {f.type === 'date' && (
                            <input
                              type="date"
                              value={typeof val === 'string' ? val : ''}
                              onChange={(e) => setEntityFieldValue(ent.id, f.id, e.target.value)}
                              className="bg-transparent outline-none text-[12px] text-[var(--text-secondary)]"
                            />
                          )}
                          {f.type === 'url' && (
                            <input
                              type="url"
                              value={typeof val === 'string' ? val : ''}
                              onChange={(e) => setEntityFieldValue(ent.id, f.id, e.target.value)}
                              placeholder="https://"
                              className="w-full bg-transparent outline-none text-[12px] text-[var(--accent)]"
                            />
                          )}
                          {f.type === 'select' && (
                            <select
                              value={typeof val === 'string' ? val : ''}
                              onChange={(e) =>
                                setEntityFieldValue(ent.id, f.id, e.target.value || null)
                              }
                              className="px-2 py-0.5 rounded-full text-[12px] font-medium outline-none cursor-pointer bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                            >
                              <option value="">—</option>
                              {(f.options ?? []).map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                          {f.type === 'multi-select' && (
                            <div className="flex flex-wrap gap-1">
                              {(Array.isArray(val) ? (val as string[]) : []).map((oid) => {
                                const opt = f.options?.find((o) => o.id === oid);
                                if (!opt) return null;
                                return (
                                  <span
                                    key={oid}
                                    className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                                    style={{ background: `${opt.color}22`, color: opt.color }}
                                  >
                                    {opt.label}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          {f.type === 'relation' && (
                            <div className="flex flex-wrap gap-1">
                              {(Array.isArray(val) ? (val as string[]) : []).map((tid) => {
                                const rel = allEntities.find((x) => x.id === tid && !x.deletedAt);
                                if (!rel) return null;
                                return (
                                  <button
                                    key={tid}
                                    onClick={() => setRoute({ page: 'entity', id: rel.id })}
                                    className="px-1.5 py-0.5 rounded text-[11.5px] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:underline cursor-pointer"
                                  >
                                    {rel.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    })}

                    <td className="py-2 px-2 text-right">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (rowStyleMenu?.entityId === ent.id) {
                              setRowStyleMenu(null);
                              return;
                            }
                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            setRowStyleMenu({
                              entityId: ent.id,
                              top: Math.min(rect.bottom + 6, window.innerHeight - 230),
                              left: Math.max(12, Math.min(rect.right - 220, window.innerWidth - 236)),
                            });
                          }}
                          title="Cor de destaque e cor da fonte da linha"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Palette size={13} />
                        </button>
                        <button
                          onClick={() => deleteEntity(ent.id)}
                          title="Mover para Lixeira"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
                {bottomSpacerPx > 0 && (
                  <tr aria-hidden="true">
                    <td colSpan={totalCols} style={{ height: bottomSpacerPx, padding: 0, border: 0 }} />
                  </tr>
                )}
              </tbody>
            </table>

            <form
              onSubmit={handleQuickAdd}
              className="flex items-center gap-2 px-3 py-2 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Plus size={14} className="text-[var(--text-muted)]" />
              <input
                type="text"
                value={newRowName}
                onChange={(e) => setNewRowName(e.target.value)}
                placeholder={`Novo ${db.name}... (Enter para criar)`}
                className="flex-1 bg-transparent text-[13px] outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              {newRowName.trim() && (
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded text-[12px] font-medium text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  Adicionar
                </button>
              )}
            </form>
          </div>
            </>
            );
          })()}

        {/* 2. KANBAN BOARD VIEW */}
        {view.type === 'board' && (
          <div className="h-full flex flex-col gap-2">
            {selectFields.length > 1 && (
              <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                <span>Agrupar por:</span>
                <select
                  value={groupField?.id ?? ''}
                  onChange={(e) => updateView(view.id, { groupByFieldId: e.target.value })}
                  className="px-2 py-0.5 rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[12px] outline-none cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {selectFields.map((sf) => (
                    <option key={sf.id} value={sf.id}>
                      {sf.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!groupField ? (
              <div
                className="p-8 rounded-xl border text-center text-[13px] text-[var(--text-muted)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Adicione um campo <strong>Single Select</strong> em{' '}
                <button
                  onClick={() => setRoute({ page: 'database', id: db.id, tab: 'fields' })}
                  className="underline text-[var(--accent)] cursor-pointer"
                >
                  {db.name} → Fields
                </button>{' '}
                para usar o Kanban Board.
              </div>
            ) : (
              <div className="flex items-start gap-3 overflow-x-auto pb-4 flex-1">
                {[
                  ...(groupField.options ?? []).map((o) => ({
                    id: o.id,
                    label: o.label,
                    color: o.color,
                  })),
                  { id: '__unassigned', label: 'Sem categoria', color: '#94A3B8' },
                ]
                  .filter((col) => {
                    if (col.id !== '__unassigned') return true;
                    if (dragEntityId) return true;
                    return entities.some((e) => !e.values[groupField.id]);
                  })
                  .map((col) => {
                  const colItems = entities.filter((e) => {
                    const v = e.values[groupField.id];
                    if (col.id === '__unassigned') return !v;
                    return v === col.id;
                  });
                  const isOver = dragOverCol === col.id;
                  return (
                    <div
                      key={col.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        setDragOverCol(col.id);
                      }}
                      onDragLeave={() => setDragOverCol(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const id = e.dataTransfer.getData('text/plain') || dragEntityId;
                        if (id) {
                          setEntityFieldValue(
                            id,
                            groupField.id,
                            col.id === '__unassigned' ? null : col.id
                          );
                        }
                        setDragEntityId(null);
                        setDragOverCol(null);
                      }}
                      className={`w-[272px] shrink-0 rounded-xl p-2.5 border transition-colors ${
                        isOver ? 'ring-2 ring-[var(--accent)]' : ''
                      }`}
                      style={{
                        background: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between mb-2.5 px-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ background: col.color }}
                          />
                          <span className="font-semibold text-[13px] text-[var(--text-primary)]">
                            {col.label}
                          </span>
                          <span className="text-[11.5px] text-[var(--text-muted)]">
                            {colItems.length}
                          </span>
                        </div>
                        <button
                          onClick={() => {
                            setAddingInCol(col.id);
                            setColNewTitle('');
                          }}
                          className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <div className="space-y-2">
                        {colItems.map((ent) => (
                          <div
                            key={ent.id}
                            draggable
                            onDragStart={(e) => {
                              setDragEntityId(ent.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', ent.id);
                            }}
                            onDragEnd={() => {
                              setDragEntityId(null);
                              setDragOverCol(null);
                            }}
                            onClick={() => openEntity(ent.id)}
                            className="rounded-lg border cursor-pointer hover:border-[var(--accent)] transition-all overflow-hidden shadow-2xs"
                            style={{
                              background: 'var(--bg-elevated)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {cardPreview === 'cover' && ent.coverUrl && (
                              <div
                                className="h-24 w-full overflow-hidden"
                                style={isCoverImageUrl(ent.coverUrl) ? undefined : { background: ent.coverUrl }}
                              >
                                {isCoverImageUrl(ent.coverUrl) && (
                                  <img
                                    src={ent.coverUrl}
                                    alt={ent.name}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                              </div>
                            )}
                            <div className="p-2.5 space-y-1.5">
                            <div className="text-[13px] font-medium text-[var(--text-primary)] leading-snug flex items-start gap-1.5">
                              {showPageIcon && ent.icon && (
                                <span className="shrink-0 mt-0.5">{renderIconOrEmoji(ent.icon, 14)}</span>
                              )}
                              <span className="line-clamp-2 break-words">{ent.name}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {visibleFields
                                .filter((f) => f.id !== groupField.id)
                                .map((f) => {
                                  if (f.type === 'formula') {
                                    return renderFormulaBadge(ent, f, true);
                                  }
                                  if (f.type === 'rollup') {
                                    return renderRollupBadge(ent, f, true);
                                  }
                                  const v = ent.values[f.id];
                                  if (!v) return null;
                                  if (f.type === 'select') {
                                    const opt = f.options?.find((o) => o.id === v);
                                    if (!opt) return null;
                                    const neutral = isNeutralSelectColor(opt.color);
                                    return (
                                      <span
                                        key={f.id}
                                        className={
                                          neutral
                                            ? 'px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium text-[var(--text-secondary)]'
                                            : 'px-2 py-0.5 rounded-full text-[11px] font-medium'
                                        }
                                        style={
                                          neutral
                                            ? { borderColor: 'var(--border-subtle)', background: 'transparent' }
                                            : { background: `${opt.color}22`, color: opt.color }
                                        }
                                      >
                                        {formatTagLabel(opt.label)}
                                      </span>
                                    );
                                  }
                                  if (f.type === 'date' && typeof v === 'string') {
                                    return (
                                      <span
                                        key={f.id}
                                        className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]"
                                      >
                                        <CalendarIcon size={11} />
                                        {formatDatePtBr(v)}
                                      </span>
                                    );
                                  }
                                  if (f.type === 'relation' && Array.isArray(v)) {
                                    return v.map((tid) => {
                                      const rel = allEntities.find(
                                        (x) => x.id === tid && !x.deletedAt
                                      );
                                      if (!rel) return null;
                                      return (
                                        <span
                                          key={tid}
                                          className="px-1.5 py-0.5 rounded text-[11px] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                                        >
                                          {rel.name}
                                        </span>
                                      );
                                    });
                                  }
                                  return null;
                                })}
                            </div>
                            </div>
                          </div>
                        ))}

                        {addingInCol === col.id && (
                          <form
                            onSubmit={(e) =>
                              handleColAdd(e, col.id === '__unassigned' ? null : col.id)
                            }
                            className="p-2 rounded-lg border space-y-2"
                            style={{
                              background: 'var(--bg-elevated)',
                              borderColor: 'var(--accent)',
                            }}
                          >
                            <input
                              type="text"
                              value={colNewTitle}
                              onChange={(e) => setColNewTitle(e.target.value)}
                              placeholder={`Novo ${db.name}...`}
                              autoFocus
                              onKeyDown={(e) => e.key === 'Escape' && setAddingInCol(null)}
                              className="w-full text-[13px] bg-transparent outline-none text-[var(--text-primary)]"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="submit"
                                className="px-2.5 py-1 rounded text-[12px] font-medium text-white cursor-pointer"
                                style={{ background: 'var(--accent)' }}
                              >
                                Adicionar
                              </button>
                              <button
                                type="button"
                                onClick={() => setAddingInCol(null)}
                                className="px-2 py-1 rounded text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. LIST VIEW */}
        {view.type === 'list' && (
          <div className="max-w-3xl mx-auto space-y-2">
            {entities.map((ent) => {
              const checkboxField = db.fields.find((f) => f.type === 'checkbox');
              return (
                <div
                  key={ent.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border hover:border-[var(--accent)] transition-colors"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {checkboxField && (
                      <input
                        type="checkbox"
                        checked={Boolean(ent.values[checkboxField.id])}
                        onChange={(e) =>
                          setEntityFieldValue(ent.id, checkboxField.id, e.target.checked)
                        }
                        className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                      />
                    )}
                    <button
                      onClick={() => openEntity(ent.id)}
                      className="text-[14px] font-medium text-[var(--text-primary)] hover:underline truncate text-left cursor-pointer flex items-center gap-1.5"
                    >
                      {showPageIcon && ent.icon && <span className="shrink-0">{ent.icon}</span>}
                      <span className="truncate">{ent.name}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {visibleFields
                      .filter((f) => f.type === 'select' || f.type === 'formula' || f.type === 'rollup')
                      .slice(0, 3)
                      .map((f) => {
                        if (f.type === 'formula') {
                          return renderFormulaBadge(ent, f, true);
                        }
                        if (f.type === 'rollup') {
                          return renderRollupBadge(ent, f, true);
                        }
                        const v = ent.values[f.id];
                        if (typeof v === 'string') {
                          const opt = f.options?.find((o) => o.id === v);
                          if (!opt) return null;
                          return (
                            <span
                              key={f.id}
                              className="px-2 py-0.5 rounded-full text-[11.5px] font-medium"
                              style={{ background: `${opt.color}22`, color: opt.color }}
                            >
                              {opt.label}
                            </span>
                          );
                        }
                        return null;
                      })}
                  </div>
                </div>
              );
            })}

            <form
              onSubmit={handleQuickAdd}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Plus size={15} className="text-[var(--text-muted)]" />
              <input
                type="text"
                value={newRowName}
                onChange={(e) => setNewRowName(e.target.value)}
                placeholder={`Adicionar ${db.name}...`}
                className="flex-1 bg-transparent text-[13.5px] outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              {newRowName.trim() && (
                <button
                  type="submit"
                  className="px-3 py-1 rounded-md text-[12px] font-medium text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  Criar
                </button>
              )}
            </form>
          </div>
        )}

        {/* 4. CALENDAR VIEW (Upgraded with drag-and-drop, month/week & mobile dot grid) */}
        {view.type === 'calendar' && (
          <div className="h-[calc(100vh-220px)] min-h-[460px] flex flex-col -mx-3 sm:-mx-6">
            <CalendarView
              db={db}
              view={view}
              entities={entities}
              onOpenEntity={(id) =>
                view.openPagesIn === 'side-peek'
                  ? setPeekEntityId(id)
                  : setRoute({ page: 'entity', id })
              }
            />
          </div>
        )}

        {/* 4B. TIMELINE VIEW (Upgraded with 2-pane sync scroll, drag, resize & unscheduled drawer) */}
        {view.type === 'timeline' && (
          <div className="h-[calc(100vh-220px)] min-h-[460px] flex flex-col -mx-3 sm:-mx-6">
            <TimelineView
              db={db}
              view={view}
              entities={entities}
              allDatabases={databases}
              allEntities={allEntities}
              onOpenEntity={(id) =>
                view.openPagesIn === 'side-peek'
                  ? setPeekEntityId(id)
                  : setRoute({ page: 'entity', id })
              }
            />
          </div>
        )}

        {/* 5. GALLERY VIEW (Notion-style matching screenshot 2) */}
        {view.type === 'gallery' && (() => {
          const gridClass =
            cardSize === 'small'
              ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
              : cardSize === 'large'
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4';
          const previewHeight =
            cardSize === 'small' ? 'h-28' : cardSize === 'large' ? 'h-48' : 'h-36';

          return (
            <div className={`grid ${gridClass} gap-4`}>
              {entities.map((ent) => {
                const textPreview = stripHtml(ent.content).slice(0, 140);
                const badges = visibleFields
                  .map((f) => renderCompactFieldBadge(ent, f))
                  .filter(Boolean);

                return (
                  <div
                    key={ent.id}
                    onClick={() => openEntity(ent.id)}
                    className="rounded-xl border overflow-hidden hover:shadow-md hover:border-[var(--border-strong)] transition-all cursor-pointer flex flex-col group/card"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    {/* Card Preview Area */}
                    {cardPreview === 'cover' && (
                      <div
                        className={`w-full ${previewHeight} shrink-0 overflow-hidden relative`}
                        style={
                          ent.coverUrl && !isCoverImageUrl(ent.coverUrl)
                            ? { background: ent.coverUrl }
                            : { background: 'var(--bg-subtle)' }
                        }
                      >
                        {ent.coverUrl && isCoverImageUrl(ent.coverUrl) && (
                          <img
                            src={ent.coverUrl}
                            alt={ent.name}
                            className={`w-full h-full ${
                              view.fitImage ? 'object-contain' : 'object-cover'
                            }`}
                          />
                        )}
                      </div>
                    )}

                    {cardPreview === 'content' && (
                      <div
                        className={`w-full ${previewHeight} shrink-0 p-3.5 overflow-hidden text-[12px] leading-relaxed text-[var(--text-secondary)] border-b`}
                        style={{
                          background: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {textPreview || (
                          <span className="text-[var(--text-muted)]/60">Página vazia</span>
                        )}
                      </div>
                    )}

                    {/* Card Footer: Icon + Title + Visible Properties */}
                    <div className="px-3 py-2.5 flex-1 flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5 font-medium text-[13.5px] text-[var(--text-primary)] leading-snug">
                        {showPageIcon && (
                          <span className="text-[14px] shrink-0">
                            {ent.icon || '📄'}
                          </span>
                        )}
                        <span className="truncate">{ent.name}</span>
                      </div>

                      {badges.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {badges}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* + Nova página card (matching Notion screenshot 2) */}
              <button
                type="button"
                onClick={() => handleCreateAndOpen(false)}
                className={`${
                  cardPreview === 'none'
                    ? 'min-h-[76px]'
                    : cardSize === 'small'
                      ? 'min-h-[156px]'
                      : cardSize === 'large'
                        ? 'min-h-[236px]'
                        : 'min-h-[184px]'
                } rounded-xl border flex items-center justify-center gap-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]/50 hover:text-[var(--text-primary)] transition-colors cursor-pointer`}
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Plus size={15} />
                <span className="text-[13px] font-medium">Nova página</span>
              </button>
            </div>
          );
        })()}

        {/* 6. FEED VIEW (Fibery-style rich text stream) */}
        {view.type === 'feed' && (
          <div className="max-w-3xl mx-auto space-y-4">
            {entities.map((ent) => (
              <article
                key={ent.id}
                className="p-5 rounded-xl border space-y-3"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => setRoute({ page: 'entity', id: ent.id })}
                    className="text-lg font-semibold text-[var(--text-primary)] hover:underline text-left cursor-pointer"
                  >
                    {ent.name}
                  </button>
                  <span className="text-[11.5px] text-[var(--text-muted)] shrink-0">
                    {formatRelativeDate(ent.updatedAt)}
                  </span>
                </div>
                <div
                  className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed zurea-editor"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(ent.content || '<p>Sem descrição.</p>') }}
                />
              </article>
            ))}
          </div>
        )}

        {/* 7. FORM VIEW (Fibery Forms) */}
        {view.type === 'form' && (
          <div className="max-w-xl mx-auto py-4">
            <form
              onSubmit={handleFormSubmit}
              className="p-6 rounded-2xl border space-y-5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <span
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded mb-2"
                  style={{ background: `${db.color}20`, color: db.color }}
                >
                  <ClipboardList size={12} />
                  Formulário — {db.name}
                </span>
                <h2 className="text-xl font-bold text-[var(--text-primary)]">{view.name}</h2>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Preencha os campos abaixo para criar um novo registro em <strong>{db.name}</strong>.
                </p>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[var(--text-primary)] mb-1">
                  Nome *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={`Título do ${db.name}...`}
                  className="w-full px-3 py-2 text-[13.5px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>

              {db.fields
                .filter((f) => f.type !== 'formula' && f.type !== 'relation')
                .map((f) => (
                  <div key={f.id}>
                    <label className="block text-[12.5px] font-medium text-[var(--text-primary)] mb-1">
                      {f.name}
                    </label>
                    {f.type === 'text' || f.type === 'url' ? (
                      <input
                        type={f.type === 'url' ? 'url' : 'text'}
                        value={typeof formValues[f.id] === 'string' ? (formValues[f.id] as string) : ''}
                        onChange={(e) => setFormValues((p) => ({ ...p, [f.id]: e.target.value }))}
                        className="w-full px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      />
                    ) : f.type === 'number' ? (
                      <input
                        type="number"
                        value={typeof formValues[f.id] === 'number' ? (formValues[f.id] as number) : ''}
                        onChange={(e) =>
                          setFormValues((p) => ({
                            ...p,
                            [f.id]: e.target.value === '' ? null : Number(e.target.value),
                          }))
                        }
                        className="w-full px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      />
                    ) : f.type === 'date' ? (
                      <input
                        type="date"
                        value={typeof formValues[f.id] === 'string' ? (formValues[f.id] as string) : ''}
                        onChange={(e) => setFormValues((p) => ({ ...p, [f.id]: e.target.value }))}
                        className="w-full px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      />
                    ) : f.type === 'checkbox' ? (
                      <label className="inline-flex items-center gap-2 text-[13px] text-[var(--text-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(formValues[f.id])}
                          onChange={(e) =>
                            setFormValues((p) => ({ ...p, [f.id]: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[var(--accent)]"
                        />
                        <span>Marcar {f.name}</span>
                      </label>
                    ) : f.type === 'select' ? (
                      <select
                        value={typeof formValues[f.id] === 'string' ? (formValues[f.id] as string) : ''}
                        onChange={(e) =>
                          setFormValues((p) => ({ ...p, [f.id]: e.target.value || null }))
                        }
                        className="w-full px-3 py-2 text-[13px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">Selecionar...</option>
                        {(f.options ?? []).map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                ))}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-[13.5px] font-medium text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  Enviar registro
                </button>
                {formSubmitted && (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-500 font-medium">
                    <CheckCircle2 size={15} />
                    Registro criado com sucesso!
                  </span>
                )}
              </div>
            </form>
          </div>
        )}
        {/* Fixed-position Row Palette Popover (never clipped by table overflow) */}
        {rowStyleMenu && (
          <div
            className="fixed inset-0 z-40"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setRowStyleMenu(null);
            }}
          >
            <div
              style={{
                top: rowStyleMenu.top,
                left: rowStyleMenu.left,
                background: 'var(--toolbar-bg)',
                borderColor: 'var(--toolbar-border)',
                boxShadow: 'var(--shadow-float)',
              }}
              className="fixed z-50 w-56 p-3 rounded-xl border text-left space-y-2.5"
            >
              <div>
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Destaque da linha
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => {
                      setEntityFieldValue(rowStyleMenu.entityId, '__rowBg', null);
                      setRowStyleMenu(null);
                    }}
                    title="Sem destaque"
                    className="w-6 h-6 rounded border text-[10px] text-[var(--text-muted)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    ✕
                  </button>
                  {highlightPalette.map((hl) => (
                    <button
                      key={hl.id}
                      title={hl.name}
                      onClick={() => {
                        setEntityFieldValue(rowStyleMenu.entityId, '__rowBg', hl.color);
                        setRowStyleMenu(null);
                      }}
                      className="w-6 h-6 rounded border border-black/15 cursor-pointer hover:scale-105 transition-transform"
                      style={{ background: hl.color }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Cor da fonte
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => {
                      setEntityFieldValue(rowStyleMenu.entityId, '__rowColor', null);
                      setRowStyleMenu(null);
                    }}
                    title="Cor padrão"
                    className="w-6 h-6 rounded border text-[11px] font-bold text-[var(--text-primary)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    A
                  </button>
                  {textColorPalette.map((tc) => (
                    <button
                      key={tc.id}
                      title={tc.name}
                      onClick={() => {
                        setEntityFieldValue(rowStyleMenu.entityId, '__rowColor', tc.color);
                        setRowStyleMenu(null);
                      }}
                      className="w-6 h-6 rounded border text-[11px] font-bold cursor-pointer hover:scale-105 transition-transform"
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
      </div>

      {/* Notion-style Customize View Panel */}
      {customizeOpen && (
        <ViewCustomizePanel
          view={view}
          db={db}
          fontSizes={fontSizePalette}
          tableFontSize={tableFontSize}
          onUpdateView={(patch) => updateView(view.id, patch)}
          onUpdateTableFontSize={(sz) => updateSettings({ tableFontSize: sz })}
          onOpenCoverPicker={() => setShowViewCoverPicker(true)}
          onOpenSchema={() => setRoute({ page: 'database', id: db.id, tab: 'fields' })}
          onImportCsv={() => csvInputRef.current?.click()}
          onDuplicateView={() => {
            const copy = duplicateView(view.id);
            if (copy) setRoute({ page: 'view', id: copy.id });
          }}
          onDeleteView={handleDeleteCurrentView}
          onClose={() => setCustomizeOpen(false)}
        />
      )}

      {/* View Icon & Cover Pickers */}
      {showViewIconPicker && (
        <IconPickerPopover
          currentIcon={view.icon}
          onSelect={(icon) => updateView(view.id, { icon })}
          onClose={() => setShowViewIconPicker(false)}
        />
      )}
      {showViewCoverPicker && (
        <CoverPickerPopover
          currentCover={view.coverUrl}
          onSelect={(coverUrl) => updateView(view.id, { coverUrl })}
          onClose={() => setShowViewCoverPicker(false)}
        />
      )}

      {/* Notion-style Side Peek Drawer (matching screenshot 1!) */}
      {peekEntityId && (
        <div
          className="fixed inset-0 z-40 bg-black/20 flex justify-end"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPeekEntityId(null);
          }}
        >
          <div
            className="w-full max-w-2xl h-full border-l shadow-2xl overflow-hidden"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <EntityDetailPage
              entityId={peekEntityId}
              isPeek
              onClosePeek={() => setPeekEntityId(null)}
              onExpandFull={() => {
                const id = peekEntityId;
                setPeekEntityId(null);
                setRoute({ page: 'entity', id });
              }}
            />
          </div>
        </div>
      )}
      {templatesModalOpen && (
        <DatabaseTemplateModal database={db} onClose={() => setTemplatesModalOpen(false)} />
      )}

      {/* Mobile Filter Bottom Sheet */}
      <MobileBottomSheet
        open={filterPopoverOpen && isMobile}
        onClose={() => setFilterPopoverOpen(false)}
        title="Filtrar registros"
        headerRight={
          hasActiveFilter ? (
            <button
              type="button"
              onClick={() =>
                updateView(view.id, {
                  filterFieldId: undefined,
                  filterOperator: undefined,
                  filterValue: undefined,
                })
              }
              className="text-[12.5px] font-medium text-red-500 px-2 py-1 cursor-pointer"
            >
              Limpar
            </button>
          ) : undefined
        }
      >
        <div className="space-y-3 text-[14px]">
          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--text-muted)]">Propriedade</label>
            <select
              value={view.filterFieldId ?? ''}
              onChange={(e) =>
                updateView(view.id, {
                  filterFieldId: e.target.value || undefined,
                  filterOperator: view.filterOperator ?? 'contains',
                  filterValue: '',
                })
              }
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="">Selecionar propriedade...</option>
              <option value="__name">Nome</option>
              {db.fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {view.filterFieldId && (
            <>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-muted)]">Condição</label>
                <select
                  value={view.filterOperator ?? 'contains'}
                  onChange={(e) =>
                    updateView(view.id, {
                      filterOperator: e.target.value as
                        | 'equals'
                        | 'not_equals'
                        | 'contains'
                        | 'is_empty'
                        | 'is_not_empty',
                    })
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <option value="contains">Contém</option>
                  <option value="equals">É igual a</option>
                  <option value="not_equals">Diferente de</option>
                  <option value="is_not_empty">Não está vazio</option>
                  <option value="is_empty">Está vazio</option>
                </select>
              </div>

              {view.filterOperator !== 'is_empty' &&
                view.filterOperator !== 'is_not_empty' && (() => {
                  const ff = db.fields.find((f) => f.id === view.filterFieldId);
                  if (ff && (ff.type === 'select' || ff.type === 'multi-select')) {
                    return (
                      <div className="space-y-1">
                        <label className="text-[12px] font-medium text-[var(--text-muted)]">Valor</label>
                        <select
                          value={view.filterValue ?? ''}
                          onChange={(e) => updateView(view.id, { filterValue: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          <option value="">Qualquer valor</option>
                          {(ff.options ?? []).map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-1">
                      <label className="text-[12px] font-medium text-[var(--text-muted)]">Valor</label>
                      <input
                        type="text"
                        value={view.filterValue ?? ''}
                        onChange={(e) => updateView(view.id, { filterValue: e.target.value })}
                        placeholder="Digite o valor..."
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                        style={{ borderColor: 'var(--border-strong)' }}
                      />
                    </div>
                  );
                })()}
            </>
          )}

          <button
            type="button"
            onClick={() => setFilterPopoverOpen(false)}
            className="w-full min-h-[44px] rounded-xl text-[14px] font-semibold cursor-pointer"
            style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
          >
            Aplicar filtro
          </button>
        </div>
      </MobileBottomSheet>

      {/* Mobile Sort Bottom Sheet */}
      <MobileBottomSheet
        open={sortPopoverOpen && isMobile}
        onClose={() => setSortPopoverOpen(false)}
        title="Ordenar registros"
        headerRight={
          hasActiveSort ? (
            <button
              type="button"
              onClick={() =>
                updateView(view.id, {
                  sortFieldId: undefined,
                  sortDirection: undefined,
                })
              }
              className="text-[12.5px] font-medium text-red-500 px-2 py-1 cursor-pointer"
            >
              Limpar
            </button>
          ) : undefined
        }
      >
        <div className="space-y-3 text-[14px]">
          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--text-muted)]">Ordenar por</label>
            <select
              value={view.sortFieldId ?? ''}
              onChange={(e) =>
                updateView(view.id, {
                  sortFieldId: e.target.value || undefined,
                  sortDirection: view.sortDirection ?? 'asc',
                })
              }
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="">Sem ordenação</option>
              <option value="__name">Nome</option>
              <option value="__updatedAt">Última edição</option>
              {db.fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {view.sortFieldId && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updateView(view.id, { sortDirection: 'asc' })}
                className={`min-h-[44px] rounded-xl border text-[13.5px] font-medium cursor-pointer ${
                  (view.sortDirection ?? 'asc') === 'asc'
                    ? 'border-[var(--accent)] text-[var(--text-active)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
                style={{
                  background:
                    (view.sortDirection ?? 'asc') === 'asc'
                      ? 'var(--accent-soft)'
                      : 'var(--surface-1)',
                  borderColor:
                    (view.sortDirection ?? 'asc') === 'asc'
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                }}
              >
                Crescente (A → Z)
              </button>
              <button
                type="button"
                onClick={() => updateView(view.id, { sortDirection: 'desc' })}
                className={`min-h-[44px] rounded-xl border text-[13.5px] font-medium cursor-pointer ${
                  view.sortDirection === 'desc'
                    ? 'border-[var(--accent)] text-[var(--text-active)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
                style={{
                  background:
                    view.sortDirection === 'desc' ? 'var(--accent-soft)' : 'var(--surface-1)',
                  borderColor:
                    view.sortDirection === 'desc' ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                Decrescente (Z → A)
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSortPopoverOpen(false)}
            className="w-full min-h-[44px] rounded-xl text-[14px] font-semibold cursor-pointer"
            style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
          >
            Concluir
          </button>
        </div>
      </MobileBottomSheet>
    </div>
  );
};
