import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { Database, DatabaseView, Entity } from '../../types/workspace';
import { useDatabaseStore } from '../../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../../store/stores/useWorkspaceSyncStore';

interface CalendarViewProps {
  db: Database;
  view: DatabaseView;
  entities: Entity[];
  onOpenEntity: (entityId: string) => void;
}

const WEEKDAYS_SUN = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_MON = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function toDateKey(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateValue(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return null;
  return toDateKey(dt);
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  db,
  view,
  entities,
  onOpenEntity,
}) => {
  const addField = useDatabaseStore((s) => s.addField);
  const updateView = useDatabaseStore((s) => s.updateView);
  const createEntity = useDatabaseStore((s) => s.createEntity);
  const createEntityFromTemplate = useDatabaseStore((s) => s.createEntityFromTemplate);
  const setEntityFieldValue = useDatabaseStore((s) => s.setEntityFieldValue);
  const firstDayOfWeek = useWorkspaceSyncStore((s) => s.settings?.firstDayOfWeek ?? 'sunday');

  const dateFields = useMemo(
    () => db.fields.filter((f) => f.type === 'date'),
    [db.fields]
  );
  const selectFields = useMemo(
    () => db.fields.filter((f) => f.type === 'select'),
    [db.fields]
  );

  const activeDateFieldId =
    view.calendarConfig?.datePropertyId ??
    view.dateFieldId ??
    dateFields[0]?.id ??
    '';
  const mode: 'month' | 'week' = view.calendarConfig?.mode ?? 'month';
  const colorFieldId =
    view.calendarConfig?.colorByPropertyId ??
    selectFields[0]?.id ??
    '';

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedMobileDay, setSelectedMobileDay] = useState<string>(todayKey);
  const [dragEntityId, setDragEntityId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const weekdays = firstDayOfWeek === 'monday' ? WEEKDAYS_MON : WEEKDAYS_SUN;
  const startOffset = firstDayOfWeek === 'monday' ? 1 : 0;

  const updateCalendarConfig = (patch: Partial<NonNullable<DatabaseView['calendarConfig']>>) => {
    const next = {
      datePropertyId: activeDateFieldId || undefined,
      mode,
      colorByPropertyId: colorFieldId || undefined,
      ...view.calendarConfig,
      ...patch,
    };
    updateView(view.id, {
      calendarConfig: next,
      dateFieldId: next.datePropertyId,
    });
  };

  const handleCreateDateField = () => {
    addField(db.id, { name: 'Data', type: 'date' });
    const latestDb = useDatabaseStore.getState().databases.find((d) => d.id === db.id);
    const created = latestDb?.fields.filter((f) => f.type === 'date').slice(-1)[0];
    if (created) {
      updateCalendarConfig({ datePropertyId: created.id });
    }
  };

  const handleCreateEntityOnDate = (dateKey: string) => {
    if (!activeDateFieldId) return;
    const defaultTpl = (db.templates ?? []).find((t) => t.isDefault);
    if (defaultTpl) {
      const created = createEntityFromTemplate(db.id, defaultTpl.id);
      if (created) {
        setEntityFieldValue(created.id, activeDateFieldId, dateKey);
        onOpenEntity(created.id);
      }
      return;
    }
    const created = createEntity(db.id, 'Novo registro', { [activeDateFieldId]: dateKey });
    if (created) {
      onOpenEntity(created.id);
    }
  };

  const handleDropOnDate = (dateKey: string) => {
    if (!dragEntityId || !activeDateFieldId) return;
    setEntityFieldValue(dragEntityId, activeDateFieldId, dateKey);
    setDragEntityId(null);
    setDragOverDate(null);
  };

  // Group entities by YYYY-MM-DD
  const entitiesByDate = useMemo(() => {
    const map = new Map<string, Entity[]>();
    if (!activeDateFieldId) return map;
    for (const ent of entities) {
      const key = parseDateValue(ent.values[activeDateFieldId]);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(ent);
      map.set(key, list);
    }
    return map;
  }, [entities, activeDateFieldId]);

  const colorField = useMemo(
    () => selectFields.find((f) => f.id === colorFieldId) ?? null,
    [selectFields, colorFieldId]
  );

  const getEntityAccentColor = (ent: Entity): string | null => {
    if (!colorField) return null;
    const raw = ent.values[colorField.id];
    if (typeof raw !== 'string') return null;
    return colorField.options?.find((o) => o.id === raw)?.color ?? null;
  };

  // Build visible cells for Month or Week mode
  const calendarCells = useMemo(() => {
    const cells: Array<{ date: Date; key: string; inCurrentMonth: boolean }> = [];
    if (mode === 'week') {
      const ref = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate());
      const dow = ref.getDay();
      const diffToStart = (dow - startOffset + 7) % 7;
      const weekStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - diffToStart);
      for (let i = 0; i < 7; i++) {
        const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
        cells.push({
          date: d,
          key: toDateKey(d),
          inCurrentMonth: d.getMonth() === cursorDate.getMonth(),
        });
      }
      return cells;
    }

    // Month mode (6 weeks = 42 cells or 35 cells)
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const firstDow = firstOfMonth.getDay();
    const leadingDays = (firstDow - startOffset + 7) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      const d = new Date(year, month, 1 - leadingDays + i);
      cells.push({
        date: d,
        key: toDateKey(d),
        inCurrentMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [cursorDate, mode, startOffset]);

  const headerTitle = useMemo(() => {
    if (mode === 'week' && calendarCells.length === 7) {
      const first = calendarCells[0].date;
      const last = calendarCells[6].date;
      const fmt = (d: Date) =>
        d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
      return `${fmt(first)} – ${fmt(last)} · ${last.getFullYear()}`;
    }
    return cursorDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }, [cursorDate, mode, calendarCells]);

  const stepCalendar = (dir: -1 | 1) => {
    setCursorDate((prev) =>
      mode === 'week'
        ? new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + dir * 7)
        : new Date(prev.getFullYear(), prev.getMonth() + dir, 1)
    );
  };

  if (dateFields.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <CalendarIcon size={22} />
        </div>
        <div className="space-y-1 max-w-sm">
          <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Nenhuma propriedade de Data nesta base
          </h3>
          <p className="text-[12.5px] text-[var(--text-secondary)]">
            A Visão de Calendário precisa de pelo menos uma propriedade do tipo <strong>Data</strong> para posicionar os registros.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateDateField}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
        >
          <Plus size={14} />
          Criar propriedade Data
        </button>
      </div>
    );
  }

  const mobileDayEntities = entitiesByDate.get(selectedMobileDay) ?? [];

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden px-3 sm:px-6 pb-4">
      {/* Calendar Toolbar */}
      <div className="py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center rounded-xl border overflow-hidden"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          >
            <button
              type="button"
              onClick={() => stepCalendar(-1)}
              title="Anterior"
              className="p-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer transition-colors"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursorDate(now);
                setSelectedMobileDay(toDateKey(now));
              }}
              className="px-2.5 py-1 text-[12px] font-semibold text-[var(--text-primary)] border-x hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => stepCalendar(1)}
              title="Próximo"
              className="p-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer transition-colors"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <h3 className="text-[14px] sm:text-[15px] font-bold capitalize text-[var(--text-primary)]">
            {headerTitle}
          </h3>
        </div>

        {/* Config selectors: Date Field, Color Field, Mode */}
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <select
            value={activeDateFieldId}
            onChange={(e) => updateCalendarConfig({ datePropertyId: e.target.value })}
            title="Propriedade de Data"
            className="px-2 py-1 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] cursor-pointer text-[12px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {dateFields.map((f) => (
              <option key={f.id} value={f.id}>
                📅 {f.name}
              </option>
            ))}
          </select>

          {selectFields.length > 0 && (
            <select
              value={colorFieldId}
              onChange={(e) => updateCalendarConfig({ colorByPropertyId: e.target.value })}
              title="Colorir cartões por"
              className="hidden sm:inline-block px-2 py-1 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] cursor-pointer text-[12px]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <option value="">Sem cor</option>
              {selectFields.map((f) => (
                <option key={f.id} value={f.id}>
                  🎨 {f.name}
                </option>
              ))}
            </select>
          )}

          <div
            className="inline-flex p-0.5 rounded-lg border"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => updateCalendarConfig({ mode: 'month' })}
              className={`px-2.5 py-1 rounded-md text-[11.5px] cursor-pointer transition-colors ${
                mode === 'month'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Mês
            </button>
            <button
              type="button"
              onClick={() => updateCalendarConfig({ mode: 'week' })}
              className={`px-2.5 py-1 rounded-md text-[11.5px] cursor-pointer transition-colors ${
                mode === 'week'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Semana
            </button>
          </div>
        </div>
      </div>

      {/* DESKTOP CALENDAR GRID (>= 768px) */}
      <div
        className="hidden md:flex flex-1 flex-col min-h-0 rounded-2xl border overflow-hidden"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
      >
        {/* Weekday header */}
        <div
          className="grid grid-cols-7 border-b shrink-0"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          {weekdays.map((day) => (
            <div
              key={day}
              className="px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] text-center"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Cells */}
        <div
          className={`flex-1 grid grid-cols-7 overflow-y-auto ${
            mode === 'week' ? 'auto-rows-fr' : ''
          }`}
        >
          {calendarCells.map((cell) => {
            const isToday = cell.key === todayKey;
            const isDragTarget = dragOverDate === cell.key;
            const dayItems = entitiesByDate.get(cell.key) ?? [];

            return (
              <div
                key={cell.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverDate !== cell.key) setDragOverDate(cell.key);
                }}
                onDragLeave={() => {
                  if (dragOverDate === cell.key) setDragOverDate(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnDate(cell.key);
                }}
                className={`group/cell border-r border-b p-1.5 flex flex-col gap-1 transition-colors ${
                  mode === 'week' ? 'min-h-[260px]' : 'min-h-[108px]'
                } ${!cell.inCurrentMonth ? 'opacity-50' : ''}`}
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: isDragTarget
                    ? 'var(--accent-soft)'
                    : isToday
                      ? 'color-mix(in srgb, var(--accent) 5%, var(--bg-canvas))'
                      : 'var(--bg-canvas)',
                  boxShadow: isDragTarget ? 'inset 0 0 0 2px var(--accent)' : undefined,
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11.5px] font-semibold ${
                      isToday ? '' : 'text-[var(--text-secondary)]'
                    }`}
                    style={
                      isToday
                        ? {
                            background: 'var(--accent)',
                            color: 'var(--accent-foreground, #ffffff)',
                          }
                        : undefined
                    }
                  >
                    {cell.date.getDate()}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleCreateEntityOnDate(cell.key)}
                    title={`Criar item em ${cell.date.toLocaleDateString('pt-BR')}`}
                    className="w-5 h-5 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] opacity-0 group-hover/cell:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Plus size={12} />
                  </button>
                </div>

                <div className="flex-1 space-y-1 overflow-y-auto no-scrollbar">
                  {dayItems.map((ent) => {
                    const accent = getEntityAccentColor(ent);
                    return (
                      <div
                        key={ent.id}
                        draggable
                        onDragStart={() => setDragEntityId(ent.id)}
                        onDragEnd={() => {
                          setDragEntityId(null);
                          setDragOverDate(null);
                        }}
                        onClick={() => onOpenEntity(ent.id)}
                        title={ent.name}
                        className="px-2 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-primary)] truncate cursor-pointer hover:brightness-95 transition-all flex items-center gap-1.5"
                        style={{
                          background: accent
                            ? `color-mix(in srgb, ${accent} 14%, var(--bg-elevated))`
                            : 'var(--bg-elevated)',
                          borderColor: accent
                            ? `color-mix(in srgb, ${accent} 35%, var(--border-subtle))`
                            : 'var(--border-subtle)',
                          borderLeftWidth: accent ? '3px' : '1px',
                          borderLeftColor: accent ?? 'var(--border-subtle)',
                        }}
                      >
                        {ent.icon && <span className="shrink-0 text-[11px]">{ent.icon}</span>}
                        <span className="truncate">{ent.name || 'Sem título'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MOBILE COMPACT CALENDAR + SELECTED DAY LIST (< 768px) */}
      <div className="flex md:hidden flex-1 flex-col min-h-0 gap-3 overflow-y-auto">
        <div
          className="rounded-2xl border p-2.5 shrink-0"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <div className="grid grid-cols-7 mb-1.5">
            {weekdays.map((day) => (
              <div
                key={day}
                className="text-center text-[10.5px] font-semibold uppercase text-[var(--text-muted)] py-1"
              >
                {day.slice(0, 1)}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => {
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedMobileDay;
              const dayItems = entitiesByDate.get(cell.key) ?? [];

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedMobileDay(cell.key)}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                    !cell.inCurrentMonth ? 'opacity-40' : ''
                  }`}
                  style={{
                    background: isSelected
                      ? 'var(--accent)'
                      : isToday
                        ? 'var(--accent-soft)'
                        : 'transparent',
                    color: isSelected
                      ? 'var(--accent-foreground, #ffffff)'
                      : isToday
                        ? 'var(--accent)'
                        : 'var(--text-primary)',
                  }}
                >
                  <span className="text-[12.5px] font-semibold leading-none">
                    {cell.date.getDate()}
                  </span>
                  <div className="flex items-center gap-0.5 mt-1 h-1.5">
                    {dayItems.slice(0, 3).map((ent) => {
                      const c = getEntityAccentColor(ent);
                      return (
                        <span
                          key={ent.id}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            background: isSelected
                              ? 'currentColor'
                              : c || 'var(--accent)',
                          }}
                        />
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Items */}
        <div className="space-y-2 pb-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
              {new Date(`${selectedMobileDay}T12:00:00`).toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: '2-digit',
                month: 'long',
              })}
            </span>
            <button
              type="button"
              onClick={() => handleCreateEntityOnDate(selectedMobileDay)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-foreground, #ffffff)',
              }}
            >
              <Plus size={12} /> Novo
            </button>
          </div>

          {mobileDayEntities.length === 0 ? (
            <div
              className="p-4 rounded-xl border text-center text-[12.5px] text-[var(--text-muted)]"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
            >
              Nenhum registro agendado para este dia.
            </div>
          ) : (
            <div className="space-y-1.5">
              {mobileDayEntities.map((ent) => {
                const accent = getEntityAccentColor(ent);
                return (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => onOpenEntity(ent.id)}
                    className="w-full text-left px-3 py-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      borderLeftWidth: accent ? '3px' : '1px',
                      borderLeftColor: accent ?? 'var(--border-subtle)',
                    }}
                  >
                    <span>{ent.icon || '📄'}</span>
                    <span className="font-medium text-[13px] text-[var(--text-primary)] truncate">
                      {ent.name || 'Sem título'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
