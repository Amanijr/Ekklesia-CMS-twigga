'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Dialog, Field, Input, useToast } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { FormDialog } from '../../_components/kit';
import { formatDateTime } from '../../_lib/format';
import { asList } from '../../_lib/list';

type PlannerMode = 'week' | 'month';

/** Keep day cells equal height — overflow opens the day sheet. */
const WEEK_VISIBLE = 4; // 2×2 thumb grid
const MONTH_VISIBLE = 1;

interface PlannerItem {
  id: string;
  title: string;
  status: string;
  scheduledPublishAt: string | null;
  publishedAt: string | null;
  coverThumbUrl?: string | null;
}

interface DaySheet {
  day: Date;
  items: PlannerItem[];
}

function startOfWeek(d: Date): Date {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // Mon=0
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - day);
  return x;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function itemDay(item: PlannerItem): string | null {
  const iso = item.scheduledPublishAt || item.publishedAt;
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return dayKey(d);
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function PastoralPlannerClient({
  canSchedule,
}: {
  canSchedule: boolean;
}): React.ReactElement {
  const tp = useTranslations('AdminPastoral');
  const router = useRouter();
  const { push } = useToast();
  const [mode, setMode] = useState<PlannerMode>('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [items, setItems] = useState<PlannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reschedule, setReschedule] = useState<PlannerItem | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [daySheet, setDaySheet] = useState<DaySheet | null>(null);
  const today = useMemo(() => new Date(), []);

  const range = useMemo(() => {
    if (mode === 'week') {
      const start = startOfWeek(anchor);
      const end = addDays(start, 6);
      end.setHours(23, 59, 59, 999);
      return {
        start,
        end,
        days: Array.from({ length: 7 }, (_, i) => addDays(start, i)),
      };
    }
    const start = startOfMonth(anchor);
    const end = new Date(
      anchor.getFullYear(),
      anchor.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );
    const firstGrid = startOfWeek(start);
    const days: Date[] = [];
    for (let i = 0; i < 42; i++) days.push(addDays(firstGrid, i));
    return { start, end, days };
  }, [anchor, mode]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        status: 'scheduled,published',
        from: range.start.toISOString(),
        to: range.end.toISOString(),
        limit: '100',
      });
      const res = await apiFetch<PlannerItem[] | { data: PlannerItem[] }>(
        `/api/v1/pastoral/contents?${params.toString()}`,
      );
      setItems(asList(res));
    } catch (err) {
      setItems([]);
      push({
        tone: 'danger',
        message:
          err instanceof ApiError ? err.message : tp('plannerCouldNotMove'),
      });
    } finally {
      setLoading(false);
    }
  }, [push, range.end, range.start, tp]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      await load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const byDay = useMemo(() => {
    const map = new Map<string, PlannerItem[]>();
    for (const item of items) {
      const key = itemDay(item);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [items]);

  const rangeLabel = useMemo(() => {
    if (mode === 'month') {
      return anchor.toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      });
    }
    const startLabel = range.start.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
    });
    const endLabel = range.end.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `${startLabel} – ${endLabel}`;
  }, [anchor, mode, range.end, range.start]);

  const openRescheduleForDay = (item: PlannerItem, day: Date): void => {
    if (!canSchedule) {
      push({ tone: 'danger', message: tp('plannerNoPermission') });
      return;
    }
    if (item.status !== 'scheduled') {
      push({ tone: 'danger', message: tp('plannerOnlyScheduled') });
      return;
    }
    const when = new Date(day);
    when.setHours(9, 0, 0, 0);
    if (when.getTime() <= Date.now()) {
      when.setDate(when.getDate() + 1);
    }
    setReschedule(item);
    const local = new Date(when.getTime() - when.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
    setRescheduleValue(local);
  };

  const openItem = (item: PlannerItem, day: Date): void => {
    if (canSchedule && item.status === 'scheduled') {
      setReschedule(item);
      const base = item.scheduledPublishAt
        ? new Date(item.scheduledPublishAt)
        : addDays(day, 1);
      base.setMinutes(0, 0, 0);
      const local = new Date(base.getTime() - base.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
      setRescheduleValue(local);
      return;
    }
    router.push(`/admin/pastoral/compose/${item.id}`);
  };

  return (
    <section
      aria-label={tp('plannerTitle')}
      className="mx-auto flex w-full max-w-[54rem] flex-col gap-0"
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-1 pb-0">
        <div
          className="flex gap-0"
          role="tablist"
          aria-label={tp('plannerTitle')}
        >
          {(['week', 'month'] as const).map((m) => {
            const selected = mode === m;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={selected}
                className={
                  'relative shrink-0 px-3 py-3 text-sm font-medium transition-colors focus-ring ' +
                  (selected
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground')
                }
                onClick={() => setMode(m)}
              >
                {m === 'week' ? tp('plannerWeek') : tp('plannerMonth')}
                {selected ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring"
            aria-label={tp('plannerPrev')}
            onClick={() =>
              setAnchor((a) =>
                mode === 'week'
                  ? addDays(a, -7)
                  : new Date(a.getFullYear(), a.getMonth() - 1, 1),
              )
            }
          >
            <Icon name="chevron-left" size={18} />
          </button>
          <button
            type="button"
            className="h-9 rounded-full px-3 text-sm font-medium text-foreground hover:bg-surface-muted focus-ring"
            onClick={() => setAnchor(new Date())}
          >
            {tp('plannerToday')}
          </button>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring"
            aria-label={tp('plannerNext')}
            onClick={() =>
              setAnchor((a) =>
                mode === 'week'
                  ? addDays(a, 7)
                  : new Date(a.getFullYear(), a.getMonth() + 1, 1),
              )
            }
          >
            <Icon name="chevron-right" size={18} />
          </button>
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-3 px-1 py-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          {rangeLabel}
        </h2>
        {loading ? (
          <span className="text-xs text-muted-foreground">{tp('loading')}</span>
        ) : (
          <p className="text-xs text-muted-foreground">{tp('plannerDragHint')}</p>
        )}
      </div>

      <div
        className={
          mode === 'week'
            ? 'grid grid-cols-7 gap-px overflow-x-auto bg-border/40 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'grid grid-cols-7 gap-px bg-border/40'
        }
      >
        {mode === 'month'
          ? range.days.slice(0, 7).map((day) => (
              <div
                key={`head-${dayKey(day)}`}
                className="bg-surface px-1 py-2 text-center text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground"
              >
                {day.toLocaleDateString(undefined, { weekday: 'short' })}
              </div>
            ))
          : null}

        {range.days.map((day) => {
          const key = dayKey(day);
          const dayItems = byDay.get(key) ?? [];
          const visibleCap = mode === 'week' ? WEEK_VISIBLE : MONTH_VISIBLE;
          const visible = dayItems.slice(0, visibleCap);
          const overflow = dayItems.length - visible.length;
          const inMonth =
            mode === 'week' || day.getMonth() === anchor.getMonth();
          const isToday = isSameDay(day, today);
          return (
            <div
              key={key}
              className={
                'flex flex-col gap-1 overflow-hidden bg-surface p-1.5 sm:p-2 ' +
                (mode === 'week'
                  ? 'h-[12.5rem] min-w-[4.5rem] sm:h-[14rem]'
                  : 'h-[7.25rem] sm:h-[8rem]') +
                (inMonth ? '' : ' bg-surface-muted/50 opacity-60')
              }
              onDragOver={(e) => {
                if (!canSchedule) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDraggingId(null);
                const id = e.dataTransfer.getData('text/pastoral-id');
                const item = items.find((i) => i.id === id);
                if (item) openRescheduleForDay(item, day);
              }}
            >
              <div className="flex shrink-0 items-center justify-between gap-1 px-0.5">
                <span
                  className={
                    'inline-flex h-6 min-w-6 items-center justify-center rounded-full text-xs font-medium ' +
                    (isToday
                      ? 'bg-brand-gold text-foreground'
                      : 'text-muted-foreground')
                  }
                >
                  {mode === 'week'
                    ? day.toLocaleDateString(undefined, {
                        weekday: 'short',
                        day: 'numeric',
                      })
                    : day.getDate()}
                </span>
                {dayItems.length > 1 ? (
                  <span className="text-[0.6rem] tabular-nums text-muted-foreground">
                    {dayItems.length}
                  </span>
                ) : null}
              </div>

              <ul
                className={
                  mode === 'week'
                    ? 'grid min-h-0 flex-1 grid-cols-2 content-start gap-1'
                    : 'flex min-h-0 flex-1 flex-col gap-1'
                }
              >
                {visible.map((item) => {
                  const scheduled = item.status === 'scheduled';
                  const draggable = canSchedule && scheduled;
                  return (
                    <li
                      key={item.id}
                      className={
                        mode === 'week' && visible.length === 1
                          ? 'col-span-2 min-h-0'
                          : 'min-h-0'
                      }
                    >
                      <button
                        type="button"
                        draggable={draggable}
                        title={item.title}
                        aria-label={`${item.title} · ${item.status}`}
                        onDragStart={(e) => {
                          if (!draggable) {
                            e.preventDefault();
                            return;
                          }
                          e.dataTransfer.setData('text/pastoral-id', item.id);
                          e.dataTransfer.effectAllowed = 'move';
                          setDraggingId(item.id);
                        }}
                        onDragEnd={() => setDraggingId(null)}
                        onClick={() => openItem(item, day)}
                        className={
                          'relative block w-full overflow-hidden rounded-sm bg-surface-muted focus-ring aspect-square ' +
                          (mode === 'month' ? 'max-h-[2.75rem]' : '') +
                          (draggingId === item.id ? ' opacity-50' : '')
                        }
                      >
                        {item.coverThumbUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.coverThumbUrl}
                            alt=""
                            className="h-full w-full object-cover"
                            draggable={false}
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center px-1 text-center text-[0.55rem] leading-tight text-muted-foreground">
                            {item.title}
                          </span>
                        )}
                        {scheduled ? (
                          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 pb-0.5 pt-2 text-[0.5rem] font-medium uppercase tracking-wide text-white">
                            {tp('postsStatusScheduled')}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {overflow > 0 ? (
                <button
                  type="button"
                  className="shrink-0 rounded-sm py-1 text-center text-[0.65rem] font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring"
                  onClick={() => setDaySheet({ day, items: dayItems })}
                >
                  {tp('plannerMoreCount', { count: overflow })}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <Dialog
        open={Boolean(daySheet)}
        onClose={() => setDaySheet(null)}
        title={
          daySheet
            ? tp('plannerDayPosts', {
                date: daySheet.day.toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                }),
              })
            : ''
        }
        size="sm"
      >
        {daySheet ? (
          <ul className="grid grid-cols-3 gap-2">
            {daySheet.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="relative aspect-square w-full overflow-hidden rounded-sm bg-surface-muted focus-ring"
                  title={item.title}
                  aria-label={`${item.title} · ${item.status}`}
                  onClick={() => {
                    const day = daySheet.day;
                    setDaySheet(null);
                    openItem(item, day);
                  }}
                >
                  {item.coverThumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverThumbUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center px-1 text-center text-[0.65rem] text-muted-foreground">
                      {item.title}
                    </span>
                  )}
                  {item.status === 'scheduled' ? (
                    <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 pb-1 pt-3 text-[0.55rem] font-medium uppercase tracking-wide text-white">
                      {tp('postsStatusScheduled')}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Dialog>

      {reschedule ? (
        <FormDialog
          title={tp('plannerRescheduleTitle')}
          submitLabel={tp('plannerRescheduleSave')}
          onClose={() => setReschedule(null)}
          onSubmit={async () => {
            if (!canSchedule) throw new Error(tp('plannerNoPermission'));
            const when = new Date(rescheduleValue);
            if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
              throw new Error(tp('plannerCouldNotMove'));
            }
            await apiFetch(
              `/api/v1/pastoral/contents/${reschedule.id}/schedule`,
              {
                method: 'POST',
                json: { scheduledPublishAt: when.toISOString() },
              },
            );
            push({ tone: 'success', message: tp('plannerMoved') });
            setReschedule(null);
            void load();
          }}
        >
          {() => (
            <Field
              label={tp('plannerConfirmMove', {
                title: reschedule.title,
                when: rescheduleValue
                  ? formatDateTime(new Date(rescheduleValue).toISOString())
                  : '—',
              })}
            >
              <Input
                type="datetime-local"
                value={rescheduleValue}
                onChange={(e) => setRescheduleValue(e.target.value)}
              />
            </Field>
          )}
        </FormDialog>
      ) : null}
    </section>
  );
}
