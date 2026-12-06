import type { PartnershipFrequency } from './constants';

export type DueScheduleItem = {
  dueOn: string;
  periodKey: string;
  amountMinor: number;
  currency: string;
};

function parseYmd(ymd: string): { y: number; m: number; d: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y, m, d };
}

function toYmd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function addDays(ymd: string, days: number): string {
  const { y, m, d } = parseYmd(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return toYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function addMonthsClamped(ymd: string, months: number): string {
  const { y, m, d } = parseYmd(ymd);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return toYmd(ny, nm, nd);
}

function isoWeekKey(ymd: string): string {
  const { y, m, d } = parseYmd(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d));
  // ISO week: Thursday-based year
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function quarterKey(ymd: string): string {
  const { y, m } = parseYmd(ymd);
  const q = Math.floor((m - 1) / 3) + 1;
  return `${y}-Q${q}`;
}

function periodKeyFor(frequency: PartnershipFrequency, dueOn: string): string {
  switch (frequency) {
    case 'daily':
      return dueOn;
    case 'weekly':
      return isoWeekKey(dueOn);
    case 'monthly':
      return dueOn.slice(0, 7);
    case 'quarterly':
      return quarterKey(dueOn);
    case 'annually':
      return dueOn.slice(0, 4);
    case 'custom':
      return `custom:${dueOn}`;
    default:
      return dueOn;
  }
}

function nextDue(
  frequency: PartnershipFrequency,
  fromDue: string,
  customIntervalDays: number | null | undefined,
): string {
  switch (frequency) {
    case 'daily':
      return addDays(fromDue, 1);
    case 'weekly':
      return addDays(fromDue, 7);
    case 'monthly':
      return addMonthsClamped(fromDue, 1);
    case 'quarterly':
      return addMonthsClamped(fromDue, 3);
    case 'annually':
      return addMonthsClamped(fromDue, 12);
    case 'custom':
      return addDays(fromDue, Math.max(1, customIntervalDays ?? 1));
    default:
      return addMonthsClamped(fromDue, 1);
  }
}

/**
 * Build expected due items from startsOn through horizonEnd (inclusive),
 * stopping at endsOn when set. Idempotent keys via periodKey.
 */
export function buildDueSchedule(input: {
  frequency: PartnershipFrequency;
  customIntervalDays?: number | null;
  startsOn: string;
  endsOn?: string | null;
  amountMinor: number;
  currency: string;
  horizonEnd: string;
}): DueScheduleItem[] {
  const hardEnd =
    input.endsOn && input.endsOn < input.horizonEnd
      ? input.endsOn
      : input.horizonEnd;
  if (hardEnd < input.startsOn) return [];

  const out: DueScheduleItem[] = [];
  const seen = new Set<string>();
  let dueOn = input.startsOn;
  let guard = 0;
  while (dueOn <= hardEnd && guard < 500) {
    guard += 1;
    const periodKey = periodKeyFor(input.frequency, dueOn);
    if (!seen.has(periodKey)) {
      seen.add(periodKey);
      out.push({
        dueOn,
        periodKey,
        amountMinor: input.amountMinor,
        currency: input.currency,
      });
    }
    dueOn = nextDue(input.frequency, dueOn, input.customIntervalDays);
  }
  return out;
}

/** Default generation horizon: 12 months from start (or today if later). */
export function defaultHorizonEnd(startsOn: string, todayYmd: string): string {
  const base = startsOn > todayYmd ? startsOn : todayYmd;
  return addMonthsClamped(base, 12);
}
