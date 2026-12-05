import type {
  StatementCurrencyTotal,
  StatementLine,
  StatementLineKind,
} from './statement-types';

/** Inclusive max span for a personal statement (covers leap years). */
export const STATEMENT_MAX_SPAN_DAYS = 366;

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysInclusive(fromYmd: string, toYmd: string): number {
  const from = Date.parse(`${fromYmd}T00:00:00.000Z`);
  const to = Date.parse(`${toYmd}T00:00:00.000Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return -1;
  return Math.floor((to - from) / DAY_MS) + 1;
}

export type PeriodValidation =
  | { ok: true; days: number }
  | { ok: false; code: 'order' | 'span' | 'invalid'; message: string };

export function validateStatementPeriod(
  fromYmd: string,
  toYmd: string,
): PeriodValidation {
  const days = daysInclusive(fromYmd, toYmd);
  if (days < 0) {
    return { ok: false, code: 'invalid', message: 'Invalid period dates' };
  }
  if (fromYmd > toYmd) {
    return {
      ok: false,
      code: 'order',
      message: 'periodFrom must be on or before periodTo',
    };
  }
  if (days > STATEMENT_MAX_SPAN_DAYS) {
    return {
      ok: false,
      code: 'span',
      message: `Period may not exceed ${STATEMENT_MAX_SPAN_DAYS} days`,
    };
  }
  return { ok: true, days };
}

export function dateInPeriod(
  dateYmd: string,
  fromYmd: string,
  toYmd: string,
): boolean {
  return dateYmd >= fromYmd && dateYmd <= toYmd;
}

export function kindForOffering(categoryCode: string | null | undefined): StatementLineKind {
  const code = (categoryCode ?? '').toUpperCase();
  if (code === 'TITHE') return 'tithe';
  if (code === 'OFFERING') return 'offering';
  return 'other_gift';
}

export function labelForOffering(
  kind: StatementLineKind,
  categoryName: string | null | undefined,
): string {
  if (kind === 'tithe') return categoryName?.trim() || 'Tithe';
  if (kind === 'offering') return categoryName?.trim() || 'Offering';
  return categoryName?.trim() || 'Gift';
}

/** Totals stay per-currency — no FX conversion. */
export function totalsByCurrency(lines: StatementLine[]): StatementCurrencyTotal[] {
  const map = new Map<string, StatementCurrencyTotal>();
  for (const line of lines) {
    const cur = map.get(line.currency) ?? {
      currency: line.currency,
      totalMinor: 0,
      count: 0,
    };
    cur.totalMinor += line.amountMinor;
    cur.count += 1;
    map.set(line.currency, cur);
  }
  return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export function sortStatementLines(lines: StatementLine[]): StatementLine[] {
  return [...lines].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    return a.sourceId.localeCompare(b.sourceId);
  });
}

/**
 * Build official statement lines from attributed offerings, verified partnership
 * payments, and posted project contributions. Private notes and pending/rejected
 * items must never be passed in.
 */
export function buildStatementLines(input: {
  periodFrom: string;
  periodTo: string;
  offerings: Array<{
    id: string;
    serviceDate: string;
    amountMinor: number;
    currency: string;
    categoryCode: string | null;
    categoryName: string | null;
  }>;
  partnershipContributions: Array<{
    id: string;
    paidOn: string;
    amountMinor: number;
    currency: string;
  }>;
  projectContributions?: Array<{
    id: string;
    contributedOn: string;
    amountMinor: number;
    currency: string;
    projectName: string | null;
    projectCode: string | null;
  }>;
}): StatementLine[] {
  const lines: StatementLine[] = [];

  for (const o of input.offerings) {
    if (!dateInPeriod(o.serviceDate, input.periodFrom, input.periodTo)) continue;
    const kind = kindForOffering(o.categoryCode);
    lines.push({
      date: o.serviceDate,
      kind,
      label: labelForOffering(kind, o.categoryName),
      amountMinor: o.amountMinor,
      currency: o.currency,
      sourceType: 'offering',
      sourceId: o.id,
    });
  }

  for (const c of input.partnershipContributions) {
    if (!dateInPeriod(c.paidOn, input.periodFrom, input.periodTo)) continue;
    lines.push({
      date: c.paidOn,
      kind: 'partnership',
      label: 'Partnership contribution',
      amountMinor: c.amountMinor,
      currency: c.currency,
      sourceType: 'partnership_contribution',
      sourceId: c.id,
    });
  }

  for (const c of input.projectContributions ?? []) {
    if (!dateInPeriod(c.contributedOn, input.periodFrom, input.periodTo)) continue;
    const name = c.projectName?.trim() || c.projectCode?.trim() || 'Project';
    lines.push({
      date: c.contributedOn,
      kind: 'project_contribution',
      label: `Project: ${name}`,
      amountMinor: c.amountMinor,
      currency: c.currency,
      sourceType: 'project_contribution',
      sourceId: c.id,
    });
  }

  return sortStatementLines(lines);
}
