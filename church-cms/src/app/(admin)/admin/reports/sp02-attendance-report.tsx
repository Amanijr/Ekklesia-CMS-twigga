'use client';

import { useTranslations } from 'next-intl';
import { demographicFromDay } from '../../_lib/attendance-demography';
import { formatCount, formatDate } from '../../_lib/format';

interface AttendanceDay {
  serviceDate: string;
  totalCount: number;
  breakdown?: Record<string, unknown> | null;
}

interface Sp02Data {
  days?: AttendanceDay[];
  sessions?: unknown[];
}

/**
 * Dedicated R-SP-02 renderer — same demography semantics as the dashboard:
 * Present = Men + Women + Children; Visitors are of-which overlay.
 */
export function Sp02AttendanceReport({
  data,
}: {
  data: unknown;
}): React.ReactElement {
  const tr = useTranslations('AdminReports');
  const payload = (data ?? {}) as Sp02Data;
  const days = [...(payload.days ?? [])].sort((a, b) =>
    a.serviceDate.localeCompare(b.serviceDate),
  );

  if (days.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-8 text-center">
        <p className="text-sm font-medium text-foreground">{tr('sp02EmptyTitle')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tr('sp02EmptyBody')}</p>
      </div>
    );
  }

  const withPresence = days.filter((d) => demographicFromDay(d).total > 0);
  const chartDays = (withPresence.length > 0 ? withPresence : days).slice(-14);
  const totals = chartDays.map((d) => demographicFromDay(d).total);
  const max = Math.max(...totals, 1);
  const latest = chartDays[chartDays.length - 1]!;
  const latestDemo = demographicFromDay(latest);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{tr('sp02Lede')}</p>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-semibold tabular-nums text-foreground">
            {formatCount(latestDemo.total)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {tr('sp02Present')} · {formatDate(latest.serviceDate)}
          </p>
        </div>
      </div>

      {latestDemo.hasSplit ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
            <p className="text-[11px] text-muted-foreground">{tr('sp02Men')}</p>
            <p className="text-base font-semibold tabular-nums text-foreground">
              {formatCount(latestDemo.men)}
            </p>
          </li>
          <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
            <p className="text-[11px] text-muted-foreground">{tr('sp02Women')}</p>
            <p className="text-base font-semibold tabular-nums text-foreground">
              {formatCount(latestDemo.women)}
            </p>
          </li>
          <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
            <p className="text-[11px] text-muted-foreground">{tr('sp02Children')}</p>
            <p className="text-base font-semibold tabular-nums text-foreground">
              {formatCount(latestDemo.children)}
            </p>
          </li>
          <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
            <p className="text-[11px] text-muted-foreground">{tr('sp02Visitors')}</p>
            <p className="text-base font-semibold tabular-nums text-foreground">
              {formatCount(latestDemo.visitors)}
            </p>
            <p className="text-[10px] text-muted-foreground">{tr('sp02VisitorsOfWhich')}</p>
          </li>
        </ul>
      ) : null}

      <div
        aria-hidden="true"
        className="flex h-40 items-end gap-1.5 rounded-xl bg-surface-muted/60 px-3 pb-2 pt-3"
      >
        {chartDays.map((d, i) => {
          const t = demographicFromDay(d).total;
          return (
            <div
              key={d.serviceDate}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            >
              <div
                className={
                  i === chartDays.length - 1
                    ? 'w-full rounded-t-md bg-gold-gradient'
                    : 'w-full rounded-t-md bg-[color:var(--brand-gold-soft)]'
                }
                style={{
                  height: `${Math.max(6, Math.round((t / max) * 100))}%`,
                }}
                title={`${formatDate(d.serviceDate)}: ${t}`}
              />
            </div>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">{tr('sp02ColDate')}</th>
              <th className="px-3 py-2 text-right font-medium">{tr('sp02Men')}</th>
              <th className="px-3 py-2 text-right font-medium">{tr('sp02Women')}</th>
              <th className="px-3 py-2 text-right font-medium">{tr('sp02Children')}</th>
              <th className="px-3 py-2 text-right font-medium">{tr('sp02Visitors')}</th>
              <th className="px-3 py-2 text-right font-medium">{tr('sp02Present')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {[...days].reverse().map((d) => {
              const demo = demographicFromDay(d);
              return (
                <tr key={d.serviceDate}>
                  <td className="px-3 py-2">{formatDate(d.serviceDate)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {demo.hasSplit ? formatCount(demo.men) : tr('emDash')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {demo.hasSplit ? formatCount(demo.women) : tr('emDash')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {demo.hasSplit ? formatCount(demo.children) : tr('emDash')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {demo.hasSplit ? formatCount(demo.visitors) : tr('emDash')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium">
                    {formatCount(demo.total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
