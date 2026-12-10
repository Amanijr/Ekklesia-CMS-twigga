import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import * as financeRepo from '@/modules/finance/repository';
import { dueItemStatusFromApplied } from './allocation';
import * as repo from './repository';

type Contribution = {
  id: string;
  partnershipId: string;
  journalId: string | null;
  paymentMethod: string | null;
  amountMinor: number;
  currency: string;
  paidOn: string;
  note?: string | null;
  personId?: string | null;
  dueItemId?: string | null;
};

type Partnership = {
  id: string;
  code?: string;
  fundId?: string | null;
  name?: string;
};

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

function faKindForPaymentMethod(
  method: string | null,
): 'cash' | 'bank' | 'mobile_money' | null {
  if (method === 'cash') return 'cash';
  if (method === 'mobile_money') return 'mobile_money';
  if (method === 'bank_transfer' || method === 'cheque') return 'bank';
  return null;
}

export async function resolvePartnershipPostingAccounts(
  db: Db,
  ctx: Ctx,
  contribution: Contribution,
  opts: { incomeAccountId?: string; depositAccountId?: string },
): Promise<{ incomeAccountId: string; depositAccountId: string }> {
  let incomeAccountId = opts.incomeAccountId ?? null;
  let depositAccountId = opts.depositAccountId ?? null;

  if (!incomeAccountId) {
    const partnershipCat = await financeRepo.getFinanceCategoryByCode(
      db,
      ctx,
      'income',
      'PARTNERSHIP',
    );
    const donationCat =
      partnershipCat ??
      (await financeRepo.getFinanceCategoryByCode(db, ctx, 'income', 'DONATION'));
    incomeAccountId = donationCat?.defaultAccountId ?? null;
  }

  if (!depositAccountId) {
    const preferred = faKindForPaymentMethod(contribution.paymentMethod);
    const fas = await financeRepo.listFinancialAccounts(db, ctx, {
      status: 'active',
      limit: 100,
      ...(preferred ? { kind: preferred } : {}),
    });
    let fa = fas[0] ?? null;
    if (!fa && preferred) {
      const any = await financeRepo.listFinancialAccounts(db, ctx, {
        status: 'active',
        limit: 100,
      });
      fa = any[0] ?? null;
    }
    depositAccountId = fa?.ledgerAccountId ?? null;
  }

  if (!incomeAccountId || !depositAccountId) {
    throw validationFailed([
      {
        field: 'incomeAccountId',
        code: 'required',
        message:
          'incomeAccountId and depositAccountId are required to verify (seed PARTNERSHIP/DONATION category and a financial account, or pass both ids)',
      },
    ]);
  }
  if (incomeAccountId === depositAccountId) {
    throw validationFailed([
      {
        field: 'depositAccountId',
        code: 'invalid',
        message: 'depositAccountId must differ from incomeAccountId',
      },
    ]);
  }

  const incomeAccount = await financeRepo.getAccount(db, ctx, incomeAccountId);
  const depositAccount = await financeRepo.getAccount(db, ctx, depositAccountId);
  if (!incomeAccount || !depositAccount) throw notFound();

  return { incomeAccountId, depositAccountId };
}

/** Dr deposit / Cr income; returns posted journal id. */
export async function postContributionJournal(
  db: Db,
  ctx: Ctx,
  contribution: Contribution,
  partnership: Partnership,
  accounts: { incomeAccountId: string; depositAccountId: string },
): Promise<string> {
  if (contribution.journalId) {
    throw conflict('Contribution already has a journal entry.');
  }

  const year = await financeRepo.findOpenFinancialYearCovering(
    db,
    ctx,
    contribution.paidOn,
  );
  if (!year) {
    throw conflict('No open financial year covers the contribution paidOn date.');
  }

  const fundId = partnership.fundId ?? undefined;
  const entryNumber = `PTR-${contribution.id.replace(/-/g, '').slice(0, 12)}`;
  let journalId: string;
  try {
    journalId = await financeRepo.insertJournal(db, ctx, {
      financialYearId: year.id,
      entryNumber,
      journalDate: contribution.paidOn,
      memo: contribution.note ?? `Partnership contribution ${contribution.id}`,
      paymentMethod: contribution.paymentMethod ?? undefined,
      lines: [
        {
          accountId: accounts.depositAccountId,
          fundId,
          debitMinor: contribution.amountMinor,
          creditMinor: 0,
          currency: contribution.currency as 'TZS' | 'USD',
        },
        {
          accountId: accounts.incomeAccountId,
          fundId,
          debitMinor: 0,
          creditMinor: contribution.amountMinor,
          currency: contribution.currency as 'TZS' | 'USD',
        },
      ],
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw conflict('Partnership contribution journal entry already exists.');
    }
    throw e;
  }

  await financeRepo.markJournalPosted(db, ctx, journalId);
  return journalId;
}

/**
 * Link contribution to a due item (explicit, existing, or auto earliest open/partial),
 * then refresh due status from verified sums. Does not create income — posting is separate.
 */
export async function allocateContributionToDueItem(
  db: Db,
  ctx: Ctx,
  contribution: Contribution,
  opts: { dueItemId?: string } = {},
): Promise<string | null> {
  let dueItemId = opts.dueItemId ?? contribution.dueItemId ?? null;

  if (opts.dueItemId) {
    const due = await repo.getDueItem(db, ctx, opts.dueItemId);
    if (!due) throw notFound();
    if (due.partnershipId !== contribution.partnershipId) {
      throw validationFailed([
        {
          field: 'dueItemId',
          code: 'invalid',
          message: 'dueItemId must belong to the contribution partnership',
        },
      ]);
    }
    if (due.status === 'waived' || due.status === 'cancelled') {
      throw conflict('Cannot allocate to a waived or cancelled due item.');
    }
    if (contribution.dueItemId !== opts.dueItemId) {
      await repo.linkContributionDueItem(db, ctx, contribution.id, opts.dueItemId);
    }
    dueItemId = opts.dueItemId;
  } else if (!dueItemId) {
    const target = await repo.findAllocatableDueItem(
      db,
      ctx,
      contribution.partnershipId,
      contribution.paidOn,
    );
    if (target) {
      await repo.linkContributionDueItem(db, ctx, contribution.id, target.id);
      dueItemId = target.id;
    }
  }

  if (!dueItemId) return null;

  await refreshDueItemStatus(db, ctx, dueItemId);
  return dueItemId;
}

export async function refreshDueItemStatus(db: Db, ctx: Ctx, dueItemId: string) {
  const due = await repo.getDueItem(db, ctx, dueItemId);
  if (!due) return;
  if (due.status === 'waived' || due.status === 'cancelled') return;

  const applied = await repo.sumVerifiedAgainstDueItem(db, dueItemId);
  const next = dueItemStatusFromApplied(due.amountMinor, applied);
  if (next !== due.status) {
    await repo.setDueItemStatus(db, ctx, dueItemId, next);
  }
}
