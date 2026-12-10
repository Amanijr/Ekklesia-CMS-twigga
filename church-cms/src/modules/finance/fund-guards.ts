/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { conflict, validationFailed } from '@/platform/errors';
import * as repo from './repository';

const RESTRICTED_LIKE = new Set(['restricted', 'designated']);

export function isRestrictedLikeFundType(fundType: string | null | undefined): boolean {
  return RESTRICTED_LIKE.has(fundType ?? '');
}

/** Resolve church GENERAL unrestricted fund (seedFinanceMakeup default). */
export async function resolveDefaultUnrestrictedFund(db: Db, ctx: Ctx) {
  const funds = await repo.listFunds(db, ctx);
  const general = funds.find(
    (f: any) => f.code === 'GENERAL' && f.fundType === 'unrestricted' && f.status === 'active',
  );
  if (general) return general;
  const anyUnrestricted = funds.find(
    (f: any) => f.fundType === 'unrestricted' && f.status === 'active',
  );
  return anyUnrestricted ?? null;
}

/**
 * Block silent redirection of restricted/designated funds.
 * Call when fundId on a project (or similar) would change.
 */
export async function assertRestrictedFundChangeAllowed(
  db: Db,
  ctx: Ctx,
  opts: {
    fromFundId: string | null | undefined;
    toFundId: string | null | undefined;
    allowRestrictedFundChange?: boolean;
    fundChangeNote?: string | null;
    field?: string;
  },
): Promise<void> {
  const fromId = opts.fromFundId ?? null;
  const toId = opts.toFundId === undefined ? fromId : opts.toFundId;
  if (fromId === toId) return;
  if (!fromId) return;

  const fromFund = await repo.getFund(db, ctx, fromId);
  if (!fromFund) return;
  if (!isRestrictedLikeFundType(fromFund.fundType)) return;

  if (!opts.allowRestrictedFundChange) {
    throw conflict(
      'Restricted or designated fund association cannot be changed silently. Pass allowRestrictedFundChange with fundChangeNote.',
    );
  }
  if (!opts.fundChangeNote?.trim()) {
    throw validationFailed([
      {
        field: opts.field ?? 'fundChangeNote',
        code: 'required',
        message: 'fundChangeNote is required to redesignated a restricted fund',
      },
    ]);
  }
}
