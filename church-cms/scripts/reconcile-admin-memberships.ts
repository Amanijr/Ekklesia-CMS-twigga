/**
 * Backfill active church administrator membership rows (idempotent).
 *
 * Usage:
 *   pnpm twigga:reconcile-admin-memberships              # dry-run (default)
 *   pnpm twigga:reconcile-admin-memberships -- --apply
 *   pnpm twigga:reconcile-admin-memberships -- --apply --church-id=<uuid>
 *
 * Requires TWIGGA_RECONCILE_ACTOR_USER_ID (platform operator account id).
 */
import { loadLocalEnv } from './twigga-bootstrap-lib.ts';
import { reconcileAdminMembershipsAsActor } from '../src/modules/access-control/reconcile-admin-memberships.ts';

function parseArgs(argv: string[]) {
  const apply = argv.includes('--apply');
  const churchArg = argv.find((a) => a.startsWith('--church-id='));
  const churchId = churchArg?.slice('--church-id='.length);
  return { dryRun: !apply, churchId: churchId || undefined };
}

async function main() {
  loadLocalEnv();
  const { dryRun, churchId } = parseArgs(process.argv.slice(2));
  const actorUserAccountId = process.env.TWIGGA_RECONCILE_ACTOR_USER_ID?.trim();
  if (!actorUserAccountId) {
    throw new Error(
      'Set TWIGGA_RECONCILE_ACTOR_USER_ID to an active platform operator user account id.',
    );
  }

  const reason =
    process.env.TWIGGA_RECONCILE_REASON?.trim() ||
    (dryRun
      ? 'Dry-run admin membership reconciliation (CLI).'
      : 'Apply admin membership reconciliation (CLI).');

  const summary = await reconcileAdminMembershipsAsActor(actorUserAccountId, {
    dryRun,
    churchId,
    reason,
  });

  console.log(JSON.stringify({ ok: true, ...summary }, null, 2));
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : 'reconcile-admin-memberships failed';
  console.error(message);
  process.exit(1);
});