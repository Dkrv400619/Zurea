import React, { useState } from 'react';
import {
  Table2,
  Kanban,
  List,
  Calendar as CalendarIcon,
  GanttChart,
  LayoutGrid,
  Rss,
  ClipboardList,
  X,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  FileSpreadsheet,
  SlidersHorizontal,
  Image as ImageIcon,
  Plus,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { Database, DatabaseView, ViewType } from '../types/workspace';
import { PropertyTypeIcon } from './NotionMediaPickers';

interface ViewCustomizePanelProps {
  view: DatabaseView;
  db: Database;
  fontSizes: string[];
  tableFontSize: string;
  onUpdateView: (patch: Partial<DatabaseView>) => void;
  onUpdateTableFontSize: (size: string) => void;
  onOpenCoverPicker: () => void;
  onOpenSchema: () => void;
  onImportCsv: () => void;
  onDuplicateView: () => void;
  onDeleteView: () => void;
  onClose: () => void;
}

const LAYOUT_ITEMS: { type: ViewType; label: string; icon: React.ReactNode }[] = [
  { type: 'table', label: 'Tabela', icon: <Table2 size={16} /> },
  { type: 'board', label: 'Quadro', icon: <Kanban size={16} /> },
  { type: 'gallery', label: 'Galeria', icon: <LayoutGrid size={16} /> },
  { type: 'list', label: 'Lista', icon: <List size={16} /> },
  { type: 'calendar', label: 'Calendário', icon: <CalendarIcon size={16} /> },
  { type: 'timeline', label: 'Linha do tempo', icon: <GanttChart size={16} /> },
  { type: 'feed', label: 'Feed', icon: <Rss size={16} /> },
  { type: 'form', label: 'Formulário', icon: <ClipboardList size={16} /> },
];

export const ViewCustomizePanel: React.FC<ViewCustomizePanelProps> = ({
  view,
  db,
  fontSizes,
  tableFontSize,
  onUpdateView,
  onUpdateTableFontSize,
  onOpenCoverPicker,
  onOpenSchema,
  onImportCsv,
  onDuplicateView,
  onDeleteView,
  onClose,
}) => {
  const [section, setSection] = useState<'main' | 'layout' | 'properties'>('main');

  const hiddenIds = view.hiddenFieldIds ?? [];
  const visibleCount = db.fields.filter((f) => !hiddenIds.includes(f.id)).length;
  const selectFields = db.fields.filter((f) => f.type === 'select');
  const dateFields = db.fields.filter((f) => f.type === 'date');

  const cardPreview = view.cardPreview ?? 'cover';
  const cardSize = view.cardSize ?? 'medium';
  const openPagesIn = view.openPagesIn ?? 'side-peek';
  const showPageIcon = view.showPageIcon ?? true;

  const toggleFieldVisibility = (fieldId: string) => {
    const next = hiddenIds.includes(fieldId)
      ? hiddenIds.filter((id) => id !== fieldId)
      : [...hiddenIds, fieldId];
    onUpdateView({ hiddenFieldIds: next });
  };

  const currentLayoutLabel =
    LAYOUT_ITEMS.find((l) => l.type === view.type)?.label ?? view.type;

  return (
    <div
      className="fixed inset-0 z-40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="fixed right-3 top-14 z-50 w-[300px] max-w-[92vw] max-h-[calc(100vh-76px)] overflow-y-auto rounded-xl border flex flex-col"
        style={{
          background: 'var(--toolbar-bg)',
          borderColor: 'var(--toolbar-border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {/* Header */}
        <div
          className="px-3.5 py-2.5 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5">
            {section !== 'main' && (
              <button
                type="button"
                onClick={() => setSection('main')}
                className="p-1 -ml-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
            )}
            <span className="text-[13px] font-semibold text-[var(--text-primary)]">
              {section === 'main' && 'Opções da visualização'}
              {section === 'layout' && 'Layout'}
              {section === 'properties' && 'Propriedades'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* MAIN SECTION */}
        {section === 'main' && (
          <div className="p-2 space-y-1 text-[13px]">
            {/* View Name */}
            <div className="px-2 py-1.5">
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Nome da visualização
              </label>
              <input
                type="text"
                value={view.name}
                onChange={(e) => onUpdateView({ name: e.target.value })}
                className="w-full px-2.5 py-1.5 text-[13px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div className="h-px my-1" style={{ background: 'var(--border-subtle)' }} />

            {/* Layout drill-down */}
            <button
              type="button"
              onClick={() => setSection('layout')}
              className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
                <SlidersHorizontal size={14} className="text-[var(--text-muted)]" />
                Layout
              </span>
              <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
                {currentLayoutLabel}
                <ChevronRight size={13} />
              </span>
            </button>

            {/* Properties drill-down */}
            <button
              type="button"
              onClick={() => setSection('properties')}
              className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
                <Eye size={14} className="text-[var(--text-muted)]" />
                Propriedades
              </span>
              <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
                {visibleCount} visíveis
                <ChevronRight size={13} />
              </span>
            </button>

            {/* Open pages in */}
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-[var(--text-primary)] text-[12.5px]">Abrir páginas em</span>
              <select
                value={openPagesIn}
                onChange={(e) =>
                  onUpdateView({ openPagesIn: e.target.value as 'side-peek' | 'full' })
                }
                className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <option value="side-peek">Painel lateral</option>
                <option value="full">Página inteira</option>
              </select>
            </div>

            {/* Cover */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCoverPicker();
              }}
              className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
                <ImageIcon size={14} className="text-[var(--text-muted)]" />
                Capa da visualização
              </span>
              <span className="text-[12px] text-[var(--text-muted)]">
                {view.coverUrl ? 'Alterar' : 'Adicionar'}
              </span>
            </button>

            <div className="h-px my-1" style={{ background: 'var(--border-subtle)' }} />

            <button
              type="button"
              onClick={() => {
                onClose();
                onImportCsv();
              }}
              className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <FileSpreadsheet size={14} />
              Importar CSV
            </button>

            <button
              type="button"
              onClick={() => {
                onDuplicateView();
                onClose();
              }}
              className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Copy size={14} />
              Duplicar visualização
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onDeleteView();
              }}
              className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 size={14} />
              Excluir visualização
            </button>
          </div>
        )}

        {/* LAYOUT SECTION */}
        {section === 'layout' && (
          <div className="p-3 space-y-3.5 text-[12.5px]">
            {/* Visual Layout Grid (like Notion) */}
            <div className="grid grid-cols-2 gap-1.5">
              {LAYOUT_ITEMS.map((item) => {
                const active = view.type === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => onUpdateView({ type: item.type })}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="h-px" style={{ background: 'var(--border-subtle)' }} />

            {/* Gallery / Board Card Options */}
            {(view.type === 'gallery' || view.type === 'board') && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Prévia do cartão</span>
                  <select
                    value={cardPreview}
                    onChange={(e) =>
                      onUpdateView({
                        cardPreview: e.target.value as 'cover' | 'content' | 'none',
                      })
                    }
                    className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="cover">Capa da página</option>
                    <option value="content">Conteúdo da página</option>
                    <option value="none">Nenhum</option>
                  </select>
                </div>

                {view.type === 'gallery' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Tamanho do cartão</span>
                      <select
                        value={cardSize}
                        onChange={(e) =>
                          onUpdateView({
                            cardSize: e.target.value as 'small' | 'medium' | 'large',
                          })
                        }
                        className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="small">Pequeno</option>
                        <option value="medium">Médio</option>
                        <option value="large">Grande</option>
                      </select>
                    </div>

                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[var(--text-secondary)]">Ajustar imagem</span>
                      <input
                        type="checkbox"
                        checked={Boolean(view.fitImage)}
                        onChange={(e) => onUpdateView({ fitImage: e.target.checked })}
                        className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            {/* Board Group By */}
            {view.type === 'board' && selectFields.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Agrupar por</span>
                <select
                  value={view.groupByFieldId ?? selectFields[0]?.id ?? ''}
                  onChange={(e) => onUpdateView({ groupByFieldId: e.target.value })}
                  className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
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

            {/* Calendar / Timeline Date Field */}
            {(view.type === 'calendar' || view.type === 'timeline') && dateFields.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Campo de data</span>
                <select
                  value={view.dateFieldId ?? dateFields[0]?.id ?? ''}
                  onChange={(e) => onUpdateView({ dateFieldId: e.target.value })}
                  className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {dateFields.map((df) => (
                    <option key={df.id} value={df.id}>
                      {df.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Table Options */}
            {view.type === 'table' && (
              <div className="space-y-2.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-secondary)]">Quebrar texto nas células</span>
                  <input
                    type="checkbox"
                    checked={Boolean(view.wrapColumns)}
                    onChange={(e) => onUpdateView({ wrapColumns: e.target.checked })}
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                </label>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Tamanho da fonte</span>
                  <select
                    value={tableFontSize}
                    onChange={(e) => onUpdateTableFontSize(e.target.value)}
                    className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {fontSizes.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Show page icon */}
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[var(--text-secondary)]">Mostrar ícone da página</span>
              <input
                type="checkbox"
                checked={showPageIcon}
                onChange={(e) => onUpdateView({ showPageIcon: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
              />
            </label>
          </div>
        )}

        {/* PROPERTIES SECTION */}
        {section === 'properties' && (
          <div className="p-2.5 space-y-2 text-[12.5px]">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Visíveis na view
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateView({
                    hiddenFieldIds:
                      hiddenIds.length === 0 ? db.fields.map((f) => f.id) : [],
                  })
                }
                className="text-[11.5px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                {hiddenIds.length === 0 ? 'Ocultar todas' : 'Mostrar todas'}
              </button>
            </div>

            {db.fields.length === 0 ? (
              <div className="px-2 py-4 text-center text-[var(--text-muted)] text-[12px]">
                Nenhuma propriedade criada ainda.
              </div>
            ) : (
              <div className="space-y-0.5">
                {db.fields.map((field) => {
                  const isVisible = !hiddenIds.includes(field.id);
                  return (
                    <button
                      key={field.id}
                      type="button"
                      onClick={() => toggleFieldVisibility(field.id)}
                      className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <span
                        className={`inline-flex items-center gap-2 truncate ${
                          isVisible ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <PropertyTypeIcon
                          type={field.type}
                          size={13}
                          className="text-[var(--text-muted)] shrink-0"
                        />
                        <span className="truncate">{field.name}</span>
                      </span>
                      {isVisible ? (
                        <Eye size={14} className="text-[var(--text-secondary)] shrink-0" />
                      ) : (
                        <EyeOff size={14} className="text-[var(--text-muted)]/60 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="h-px my-1" style={{ background: 'var(--border-subtle)' }} />

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSchema();
              }}
              className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Plus size={14} />
              Gerenciar propriedades do database
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
