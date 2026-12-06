import type { UserAccountStatus } from '@/modules/people/constants';

/**
 * Only active platform accounts may resolve church API sessions.
 * `pending` / `disabled` map to brief "pending activation" / "suspended".
 */
export function isUsableUserAccountStatus(
  status: string | null | undefined,
): status is UserAccountStatus {
  return status === 'active';
}
