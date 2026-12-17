import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  GanttChart,
  LocateFixed,
  Plus,
} from 'lucide-react';
import { Database, DatabaseView, Entity } from '../../types/workspace';
import { useDatabaseStore } from '../../store/stores/useDatabaseStore';
import { evaluateRollup } from '../../core/database/rollupEngine';

interface TimelineViewProps {
  db: Database;
  view: DatabaseView;
  entities: Entity[];
  allDatabases: Database[];
  allEntities: Entity[];
  onOpenEntity: (entityId: string) => void;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toDateKey(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDay(raw: unknown): Date | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const s = raw.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(base: Date, delta: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
}

function diffDays(a: Date, b: Date): number {
  const t1 = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const t2 = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((t2 - t1) / DAY_MS);
}

interface DragState {
  entityId: string;
  mode: 'move' | 'resize';
  startClientX: number;
  origStart: Date;
  origEnd: Date;
  deltaDays: number;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  db,
  view,
  entities,
  allDatabases,
  allEntities,
  onOpenEntity,
}) => {
  const addField = useDatabaseStore((s) => s.addField);
  const updateView = useDatabaseStore((s) => s.updateView);
  const setEntityFieldValue = useDatabaseStore((s) => s.setEntityFieldValue);

  const dateFields = useMemo(
    () => db.fields.filter((f) => f.type === 'date'),
    [db.fields]
  );
  const selectFields = useMemo(
    () => db.fields.filter((f) => f.type === 'select'),
    [db.fields]
  );
  const progressField = useMemo(
    () =>
      db.fields.find(
        (f) =>
          f.type === 'rollup' &&
          (f.rollupConfig?.aggregation === 'percent_checked' ||
            f.rollupConfig?.aggregation === 'percent_unchecked')
      ) ??
      db.fields.find(
        (f) => f.type === 'number' && /progresso|progress|%|conclu/i.test(f.name)
      ) ??
      null,
    [db.fields]
  );

  const startDateFieldId =
    view.timelineConfig?.startDatePropertyId ??
    view.startDateFieldId ??
    view.dateFieldId ??
    dateFields[0]?.id ??
    '';
  const endDateFieldId =
    view.timelineConfig?.endDatePropertyId ??
    view.endDateFieldId ??
    (dateFields.length > 1 ? dateFields[1].id : '');
  const zoom: 'day' | 'week' | 'month' = view.timelineConfig?.zoom ?? 'day';
  const colorByPropertyId =
    view.timelineConfig?.colorByPropertyId ??
    selectFields[0]?.id ??
    '';

  const colWidth = zoom === 'day' ? 42 : zoom === 'week' ? 24 : 12;
  const totalDays = zoom === 'day' ? 60 : zoom === 'week' ? 120 : 210;

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  // Anchor timeline window around today (-15d for day zoom, -30d for week, -45d for month)
  const rangeStart = useMemo(() => {
    const lead = zoom === 'day' ? -15 : zoom === 'week' ? -30 : -45;
    return addDays(today, lead);
  }, [today, zoom]);

  const daysList = useMemo(
    () => Array.from({ length: totalDays }, (_, i) => addDays(rangeStart, i)),
    [rangeStart, totalDays]
  );

  const todayOffsetDays = diffDays(rangeStart, today);
  const todayLeftPx = todayOffsetDays * colWidth;

  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef<'left' | 'right' | null>(null);

  const [drag, setDrag] = useState<DragState | null>(null);
  const [unscheduledOpen, setUnscheduledOpen] = useState(false);

  const scrollToToday = () => {
    const el = rightScrollRef.current;
    if (!el) return;
    el.scrollTo({
      left: Math.max(0, todayLeftPx - el.clientWidth / 3),
      behavior: 'smooth',
    });
  };

  // Auto-center near today on mount or zoom change
  useEffect(() => {
    const el = rightScrollRef.current;
    if (!el) return;
    el.scrollLeft = Math.max(0, todayLeftPx - 160);
  }, [zoom, todayLeftPx]);

  const updateTimelineConfig = (patch: Partial<NonNullable<DatabaseView['timelineConfig']>>) => {
    const next = {
      startDatePropertyId: startDateFieldId || undefined,
      endDatePropertyId: endDateFieldId || undefined,
      zoom,
      colorByPropertyId: colorByPropertyId || undefined,
      ...view.timelineConfig,
      ...patch,
    };
    updateView(view.id, {
      timelineConfig: next,
      startDateFieldId: next.startDatePropertyId,
      endDateFieldId: next.endDatePropertyId,
    });
  };

  const handleCreateDateFields = () => {
    addField(db.id, { name: 'Início', type: 'date' });
    addField(db.id, { name: 'Término', type: 'date' });
    const latest = useDatabaseStore.getState().databases.find((d) => d.id === db.id);
    const createdDates = (latest?.fields ?? []).filter((f) => f.type === 'date');
    if (createdDates.length >= 2) {
      updateTimelineConfig({
        startDatePropertyId: createdDates[createdDates.length - 2].id,
        endDatePropertyId: createdDates[createdDates.length - 1].id,
      });
    } else if (createdDates.length === 1) {
      updateTimelineConfig({ startDatePropertyId: createdDates[0].id });
    }
  };

  // Partition scheduled vs unscheduled entities
  const { scheduled, unscheduled } = useMemo(() => {
    const sched: Array<{ entity: Entity; start: Date; end: Date }> = [];
    const unsched: Entity[] = [];
    if (!startDateFieldId) return { scheduled: sched, unscheduled: entities };

    for (const ent of entities) {
      const s = parseIsoDay(ent.values[startDateFieldId]);
      if (!s) {
        unsched.push(ent);
        continue;
      }
      const rawEnd = endDateFieldId ? parseIsoDay(ent.values[endDateFieldId]) : null;
      const e = rawEnd && diffDays(s, rawEnd) >= 0 ? rawEnd : s;
      sched.push({ entity: ent, start: s, end: e });
    }
    sched.sort((a, b) => a.start.getTime() - b.start.getTime());
    return { scheduled: sched, unscheduled: unsched };
  }, [entities, startDateFieldId, endDateFieldId]);

  const colorField = useMemo(
    () => selectFields.find((f) => f.id === colorByPropertyId) ?? null,
    [selectFields, colorByPropertyId]
  );

  const getBarColor = (ent: Entity): string => {
    if (colorField) {
      const val = ent.values[colorField.id];
      if (typeof val === 'string') {
        const opt = colorField.options?.find((o) => o.id === val);
        if (opt?.color) return opt.color;
      }
    }
    return 'var(--accent)';
  };

  const getProgressPercent = (ent: Entity): number | null => {
    if (!progressField) return null;
    if (progressField.type === 'rollup') {
      const res = evaluateRollup(ent, progressField, db, allDatabases, allEntities);
      return typeof res.percentValue === 'number' ? Math.max(0, Math.min(100, res.percentValue)) : null;
    }
    const raw = ent.values[progressField.id];
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(100, n));
  };

  // Global pointer listeners for smooth drag & resize
  useEffect(() => {
    if (!drag) return;

    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - drag.startClientX;
      const deltaDays = Math.round(dx / colWidth);
      if (deltaDays !== drag.deltaDays) {
        setDrag((prev) => (prev ? { ...prev, deltaDays } : null));
      }
    };

    const onUp = () => {
      if (drag.deltaDays !== 0 && startDateFieldId) {
        if (drag.mode === 'move') {
          const newStart = addDays(drag.origStart, drag.deltaDays);
          const newEnd = addDays(drag.origEnd, drag.deltaDays);
          setEntityFieldValue(drag.entityId, startDateFieldId, toDateKey(newStart));
          if (endDateFieldId && endDateFieldId !== startDateFieldId) {
            setEntityFieldValue(drag.entityId, endDateFieldId, toDateKey(newEnd));
          }
        } else if (drag.mode === 'resize' && endDateFieldId) {
          const candidateEnd = addDays(drag.origEnd, drag.deltaDays);
          const clampedEnd =
            diffDays(drag.origStart, candidateEnd) < 0 ? drag.origStart : candidateEnd;
          setEntityFieldValue(drag.entityId, endDateFieldId, toDateKey(clampedEnd));
        }
      }
      setDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [drag, colWidth, startDateFieldId, endDateFieldId, setEntityFieldValue]);

  const handleScheduleToday = (entityId: string) => {
    if (!startDateFieldId) return;
    setEntityFieldValue(entityId, startDateFieldId, todayKey);
    if (endDateFieldId && endDateFieldId !== startDateFieldId) {
      setEntityFieldValue(entityId, endDateFieldId, toDateKey(addDays(today, 2)));
    }
  };

  if (dateFields.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <GanttChart size={22} />
        </div>
        <div className="space-y-1 max-w-sm">
          <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Configure datas para a Linha do Tempo
          </h3>
          <p className="text-[12.5px] text-[var(--text-secondary)]">
            A Visão de Linha do Tempo precisa de uma propriedade de <strong>Data de Início</strong> (e opcionalmente <strong>Término</strong>).
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateDateFields}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
        >
          <Plus size={14} />
          Criar campos Início &amp; Término
        </button>
      </div>
    );
  }

  // Group month headers for top timeline scale
  const monthSpans = useMemo(() => {
    const spans: Array<{ key: string; label: string; count: number }> = [];
    for (const d of daysList) {
      const k = `${d.getFullYear()}-${d.getMonth()}`;
      const last = spans[spans.length - 1];
      if (last && last.key === k) {
        last.count += 1;
      } else {
        spans.push({
          key: k,
          label: d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }),
          count: 1,
        });
      }
    }
    return spans;
  }, [daysList]);

  const timelineTotalWidth = totalDays * colWidth;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden px-3 sm:px-6 pb-4">
      {/* Timeline Toolbar */}
      <div className="py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0 text-[12px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={scrollToToday}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <LocateFixed size={13} style={{ color: 'var(--accent)' }} />
            Ir para Hoje
          </button>

          <select
            value={startDateFieldId}
            onChange={(e) => updateTimelineConfig({ startDatePropertyId: e.target.value })}
            title="Data de Início"
            className="px-2 py-1 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {dateFields.map((f) => (
              <option key={f.id} value={f.id}>
                Início: {f.name}
              </option>
            ))}
          </select>

          <select
            value={endDateFieldId}
            onChange={(e) => updateTimelineConfig({ endDatePropertyId: e.target.value })}
            title="Data de Término (opcional)"
            className="px-2 py-1 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <option value="">Término: 1 dia</option>
            {dateFields.map((f) => (
              <option key={f.id} value={f.id}>
                Término: {f.name}
              </option>
            ))}
          </select>

          {selectFields.length > 0 && (
            <select
              value={colorByPropertyId}
              onChange={(e) => updateTimelineConfig({ colorByPropertyId: e.target.value })}
              title="Colorir barras por"
              className="hidden sm:inline-block px-2 py-1 rounded-lg border bg-[var(--bg-elevated)] text-[var(--text-primary)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <option value="">Cor padrão</option>
              {selectFields.map((f) => (
                <option key={f.id} value={f.id}>
                  🎨 {f.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Zoom Switcher */}
        <div
          className="inline-flex p-0.5 rounded-lg border"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              { id: 'day', label: 'Dia' },
              { id: 'week', label: 'Semana' },
              { id: 'month', label: 'Mês' },
            ] as const
          ).map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => updateTimelineConfig({ zoom: z.id })}
              className={`px-2.5 py-1 rounded-md text-[11.5px] cursor-pointer transition-colors ${
                zoom === z.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>

      {/* Synchronized 2-Pane Timeline Grid */}
      <div
        className="flex-1 flex min-h-0 rounded-2xl border overflow-hidden"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
      >
        {/* Left Fixed Entity Titles Column */}
        <div
          className="w-40 sm:w-56 shrink-0 border-r flex flex-col overflow-hidden"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="h-[52px] px-3 border-b flex items-end pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            Registros ({scheduled.length})
          </div>
          <div
            ref={leftScrollRef}
            onScroll={(e) => {
              if (syncingScrollRef.current === 'right') return;
              syncingScrollRef.current = 'left';
              if (rightScrollRef.current) {
                rightScrollRef.current.scrollTop = e.currentTarget.scrollTop;
              }
              window.requestAnimationFrame(() => {
                syncingScrollRef.current = null;
              });
            }}
            className="flex-1 overflow-y-auto no-scrollbar"
          >
            {scheduled.length === 0 ? (
              <div className="p-4 text-[12px] text-[var(--text-muted)]">
                Nenhum item agendado.
              </div>
            ) : (
              scheduled.map(({ entity }) => (
                <button
                  key={entity.id}
                  type="button"
                  onClick={() => onOpenEntity(entity.id)}
                  className="w-full h-11 px-3 border-b flex items-center gap-1.5 text-left text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="shrink-0 text-[12px]">{entity.icon || '📄'}</span>
                  <span className="truncate">{entity.name || 'Sem título'}</span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Horizontally Scrollable Temporal Grid */}
        <div
          ref={rightScrollRef}
          onScroll={(e) => {
            if (syncingScrollRef.current === 'left') return;
            syncingScrollRef.current = 'right';
            if (leftScrollRef.current) {
              leftScrollRef.current.scrollTop = e.currentTarget.scrollTop;
            }
            window.requestAnimationFrame(() => {
              syncingScrollRef.current = null;
            });
          }}
          className="flex-1 overflow-auto relative"
        >
          <div style={{ width: timelineTotalWidth, minHeight: '100%' }} className="relative">
            {/* Sticky Date Scale Header */}
            <div
              className="sticky top-0 z-20 h-[52px] border-b flex flex-col"
              style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
            >
              {/* Month Row */}
              <div className="flex h-6 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                {monthSpans.map((m) => (
                  <div
                    key={m.key}
                    style={{ width: m.count * colWidth, borderColor: 'var(--border-subtle)' }}
                    className="px-2 flex items-center text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-r truncate"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
              {/* Day / Tick Row */}
              <div className="flex h-[26px]">
                {daysList.map((d, idx) => {
                  const key = toDateKey(d);
                  const isToday = key === todayKey;
                  const showLabel =
                    zoom === 'day' ||
                    (zoom === 'week' && (d.getDay() === 1 || isToday)) ||
                    (zoom === 'month' && (d.getDate() === 1 || d.getDate() === 15));
                  return (
                    <div
                      key={idx}
                      style={{
                        width: colWidth,
                        borderColor: 'var(--border-subtle)',
                        color: isToday ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                      className={`flex items-center justify-center text-[10.5px] border-r shrink-0 ${
                        isToday ? 'font-bold' : ''
                      }`}
                    >
                      {showLabel ? d.getDate() : ''}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Vertical Today Line */}
            {todayOffsetDays >= 0 && todayOffsetDays < totalDays && (
              <div
                className="pointer-events-none absolute top-[52px] bottom-0 w-[2px] z-10"
                style={{
                  left: todayLeftPx + colWidth / 2,
                  background: 'var(--accent)',
                  opacity: 0.75,
                }}
              />
            )}

            {/* Rows & Bars */}
            {scheduled.map(({ entity, start, end }) => {
              const isDraggingThis = drag?.entityId === entity.id;
              const effStart =
                isDraggingThis && drag.mode === 'move'
                  ? addDays(start, drag.deltaDays)
                  : start;
              const effEnd = isDraggingThis
                ? drag.mode === 'move'
                  ? addDays(end, drag.deltaDays)
                  : diffDays(start, addDays(end, drag.deltaDays)) < 0
                    ? start
                    : addDays(end, drag.deltaDays)
                : end;

              const leftDays = diffDays(rangeStart, effStart);
              const durationDays = Math.max(1, diffDays(effStart, effEnd) + 1);
              const leftPx = leftDays * colWidth;
              const widthPx = Math.max(colWidth, durationDays * colWidth);
              const color = getBarColor(entity);
              const progress = getProgressPercent(entity);

              return (
                <div
                  key={entity.id}
                  className="h-11 border-b relative flex items-center"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDrag({
                        entityId: entity.id,
                        mode: 'move',
                        startClientX: e.clientX,
                        origStart: start,
                        origEnd: end,
                        deltaDays: 0,
                      });
                    }}
                    onDoubleClick={() => onOpenEntity(entity.id)}
                    title={`${entity.name} (${toDateKey(effStart)} → ${toDateKey(effEnd)}) — Arraste para mover`}
                    className={`absolute h-7 rounded-lg border flex items-center justify-between px-2 text-[11.5px] font-medium select-none overflow-hidden transition-shadow ${
                      isDraggingThis ? 'shadow-md ring-2 ring-[var(--accent)] z-20 cursor-grabbing' : 'cursor-grab hover:brightness-95'
                    }`}
                    style={{
                      left: leftPx,
                      width: widthPx,
                      background: `color-mix(in srgb, ${color} 18%, var(--bg-elevated))`,
                      borderColor: `color-mix(in srgb, ${color} 45%, var(--border-subtle))`,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {/* Progress Fill Background */}
                    {progress !== null && (
                      <div
                        className="pointer-events-none absolute inset-y-0 left-0 opacity-25"
                        style={{
                          width: `${progress}%`,
                          background: color,
                        }}
                      />
                    )}

                    <span className="relative z-10 truncate">
                      {entity.name || 'Sem título'}
                    </span>

                    {progress !== null && widthPx > 72 && (
                      <span className="relative z-10 ml-1.5 text-[10px] font-semibold opacity-80 shrink-0">
                        {Math.round(progress)}%
                      </span>
                    )}

                    {/* Right Resize Handle (when endDateFieldId is configured) */}
                    {endDateFieldId && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDrag({
                            entityId: entity.id,
                            mode: 'resize',
                            startClientX: e.clientX,
                            origStart: start,
                            origEnd: end,
                            deltaDays: 0,
                          });
                        }}
                        title="Arraste para redimensionar término"
                        className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-[var(--accent)]/40 z-20"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Collapsible Unscheduled Entities Drawer */}
      {unscheduled.length > 0 && (
        <div
          className="mt-2.5 rounded-xl border overflow-hidden shrink-0"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
        >
          <button
            type="button"
            onClick={() => setUnscheduledOpen((o) => !o)}
            className="w-full px-3 py-2 flex items-center justify-between text-[12px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              {unscheduledOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              Sem data agendada ({unscheduled.length})
            </span>
            <span className="text-[11px] font-normal text-[var(--text-muted)]">
              Clique para agendar
            </span>
          </button>

          {unscheduledOpen && (
            <div
              className="max-h-40 overflow-y-auto border-t p-2 flex flex-wrap gap-1.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
            >
              {unscheduled.map((ent) => (
                <div
                  key={ent.id}
                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border text-[12px]"
                  style={{
                    background: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenEntity(ent.id)}
                    className="text-[var(--text-primary)] hover:underline truncate max-w-[160px] cursor-pointer"
                  >
                    {ent.icon || '📄'} {ent.name || 'Sem título'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScheduleToday(ent.id)}
                    title="Agendar para hoje"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <CalendarPlus size={11} />
                    Hoje
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
