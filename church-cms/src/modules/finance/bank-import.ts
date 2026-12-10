/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Ctx } from '@/platform/auth';

function pick(
  row: Record<string, string>,
  keys: string[],
): string | undefined {
  const lower = Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k.toLowerCase().replace(/\s+/g, ''), v]),
  );
  for (const key of keys) {
    const v = lower[key.toLowerCase().replace(/\s+/g, '')];
    if (v != null && String(v).trim()) return String(v).trim();
  }
  return undefined;
}

function parseAmountMinor(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/\s/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  // Support both major units (1500.50) and already-minor integers
  if (cleaned.includes('.')) return Math.round(n * 100);
  return Math.trunc(n);
}

function normalizeDate(raw: string): string | null {
  const t = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const d = m[1]!.padStart(2, '0');
    const mo = m[2]!.padStart(2, '0');
    return `${m[3]}-${mo}-${d}`;
  }
  return null;
}

export type ImportBankStatementBody = {
  financialAccountId: string;
  csvText: string;
  fileName?: string;
  reconciliationId?: string;
  currency?: 'TZS' | 'USD' | 'EUR';
};

/** Import CSV bank/cash/momo lines and attempt amount+date matches. Not a live feed. */
export async function importBankStatementCsv(
  ctx: Ctx,
  body: ImportBankStatementBody,
) {
  
    const ops = await import('./ops-twigga');
    return ops.importBankStatementCsvTwigga(ctx, body);
}

export async function getBankStatementImport(ctx: Ctx, id: string) {
  
    const ops = await import('./ops-twigga');
    return ops.getBankStatementImportTwigga(ctx, id);
}

export async function approveAccountReconciliation(
  ctx: Ctx,
  reconciliationId: string,
) {
  
    const ops = await import('./ops-twigga');
    return ops.approveAccountReconciliationTwigga(
      ctx,
      reconciliationId,
    ) as any;
}
