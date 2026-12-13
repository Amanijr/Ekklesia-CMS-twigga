import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import { commitmentStatusFromApplied } from './mappers';
import * as repo from './repository';

type Contribution = {
  id: string;
  projectId: string;
  personId: string | null;
  journalId: string | null;
  commitmentId: string | null;
  paymentMethod: string | null;
  amountMinor: number;
  currency: string;
  contributedOn: string;
};

type Project = {
  id: string;
  code: string;
  fundId: string | null;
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

export async function resolveProjectPostingAccounts(
  db: Db,
  ctx: Ctx,
  contribution: Contribution,
  opts: { incomeAccountId?: string; depositAccountId?: string },
): Promise<{ incomeAccountId: string; depositAccountId: string }> {
  let incomeAccountId = opts.incomeAccountId ?? null;
  let depositAccountId = opts.depositAccountId ?? null;

  if (!incomeAccountId) {
    const projectCat = await repo.getFinanceCategoryByCode(
      db,
      ctx,
      'income',
      'PROJECT',
    );
    const donationCat =
      projectCat ??
      (await repo.getFinanceCategoryByCode(db, ctx, 'income', 'DONATION'));
    incomeAccountId = donationCat?.defaultAccountId ?? null;
  }

  if (!depositAccountId) {
    const preferred = faKindForPaymentMethod(contribution.paymentMethod);
    const fas = await repo.listFinancialAccounts(db, ctx, {
      status: 'active',
      limit: 100,
      ...(preferred ? { kind: preferred } : {}),
    });
    let fa = fas[0] ?? null;
    if (!fa && preferred) {
      const any = await repo.listFinancialAccounts(db, ctx, {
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
          'incomeAccountId and depositAccountId are required to verify (seed PROJECT/DONATION category and a financial account, or pass both ids)',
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

  const incomeAccount = await repo.getAccount(db, ctx, incomeAccountId);
  const depositAccount = await repo.getAccount(db, ctx, depositAccountId);
  if (!incomeAccount || !depositAccount) throw notFound();

  return { incomeAccountId, depositAccountId };
}

/** Dr deposit / Cr income; returns posted journal id. Fund from project retained on lines. */
export async function postProjectContributionJournal(
  db: Db,
  ctx: Ctx,
  contribution: Contribution,
  project: Project,
  accounts: { incomeAccountId: string; depositAccountId: string },
): Promise<string> {
  if (contribution.journalId) {
    throw conflict('Contribution already has a journal entry.');
  }

  const year = await repo.findOpenFinancialYearCovering(
    db,
    ctx,
    contribution.contributedOn,
  );
  if (!year) {
    throw conflict(
      'No open financial year covers the contribution contributedOn date.',
    );
  }

  const fundId = project.fundId ?? undefined;
  const entryNumber = `PRJ-${contribution.id.replace(/-/g, '').slice(0, 12)}`;
  let journalId: string;
  try {
    journalId = await repo.insertJournal(db, ctx, {
      financialYearId: year.id,
      entryNumber,
      journalDate: contribution.contributedOn,
      memo: `Project contribution ${project.code}`,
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
      throw conflict('Project contribution journal entry already exists.');
    }
    throw e;
  }

  await repo.markJournalPosted(db, ctx, journalId);
  return journalId;
}

/**
 * Link contribution to a commitment (explicit or FIFO open/partial for person),
 * then refresh commitment status from posted sums. Never creates GL debt.
 */
export async function allocateContributionToCommitment(
  db: Db,
  ctx: Ctx,
  contribution: Contribution,
  opts: { commitmentId?: string } = {},
): Promise<string | null> {
  let commitmentId = opts.commitmentId ?? contribution.commitmentId ?? null;

  if (opts.commitmentId) {
    const commitment = await repo.getProjectCommitment(db, ctx, opts.commitmentId);
    if (!commitment) throw notFound();
    if (commitment.projectId !== contribution.projectId) {
      throw validationFailed([
        {
          field: 'commitmentId',
          code: 'invalid',
          message: 'commitmentId must belong to the contribution project',
        },
      ]);
    }
    if (commitment.status === 'cancelled') {
      throw conflict('Cannot allocate to a cancelled commitment.');
    }
    if (contribution.commitmentId !== opts.commitmentId) {
      await repo.linkProjectContributionCommitment(
        db,
        ctx,
        contribution.id,
        opts.commitmentId,
      );
    }
    commitmentId = opts.commitmentId;
  } else if (!commitmentId && contribution.personId) {
    const target = await repo.findAllocatableCommitment(db, ctx, contribution.projectId,
      contribution.personId,
    );
    if (target) {
      await repo.linkProjectContributionCommitment(db, ctx, contribution.id, target.id);
      commitmentId = target.id;
    }
  }

  if (!commitmentId) return null;
  await refreshCommitmentStatus(db, ctx, commitmentId);
  return commitmentId;
}

export async function refreshCommitmentStatus(
  db: Db,
  ctx: Ctx,
  commitmentId: string,
) {
  const commitment = await repo.getProjectCommitment(db, ctx, commitmentId);
  if (!commitment) return;
  if (commitment.status === 'cancelled') return;

  const applied = await repo.sumPostedAgainstCommitment(db, ctx, commitmentId);
  const next = commitmentStatusFromApplied(
    commitment.amountMinor,
    applied,
    commitment.status,
  );
  if (next !== commitment.status) {
    await repo.setProjectCommitmentStatus(db, ctx, commitmentId, next);
  }
}
